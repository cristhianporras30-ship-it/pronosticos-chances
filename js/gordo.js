// Análisis estadístico del Gordo Navideño (sin dependencias: corre en el navegador y en Deno).
//
// Datos: frecuencia de cada número 00–99 como premio mayor (1960 en adelante)
// e historial por año (número y, cuando se conoce, la serie).
//
// Modelo: bayes empírico Dirichlet–multinomial (ebSimetrico). La concentración α se estima con los
// propios datos, así que ellos deciden cuánto pesa la historia: si no hay favoritos, todos quedan en 1 %.
// Se combina la estimación por número, terminación y decena. El sorteo es aleatorio.

export const GORDO_2026 = { anio: 2026, fecha: '2026-12-20', hora: '19:30' };

const p2 = (n) => String(n).padStart(2, '0');

// ---------------------------------------------------------------- Chi-cuadrado
function lnGamma(z) {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let x = z, y = z, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const c of g) ser += c / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}
/** Q(a, x): gamma incompleta regularizada superior. */
function gammaQ(a, x) {
  if (x <= 0) return 1;
  if (x < a + 1) { // serie
    let sum = 1 / a, del = sum, ap = a;
    for (let n = 0; n < 200; n++) { del *= x / ++ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-12) break; }
    return 1 - sum * Math.exp(-x + a * Math.log(x) - lnGamma(a));
  }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d; // fracción continua
  for (let i = 1; i < 200; i++) {
    const an = -i * (i - a); b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  return Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h;
}
/** p-valor de una chi-cuadrado con `gl` grados de libertad. */
export const pChi2 = (chi2, gl) => gammaQ(gl / 2, chi2 / 2);
/** Prueba chi-cuadrado de bondad de ajuste contra una distribución uniforme. */
export function chiUniforme(observados) {
  const n = observados.reduce((a, b) => a + b, 0);
  const e = n / observados.length;
  const chi2 = observados.reduce((s, o) => s + (o - e) ** 2 / e, 0);
  const gl = observados.length - 1;
  return { chi2, gl, p: gammaQ(gl / 2, chi2 / 2), esperado: e };
}

// ---------------------------------------------------------------- Azar reproducible
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function elegir(pesos, rnd) {
  const total = pesos.reduce((a, b) => a + b, 0);
  let r = rnd() * total;
  for (let i = 0; i < pesos.length; i++) { r -= pesos[i]; if (r <= 0) return i; }
  return pesos.length - 1;
}
const factorial = (k) => (k <= 1 ? 1 : k * factorial(k - 1));

// ---------------------------------------------------------------- Bayes empírico
/**
 * Dirichlet–multinomial simétrico con α estimado por máxima verosimilitud marginal (bayes empírico).
 * Compara una rejilla de α (10^-1 … 10^4) contra el modelo uniforme (α → ∞, cada categoría 1/K).
 * Si ningún α explica los datos mejor que el azar puro, la historia pesa 0 %.
 * La probabilidad de la categoría i es (α + cᵢ) / (Kα + N); el peso de la historia es N / (N + Kα).
 */
export function ebSimetrico(conteos) {
  const K = conteos.length, N = conteos.reduce((a, b) => a + b, 0);
  const uniforme = conteos.map(() => 1 / K);
  if (!N) return { p: uniforme, alfa: null, peso: 0, logBF: 0, N, K };
  const lmU = N * Math.log(1 / K); // misma secuencia observada bajo el azar puro
  const lm = (a) => lnGamma(K * a) - lnGamma(K * a + N) + conteos.reduce((s, c) => s + lnGamma(a + c) - lnGamma(a), 0);
  let mejor = { alfa: null, l: lmU };
  for (let e = -1; e <= 4.0001; e += 0.05) {
    const a = 10 ** e, l = lm(a);
    if (l > mejor.l + 1e-9) mejor = { alfa: a, l };
  }
  if (mejor.alfa === null) return { p: uniforme, alfa: null, peso: 0, logBF: 0, N, K };
  const a = mejor.alfa;
  return { p: conteos.map((c) => (a + c) / (K * a + N)), alfa: a, peso: N / (N + K * a), logBF: mejor.l - lmU, N, K };
}

// ---------------------------------------------------------------- Análisis
/**
 * @param frecuencia [{numero:'00', veces:n, desde, hasta}]
 * @param historico  [{anio, numero, serie|null}]
 */
export function analizarGordo(frecuencia, historico, { semilla = GORDO_2026.anio } = {}) {
  const veces = Array(100).fill(0);
  for (const f of frecuencia) veces[+f.numero] = f.veces;
  const N = veces.reduce((a, b) => a + b, 0);
  const desde = Math.min(...frecuencia.map((f) => f.desde ?? 1960));
  const hasta = Math.max(...frecuencia.map((f) => f.hasta ?? 0));

  // Probabilidad por número, terminación y decena: los datos deciden cuánto pesa la historia
  const term = Array(10).fill(0), dec = Array(10).fill(0);
  veces.forEach((c, i) => { term[i % 10] += c; dec[Math.floor(i / 10)] += c; });
  const ebNum = ebSimetrico(veces), ebTerm = ebSimetrico(term), ebDec = ebSimetrico(dec);
  const pNum = ebNum.p, pTerm = ebTerm.p, pDec = ebDec.p;
  // Modelo combinado (media geométrica normalizada)
  const crudo = veces.map((_, i) => Math.cbrt(pNum[i] * pTerm[i % 10] * pDec[Math.floor(i / 10)]));
  const sumaC = crudo.reduce((a, b) => a + b, 0);
  const pModelo = crudo.map((x) => x / sumaC);

  const orden = [...pModelo.keys()].sort((a, b) => pModelo[b] - pModelo[a] || veces[b] - veces[a] || a - b);
  const top = orden.slice(0, 10).map((i) => ({ numero: p2(i), veces: veces[i], p: pModelo[i] }));

  // ¿Se comportan como azar? Distribución de "veces" contra Poisson(N/100)
  const lambda = N / 100;
  const maxV = Math.max(...veces);
  const dispersion = Array.from({ length: maxV + 1 }, (_, k) => ({
    veces: k,
    observado: veces.filter((c) => c === k).length,
    esperado: 100 * Math.exp(-lambda) * lambda ** k / factorial(k),
  }));

  // Series conocidas: frecuencia de cada dígito por posición
  const series = historico.filter((h) => h.serie).sort((a, b) => a.anio - b.anio);
  const posiciones = [0, 1, 2].map((pos) => {
    const c = Array(10).fill(0);
    for (const s of series) c[+s.serie[pos]]++;
    return c;
  });
  const global = Array(10).fill(0);
  posiciones.forEach((c) => c.forEach((v, d) => { global[d] += v; }));
  const ebPos = posiciones.map((c) => ebSimetrico(c));
  const pPos = ebPos.map((e) => e.p);
  const mejorDigito = (c) => [...c.keys()].sort((a, b) => c[b] - c[a] || global[b] - global[a] || a - b)[0];
  const seriePred = posiciones.map(mejorDigito).join('');

  // Quiniela reproducible: 5 combinaciones sorteadas con el modelo
  const rnd = mulberry32(semilla * 7919);
  const quiniela = [];
  const usados = new Set([orden[0]]);
  while (quiniela.length < 5) {
    const i = elegir(pModelo, rnd);
    if (usados.has(i)) continue;
    usados.add(i);
    quiniela.push({ numero: p2(i), serie: pPos.map((p) => elegir(p, rnd)).join(''), p: pModelo[i] });
  }

  const conAnio = [...historico].sort((a, b) => b.anio - a.anio);
  const ultimoAnio = new Map();
  for (const h of [...historico].sort((a, b) => a.anio - b.anio)) ultimoAnio.set(h.numero, h.anio);

  const pred = orden[0];
  return {
    N, desde, hasta, veces, pNum, pModelo, top, orden,
    eb: { num: ebNum, term: ebTerm, dec: ebDec, pos: ebPos },
    term, dec, pruebaTerm: chiUniforme(term), pruebaDec: chiUniforme(dec),
    dispersion, lambda,
    pares: veces.reduce((s, c, i) => s + (i % 2 === 0 ? c : 0), 0),
    bajos: veces.reduce((s, c, i) => s + (i < 50 ? c : 0), 0),
    calientes: veces.map((c, i) => ({ n: p2(i), c })).filter((x) => x.c === maxV).map((x) => x.n),
    nunca: veces.map((c, i) => ({ n: p2(i), c })).filter((x) => x.c === 0).map((x) => x.n),
    series, posiciones, global,
    historico: conAnio, ultimoAnio,
    prediccion: {
      numero: p2(pred), serie: seriePred,
      pModelo: pModelo[pred], pReal: 0.01, pRealSerie: 0.00001,
      veces: veces[pred], terminacion: pred % 10, decena: Math.floor(pred / 10),
    },
    quiniela,
  };
}

/** Resumen compacto para mandarle a la IA. */
export function resumenParaIA(a) {
  return {
    sorteo: `Gordo Navideño ${GORDO_2026.anio} (Costa Rica, JPS), ${GORDO_2026.fecha} ${GORDO_2026.hora}`,
    mecanica: 'Premio mayor = un número 00-99 y una serie 000-999, ambos al azar con esferas.',
    periodo: `${a.desde}-${a.hasta}`, sorteos: a.N,
    veces_por_numero: Object.fromEntries(a.veces.map((c, i) => [p2(i), c]).filter(([, c]) => c > 0)),
    nunca_han_salido: a.nunca,
    terminaciones: a.term, decenas: a.dec,
    chi2_terminaciones: { chi2: +a.pruebaTerm.chi2.toFixed(2), p: +a.pruebaTerm.p.toFixed(3) },
    chi2_decenas: { chi2: +a.pruebaDec.chi2.toFixed(2), p: +a.pruebaDec.p.toFixed(3) },
    ultimos_anios: a.historico.filter((h) => h.anio >= 2008).map((h) => `${h.anio}: ${h.numero}${h.serie ? ' serie ' + h.serie : ''}`),
    modelo: 'Bayes empírico Dirichlet–multinomial: los datos deciden cuánto pesa la historia',
    peso_historia: { numeros: `${Math.round(a.eb.num.peso * 100)}%`, terminaciones: `${Math.round(a.eb.term.peso * 100)}%`, decenas: `${Math.round(a.eb.dec.peso * 100)}%` },
    modelo_top5: a.top.slice(0, 5).map((t) => `${t.numero} (${(t.p * 100).toFixed(2)}%)`),
    prediccion_modelo: `${a.prediccion.numero} serie ${a.prediccion.serie}`,
  };
}
