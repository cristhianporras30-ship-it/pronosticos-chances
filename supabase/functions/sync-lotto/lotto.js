// Lotto de la JPS (Costa Rica): estadística y generación de secuencias. Sin dependencias:
// corre en el navegador y en Deno (copia en supabase/functions/sync-lotto/lotto.js; si cambias uno, copia el otro).
//
// Juego: 5 números distintos del 00 al 40 (41 bolas). Sorteos lunes, miércoles y sábado a las 7:30 p. m.
// Cada sorteo tiene dos extracciones con la misma jugada: Lotto y Revancha.
//
// Modelo: Dirichlet–multinomial con bayes empírico. Cada bola parte con la misma probabilidad (1/41) y la
// historia solo la mueve si los datos lo justifican: la fuerza del prior (α) se elige maximizando la
// verosimilitud marginal. Si el sorteo es justo, α → ∞ y el modelo queda en el azar puro (lo honesto).
// Las secuencias se eligen entre miles de candidatas: probables según el modelo, con la forma típica de un
// sorteo real (suma, pares, bajos, consecutivos), poco "populares" (para no repartir el premio) y sin
// repetir números entre ellas (cubren 15 de las 41 bolas).

export const LOTTO = { N: 41, K: 5, DIAS: [1, 3, 6], HORA: '19:30', VERSION: 'lotto-eb-1' };
const { N, K } = LOTTO;
const NUMS = Array.from({ length: N }, (_, i) => i);
export const p2 = (n) => String(n).padStart(2, '0');

// ---------------------------------------------------------------- Combinatoria y distribuciones
export function comb(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}
export const TOTAL_COMB = comb(N, K); // 749 398
/** Probabilidad de acertar exactamente k números con una jugada (hipergeométrica). */
export const probAciertos = (k) => (comb(K, k) * comb(N - K, K - k)) / TOTAL_COMB;

// ---------------------------------------------------------------- Valor de la jugada según el acumulado
/** Precio de cada jugada en colones. Tomado de páginas externas (no confirmado con la JPS): si cambia, se corrige aquí. */
export const PRECIO = { lotto: 600, revancha: 400 };
const FIJOS = { lotto: { 2: 600, 3: 9500, 4: 100000 }, revancha: { 2: 600, 3: 5000, 4: 50000 } };
/**
 * Cuánto devuelve en promedio cada ₡100 jugados con un acumulado dado (sin impuestos ni premio compartido).
 * menores = lo que devuelven los premios fijos; empareja = acumulado con el que se recupera lo jugado en promedio.
 */
export function valorJugada(juego, acumulado) {
  const fijo = Object.entries(FIJOS[juego]).reduce((s, [k, v]) => s + probAciertos(+k) * v, 0);
  const precio = PRECIO[juego];
  return { precio, fijo, por100: ((fijo + acumulado / TOTAL_COMB) / precio) * 100, menores: (fijo / precio) * 100, empareja: (precio - fijo) * TOTAL_COMB };
}
/** P(X = k) de una hipergeométrica: k "éxitos" entre K bolas sacadas, con `buenas` bolas buenas de N. */
const hiper = (buenas, k) => (comb(buenas, k) * comb(N - buenas, K - k)) / TOTAL_COMB;
export const ESPERADO_ACIERTOS = (K * K) / N; // 0,61 por jugada

/** Distribución exacta de la suma de 5 números distintos del 0 al 40 (conteos por suma). */
export const DIST_SUMA = (() => {
  const max = 40 + 39 + 38 + 37 + 36;
  const dp = Array.from({ length: K + 1 }, () => new Float64Array(max + 1));
  dp[0][0] = 1;
  for (const v of NUMS) for (let k = K; k >= 1; k--) for (let s = max; s >= v; s--) dp[k][s] += dp[k - 1][s - v];
  return Array.from(dp[K]);
})();
const SUMA_MEDIA = (K * (N - 1)) / 2; // 100
const SUMA_DE = Math.sqrt((K * (N * N - 1) / 12) * ((N - K) / (N - 1))); // 25,1
/** Percentil (0–1) de una suma dentro de la distribución exacta. */
export function percentilSuma(s) {
  let a = 0;
  for (let i = 0; i < s && i < DIST_SUMA.length; i++) a += DIST_SUMA[i];
  return (a + DIST_SUMA[s] / 2) / TOTAL_COMB;
}
function cuantilSuma(q) {
  let a = 0;
  for (let s = 0; s < DIST_SUMA.length; s++) { a += DIST_SUMA[s]; if (a / TOTAL_COMB >= q) return s; }
  return DIST_SUMA.length - 1;
}
export const RANGO_SUMA = [cuantilSuma(0.15), cuantilSuma(0.85)];
/** P(al menos un par de números consecutivos) = 1 − C(37,5)/C(41,5). */
export const P_CONSECUTIVOS = 1 - comb(N - K + 1, K) / TOTAL_COMB;

// ---------------------------------------------------------------- Chi-cuadrado
function lnGamma(z) {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let x = z, y = z, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const c of g) ser += c / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}
function gammaQ(a, x) {
  if (x <= 0) return 1;
  if (x < a + 1) {
    let sum = 1 / a, del = sum, ap = a;
    for (let n = 0; n < 300; n++) { del *= x / ++ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-12) break; }
    return 1 - sum * Math.exp(-x + a * Math.log(x) - lnGamma(a));
  }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 300; i++) {
    const an = -i * (i - a); b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  return Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h;
}
export const pChi2 = (chi2, gl) => gammaQ(gl / 2, chi2 / 2);
/** Chi-cuadrado de observados contra esperados, juntando categorías con esperado < 5. */
export function chiCuadrado(obs, esp, factor = 1) {
  const o = [], e = [];
  let ao = 0, ae = 0;
  obs.forEach((v, i) => {
    ao += v; ae += esp[i];
    if (ae >= 5) { o.push(ao); e.push(ae); ao = 0; ae = 0; }
  });
  if (ae > 0) { if (e.length) { o[o.length - 1] += ao; e[e.length - 1] += ae; } else { o.push(ao); e.push(ae); } }
  const chi2 = o.reduce((s, v, i) => s + (v - e[i]) ** 2 / e[i], 0) / factor;
  const gl = Math.max(1, o.length - 1);
  return { chi2, gl, p: pChi2(chi2, gl) };
}

// ---------------------------------------------------------------- Azar reproducible
export function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- Fechas
const isoUTC = (ms) => new Date(ms).toISOString().slice(0, 10);
/** Siguiente sorteo después del último registrado (lunes, miércoles o sábado). */
export function proximoSorteo(ultimo) {
  let ms = Date.parse(ultimo.fecha + 'T12:00:00Z');
  do ms += 86400000; while (!LOTTO.DIAS.includes(new Date(ms).getUTCDay()));
  return { sorteo: ultimo.sorteo + 1, fecha: isoUTC(ms) };
}

// ---------------------------------------------------------------- Extracciones
/** Lista de extracciones según la tómbola: 'lotto', 'revancha' o 'ambas'. */
export function extracciones(sorteos, tombola = 'ambas') {
  const out = [];
  for (const s of sorteos) {
    if (tombola !== 'revancha') out.push({ sorteo: s.sorteo, fecha: s.fecha, tipo: 'Lotto', nums: s.numeros });
    if (tombola !== 'lotto' && s.revancha?.length === K) out.push({ sorteo: s.sorteo, fecha: s.fecha, tipo: 'Revancha', nums: s.revancha });
  }
  return out;
}

/** Rasgos de una jugada (5 números). */
export function rasgos(nums) {
  const o = [...nums].sort((a, b) => a - b);
  const suma = o.reduce((a, b) => a + b, 0);
  let consec = 0;
  for (let i = 1; i < o.length; i++) if (o[i] - o[i - 1] === 1) consec++;
  const decenas = [0, 0, 0, 0];
  for (const v of o) decenas[Math.min(3, Math.floor(v / 10))]++;
  const pasos = o.slice(1).map((v, i) => v - o[i]);
  return {
    orden: o, suma,
    pares: o.filter((v) => v % 2 === 0).length,
    bajos: o.filter((v) => v <= 20).length,
    consec,
    maxDecena: Math.max(...decenas),
    decenas,
    progresion: pasos.every((d) => d === pasos[0]),
    altos32: o.filter((v) => v >= 32).length,
  };
}

// ---------------------------------------------------------------- Modelo bayesiano (Dirichlet–multinomial)
/**
 * @returns {{p:number[], alfa:number|null, peso:number, total:number, conteo:number[], logBF:number, uniforme:boolean}}
 * p = probabilidad estimada de cada bola en una extracción (suma 1). peso = cuánto pesa la historia (0–1).
 */
export function modeloLotto(sorteos) {
  const conteo = Array(N).fill(0);
  for (const e of extracciones(sorteos)) for (const v of e.nums) conteo[v]++;
  const T = conteo.reduce((a, b) => a + b, 0);
  const logUnif = -T * Math.log(N);
  const logML = (a) => lnGamma(N * a) - lnGamma(T + N * a) + conteo.reduce((s, c) => s + lnGamma(c + a) - lnGamma(a), 0);
  let mejor = { alfa: null, ll: logUnif };
  if (T > 0) {
    for (let e = -1; e <= 4; e += 0.05) {
      const a = 10 ** e, ll = logML(a);
      if (ll > mejor.ll + 1e-9) mejor = { alfa: a, ll };
    }
  }
  const alfa = mejor.alfa;
  const p = alfa === null ? Array(N).fill(1 / N) : conteo.map((c) => (c + alfa) / (T + N * alfa));
  return { p, alfa, peso: alfa === null ? 0 : T / (T + N * alfa), total: T, conteo, logBF: mejor.ll - logUnif, uniforme: alfa === null };
}

// ---------------------------------------------------------------- Generador de secuencias
/**
 * Reglas de "forma típica" (no cambian la probabilidad de una jugada concreta: todas valen 1 en 749 398,
 * pero así las secuencias se parecen a un sorteo real y evitan las jugadas que mucha gente repite).
 */
export function cumplePerfil(r, ultimo) {
  const repetidos = ultimo ? r.orden.filter((v) => ultimo.includes(v)).length : 0;
  return r.suma >= RANGO_SUMA[0] && r.suma <= RANGO_SUMA[1]
    && r.pares >= 1 && r.pares <= 4
    && r.bajos >= 1 && r.bajos <= 4
    && r.consec <= 1 && r.maxDecena <= 3 && !r.progresion && repetidos <= 1;
}
/** Penalización por popularidad (más gente juega esas jugadas: si salen, el premio se reparte). */
function popularidad(r) {
  let pen = 0;
  if (r.altos32 === 0) pen += 1; // todo en 1–31: parece fechas de cumpleaños
  if (r.orden.filter((v) => v % 5 === 0).length >= 3) pen += 0.5; // múltiplos de 5 (patrones en el boleto)
  if (r.orden.includes(7) && r.orden.includes(13)) pen += 0.3;
  return pen;
}

/**
 * Genera `cuantas` secuencias para el sorteo `numero` con los sorteos anteriores (siempre las mismas).
 * @returns {{secuencias: {nums:number[], suma, pares, bajos, score}[], modelo, cobertura}}
 */
export function generarSugerencias(sorteos, { numero, cuantas = 3, candidatos = 1500 } = {}) {
  const m = modeloLotto(sorteos);
  const rnd = mulberry32((numero || 1) * 7919 + 104729);
  const ultimo = sorteos.at(-1)?.numeros ?? null;
  const acum = [];
  m.p.reduce((a, v, i) => (acum[i] = a + v), 0);
  const total = acum[N - 1];
  const sacar = () => {
    const elegidos = new Set();
    let guard = 0;
    while (elegidos.size < K && guard++ < 200) {
      const r = rnd() * total;
      let i = 0;
      while (acum[i] < r) i++;
      elegidos.add(i);
    }
    return [...elegidos];
  };
  const vistos = new Set(), lista = [];
  for (let i = 0; i < candidatos; i++) {
    const r = rasgos(sacar());
    const clave = r.orden.join('-');
    if (vistos.has(clave) || !cumplePerfil(r, ultimo)) continue;
    vistos.add(clave);
    const lm = r.orden.reduce((s, v) => s + Math.log(m.p[v] * N), 0);
    lista.push({ r, score: lm - popularidad(r) + rnd() * 1e-6 });
  }
  lista.sort((a, b) => b.score - a.score);
  const usados = new Set(), elegidas = [];
  for (const c of lista) {
    if (c.r.orden.some((v) => usados.has(v))) continue;
    elegidas.push(c);
    c.r.orden.forEach((v) => usados.add(v));
    if (elegidas.length === cuantas) break;
  }
  return {
    sorteo: numero,
    secuencias: elegidas.map((c) => ({
      nums: c.r.orden, suma: c.r.suma, pares: c.r.pares, bajos: c.r.bajos,
      ventaja: Math.exp(c.r.orden.reduce((s, v) => s + Math.log(m.p[v] * N), 0) / K),
    })),
    modelo: { version: LOTTO.VERSION, alfa: m.alfa, peso: m.peso, extracciones: m.total / K, uniforme: m.uniforme },
  };
}

/** Probabilidad de que al menos una de varias jugadas SIN números repetidos acierte ≥ k en una extracción. */
export function probCobertura(nJugadas, k = 2) {
  const resto = N - nJugadas * K;
  let pNinguna = 0;
  const rec = (j, quedan, prod) => {
    if (j === nJugadas) { pNinguna += prod * comb(resto, quedan); return; }
    for (let a = 0; a <= Math.min(k - 1, quedan); a++) rec(j + 1, quedan - a, prod * comb(K, a));
  };
  rec(0, K, 1);
  return 1 - pNinguna / TOTAL_COMB;
}

// ---------------------------------------------------------------- Análisis
const cuenta = (a, b) => a.filter((v) => b.includes(v)).length;

/** Correlación de Pearson y su p-valor bilateral (aprox. t con n−2 gl vía normal para n grande). */
function correlacion(a, b) {
  const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  const r = saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
  const t = r * Math.sqrt((n - 2) / Math.max(1e-12, 1 - r * r));
  // t² con 1 gl en el numerador ~ F(1, n−2); para n = 41 la aproximación chi-cuadrado(1) basta para un indicador
  const p = pChi2(t * t * (1 - 1 / (2 * (n - 2))), 1);
  return { r, p };
}

/**
 * @param sorteos  sorteos del periodo a analizar
 * @param previos  sorteos anteriores al periodo (para revisar "fuera de muestra" lo que se encuentre)
 */
export function analizarLotto(sorteos, { tombola = 'lotto', previos = [] } = {}) {
  const ex = extracciones(sorteos, tombola);
  const n = ex.length;
  const freq = Array(N).fill(0), ultimo = Array(N).fill(-1);
  ex.forEach((e, i) => e.nums.forEach((v) => { freq[v]++; ultimo[v] = i; }));
  const atraso = ultimo.map((i) => (i < 0 ? null : n - 1 - i));
  const esperado = (n * K) / N;
  // Las 5 bolas de una extracción no son independientes (sin reemplazo): la varianza es (N−K)/(N−1) de la multinomial.
  const tFreq = chiCuadrado(freq, Array(N).fill(esperado), (N - K) / (N - 1));

  // Suma
  const sumas = ex.map((e) => e.nums.reduce((a, b) => a + b, 0));
  const binsSuma = [];
  for (let d = 0; d < 190; d += 20) binsSuma.push({ desde: d, hasta: d + 19 });
  const obsSuma = binsSuma.map((b) => sumas.filter((s) => s >= b.desde && s <= b.hasta).length);
  const espSuma = binsSuma.map((b) => (n * DIST_SUMA.slice(b.desde, b.hasta + 1).reduce((a, c) => a + c, 0)) / TOTAL_COMB);
  const tSuma = chiCuadrado(obsSuma, espSuma);
  const mediaSuma = n ? sumas.reduce((a, b) => a + b, 0) / n : 0;

  // Pares / bajos (cantidad por extracción, 0–5)
  const dist = (f) => { const c = Array(K + 1).fill(0); ex.forEach((e) => c[e.nums.filter(f).length]++); return c; };
  const obsPares = dist((v) => v % 2 === 0), espPares = Array.from({ length: K + 1 }, (_, k) => n * hiper(21, k));
  const obsBajos = dist((v) => v <= 20), espBajos = espPares.slice();
  const tPares = chiCuadrado(obsPares, espPares), tBajos = chiCuadrado(obsBajos, espBajos);

  // Decenas (00–09, 10–19, 20–29, 30–40)
  const tamDec = [10, 10, 10, 11];
  const obsDec = [0, 0, 0, 0];
  ex.forEach((e) => e.nums.forEach((v) => obsDec[Math.min(3, Math.floor(v / 10))]++));
  const espDec = tamDec.map((t) => (n * K * t) / N);
  const tDec = chiCuadrado(obsDec, espDec, (N - K) / (N - 1));

  // Consecutivos y repetidos del sorteo anterior (misma tómbola)
  const conConsec = ex.filter((e) => rasgos(e.nums).consec > 0).length;
  const reps = [];
  const porTipo = new Map();
  for (const e of ex) {
    const prev = porTipo.get(e.tipo);
    if (prev) reps.push(cuenta(e.nums, prev));
    porTipo.set(e.tipo, e.nums);
  }
  const obsRep = Array(K + 1).fill(0); reps.forEach((r) => obsRep[r]++);
  const espRep = Array.from({ length: K + 1 }, (_, k) => reps.length * probAciertos(k));
  const perfil = ex.filter((e, i) => cumplePerfil(rasgos(e.nums), null)).length;

  // Parejas que más salen juntas
  const parejas = new Map();
  for (const e of ex) {
    const o = [...e.nums].sort((a, b) => a - b);
    for (let i = 0; i < K; i++) for (let j = i + 1; j < K; j++) {
      const k = o[i] * 100 + o[j];
      parejas.set(k, (parejas.get(k) || 0) + 1);
    }
  }
  const topParejas = [...parejas.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 8)
    .map(([k, c]) => ({ a: Math.floor(k / 100), b: k % 100, c }));
  const nParejas = comb(N, 2), lambda = (n * comb(K, 2)) / nParejas;
  const pPoisMayorIgual = (m) => { let p = 0, t = Math.exp(-lambda); for (let i = 0; i < m; i++) { p += t; t *= lambda / (i + 1); } return 1 - p; };
  const espParejasTop = topParejas[0] ? nParejas * pPoisMayorIgual(topParejas[0].c) : 0;

  // Fuera de muestra: ¿cuántas veces salieron esas parejas antes del periodo?
  const exPrev = extracciones(previos, tombola);
  const lambdaPrev = (exPrev.length * comb(K, 2)) / nParejas;
  for (const t of topParejas) t.antes = exPrev.filter((e) => e.nums.includes(t.a) && e.nums.includes(t.b)).length;

  // ¿Los calientes siguen calientes? Frecuencias de la 1.ª mitad contra la 2.ª mitad del periodo.
  const mitad = Math.floor(n / 2), f1 = Array(N).fill(0), f2 = Array(N).fill(0);
  ex.forEach((e, i) => e.nums.forEach((v) => { (i < mitad ? f1 : f2)[v]++; }));
  const persistencia = { ...correlacion(f1, f2), mitad, top1: NUMS.slice().sort((x, y) => f1[y] - f1[x] || x - y).slice(0, 10) };
  persistencia.top1en2 = persistencia.top1.reduce((s, v) => s + f2[v], 0) / 10;
  persistencia.esperado2 = ((n - mitad) * K) / N;

  const orden = NUMS.map((v) => ({ n: v, c: freq[v], a: atraso[v] }));
  return {
    tombola, n, sorteos: sorteos.length, desde: sorteos[0]?.fecha, hasta: sorteos.at(-1)?.fecha,
    freq, atraso, esperado, tFreq, gapEsperado: N / K,
    top: orden.slice().sort((x, y) => y.c - x.c || (x.a ?? 1e9) - (y.a ?? 1e9) || x.n - y.n),
    frios: orden.slice().sort((x, y) => (y.a ?? 1e9) - (x.a ?? 1e9) || x.n - y.n),
    suma: { bins: binsSuma, obs: obsSuma, esp: espSuma, test: tSuma, media: mediaSuma, mediaTeorica: SUMA_MEDIA, de: SUMA_DE },
    pares: { obs: obsPares, esp: espPares, test: tPares },
    bajos: { obs: obsBajos, esp: espBajos, test: tBajos },
    decenas: { obs: obsDec, esp: espDec, test: tDec, rotulos: ['00–09', '10–19', '20–29', '30–40'] },
    consecutivos: { obs: conConsec, esp: n * P_CONSECUTIVOS },
    repetidos: { obs: obsRep, esp: espRep, n: reps.length, media: reps.length ? reps.reduce((a, b) => a + b, 0) / reps.length : 0 },
    perfil: { obs: perfil, n },
    parejas: { top: topParejas, esperadoPorPareja: lambda, espConTop: espParejasTop, previos: exPrev.length, esperadoAntes: lambdaPrev },
    persistencia,
  };
}

/** Compara una jugada con todo el historial. */
export function revisarJugada(nums, sorteos) {
  const r = rasgos(nums);
  const filas = sorteos.map((s) => ({ s, lotto: cuenta(nums, s.numeros), revancha: s.revancha?.length ? cuenta(nums, s.revancha) : null }));
  const tabla = [2, 3, 4, 5].map((k) => ({
    k,
    lotto: filas.filter((f) => f.lotto === k).length,
    revancha: filas.filter((f) => f.revancha === k).length,
    esperado: sorteos.length * probAciertos(k),
  }));
  const mejores = filas.filter((f) => Math.max(f.lotto, f.revancha ?? 0) >= 3)
    .sort((a, b) => Math.max(b.lotto, b.revancha ?? 0) - Math.max(a.lotto, a.revancha ?? 0) || b.s.sorteo - a.s.sorteo).slice(0, 6);
  const avisos = [];
  if (r.altos32 === 0) avisos.push('Todos los números son del 00 al 31: mucha gente juega fechas, así que si sale lo repartirías con más ganadores.');
  if (r.progresion) avisos.push('Es una progresión (mismo salto entre números): es de las jugadas más repetidas por la gente.');
  if (r.consec >= 2) avisos.push('Tiene varios números seguidos; en un sorteo real eso pasa poco y es una jugada popular.');
  if (r.maxDecena >= 3) avisos.push('Tiene 3 o más números de la misma decena; los sorteos reales suelen repartirse más.');
  if (r.suma < RANGO_SUMA[0] || r.suma > RANGO_SUMA[1]) avisos.push(`La suma (${r.suma}) está fuera del 70% central de los sorteos (${RANGO_SUMA[0]}–${RANGO_SUMA[1]}).`);
  const ult = sorteos.at(-1);
  if (ult && cuenta(nums, ult.numeros) >= 3) avisos.push('Repite 3 o más números del último sorteo: mucha gente hace eso.');
  return { rasgos: r, percentil: percentilSuma(r.suma), tabla, mejores, avisos, perfil: cumplePerfil(r, null), filas };
}

/**
 * Backtest: para cada sorteo, las secuencias que el modelo habría generado con los sorteos anteriores.
 * @returns {{porSorteo: Map<number,{secuencias, lotto:number[], revancha:number[]}>, dist:{lotto:number[], revancha:number[]}, jugadas:number}}
 */
export function backtest(sorteos, { desde = 1 } = {}) {
  const porSorteo = new Map();
  const dist = { lotto: Array(K + 1).fill(0), revancha: Array(K + 1).fill(0) };
  let jugadas = 0;
  for (let i = desde; i < sorteos.length; i++) {
    const s = sorteos[i];
    const g = generarSugerencias(sorteos.slice(0, i), { numero: s.sorteo });
    const lotto = g.secuencias.map((q) => cuenta(q.nums, s.numeros));
    const revancha = g.secuencias.map((q) => cuenta(q.nums, s.revancha || []));
    lotto.forEach((k) => dist.lotto[k]++);
    if (s.revancha?.length) revancha.forEach((k) => dist.revancha[k]++);
    jugadas += g.secuencias.length;
    porSorteo.set(s.sorteo, { secuencias: g.secuencias, lotto, revancha });
  }
  return { porSorteo, dist, jugadas };
}
