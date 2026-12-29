// 3 Monazos (JPS de Costa Rica): reglas, modalidades, algoritmo de sugerencias y estadísticas.
// Un sorteo es { fecha: 'YYYY-MM-DD', hora: 'HH:MM', numero: 'NNN' }, en orden de fecha y hora.
// Copia idéntica en supabase/functions/sync-monazos (una prueba lo comprueba). Sin dependencias: corre en el navegador, Deno y Node.

export const MZ = { HORAS: ['12:55', '16:30', '19:30'], VERSION: 'monazos-comite-1' };

/**
 * Modalidades y premios (veces lo apostado). Reglamento de la JPS, artículo 6 (vigente desde el 5 ago 2024).
 * `exacto`: los 3 en orden; `parcial`: la segunda forma de ganar. En las de desorden los 3 números deben ser distintos.
 */
export const MODOS = {
  final: { id: 'final', nombre: 'Orden + últimos dos', corto: 'Orden + 2 últimos', exacto: 500, parcial: 15, repetidos: true, como: 'Ganas si pegas los 3 en orden, o solo los 2 últimos en orden.' },
  orden: { id: 'orden', nombre: 'Orden', corto: 'Orden', exacto: 650, parcial: 0, repetidos: true, como: 'Ganas solo si pegas los 3 números en el mismo orden.' },
  combo: { id: 'combo', nombre: 'Orden + desorden', corto: 'Orden + desorden', exacto: 500, parcial: 25, repetidos: false, como: 'Ganas si salen tus 3 números, y mucho más si salen en orden.' },
  desorden: { id: 'desorden', nombre: 'Desorden', corto: 'Desorden', exacto: 100, parcial: 100, repetidos: false, como: 'Ganas si salen tus 3 números en cualquier orden.' },
};
export const APUESTA = { min: 100, max: 50000, paso: 100 };

const dig = (n) => [+n[0], +n[1], +n[2]];
export const tresCifras = (n) => String(n).padStart(3, '0');
export const distintos = (n) => new Set(n).size === 3;
export const jugadaValida = (modo, n) => /^\d{3}$/.test(n) && (MODOS[modo].repetidos || distintos(n));
const mismas = (a, b) => [...a].sort().join('') === [...b].sort().join('');

/** Cuántas veces lo apostado paga la jugada `j` si sale `salio` (0 = no gana). */
export function premio(modo, j, salio) {
  const m = MODOS[modo];
  if (j === salio) return m.exacto;
  if (modo === 'final') return j.slice(1) === salio.slice(1) ? m.parcial : 0;
  return (modo === 'combo' || modo === 'desorden') && mismas(j, salio) ? m.parcial : 0;
}

/** Números con los que gana una jugada, además del exacto. */
function ganaTambien(modo, j) {
  if (modo === 'final') return Array.from({ length: 10 }, (_, d) => d + j.slice(1)).filter((x) => x !== j);
  if (modo === 'orden') return [];
  const [a, b, c] = j;
  return [...new Set([a + b + c, a + c + b, b + a + c, b + c + a, c + a + b, c + b + a])].filter((x) => x !== j);
}
/**
 * Probabilidad de ganar algo y parte de lo apostado que vuelve en promedio.
 * `P` son las 1000 probabilidades del algoritmo; sin `P`, las del azar.
 */
export function valor(modo, j, P) {
  const p = (n) => (P ? P[+n] : 0.001), m = MODOS[modo];
  const exacta = p(j), resto = ganaTambien(modo, j).reduce((a, n) => a + p(n), 0);
  return { exacta, alguna: exacta + resto, retorno: m.exacto * exacta + m.parcial * resto };
}
/** Lo que cuesta y lo que da jugar `jugadas` números distintos en `sorteos` sorteos. */
export function cuentas({ modo, jugadas = 1, sorteos = 1, monto = 100 }) {
  const v = valor(modo, '012'), gasto = jugadas * sorteos * monto;
  return { ...v, gasto, vuelve: gasto * v.retorno, algunPremio: 1 - (1 - Math.min(1, jugadas * v.alguna)) ** sorteos };
}

/** Próximo sorteo que todavía no se ha jugado. `juega(fecha, hora)` dice qué días no hay sorteo. */
export function proximoSorteo(ahoraMs, juega) {
  for (let d = 0; d < 12; d++) {
    const fecha = new Date(ahoraMs - 6 * 3600000 + d * 86400000).toISOString().slice(0, 10); // Costa Rica: UTC-6
    for (const hora of MZ.HORAS) if (Date.parse(`${fecha}T${hora}:00-06:00`) > ahoraMs && juega(fecha, hora)) return { fecha, hora };
  }
  return null;
}
/** Sorteo anterior a uno dado. */
export function sorteoAnterior({ fecha, hora }, juega) {
  const i = MZ.HORAS.indexOf(hora);
  for (let d = 0; d < 12; d++) {
    const f = new Date(Date.parse(`${fecha}T12:00:00Z`) - d * 86400000).toISOString().slice(0, 10);
    for (let k = d ? 2 : i - 1; k >= 0; k--) if (juega(f, MZ.HORAS[k])) return { fecha: f, hora: MZ.HORAS[k] };
  }
  return null;
}

// ============================================================ Algoritmo: comité de estrategias
// Cada estrategia (números calientes, fríos, atrasados, lo que le sigue al anterior, las jaladeras…) apuesta en cada
// sorteo usando solo los anteriores. Gana peso la que acierta más que el azar y lo pierde la que acierta menos.
// El azar puro también compite, con la mitad del peso inicial. `capital` es lo que tendría el comité por cada ₡1 puesto
// contra un sorteo justo: por azar pasa de 20 menos de 1 vez en 20 (desigualdad de Ville), así que 20 es la señal de alerta.
export const UMBRAL = 20;
const CAMBIO = 0.0002; // peso que vuelve a repartirse en cada sorteo, por si una estrategia empieza a servir después
const VENTANAS = [[Infinity, 'todo el historial'], [1070, 'el último año'], [360, 'los últimos 4 meses'], [90, 'el último mes']];

const norma = (a) => { let s = 0; for (const x of a) s += x; return a.map((x) => x / s); };
const invertir = (a) => norma(a.map((x) => 1 / x));
const suave = (c, k) => { let s = k; for (const x of c) s += x; return Array.from(c, (x) => (x + k / c.length) / s); };
const ceros = (n) => new Float64Array(n);
const PLANO = Array(10).fill(0.1), PLANO2 = Array(100).fill(0.01);
/** Tres distribuciones de un dígito → primer dígito y últimos dos. */
const deDigitos = (q) => { const b = new Array(100); for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) b[i * 10 + j] = q[1][i] * q[2][j]; return [q[0], b]; };

/**
 * Recorre los sorteos y devuelve { P, pesoAzar, capital, capitalMax, estrategias: [{ nombre, peso }], n }.
 * `jaladeras`: [{ nombre, datos: { '00': ['12', …] } }]. `alPredecir(i, P)` recibe la predicción de cada sorteo desde `desde`.
 */
export function comite(sorteos, { jaladeras = [], desde = Infinity, alPredecir } = {}) {
  const N = sorteos.map((s) => dig(s.numero)), H = sorteos.map((s) => MZ.HORAS.indexOf(s.hora)), n = N.length;
  const vent = VENTANAS.map(() => [ceros(10), ceros(10), ceros(10)]);
  const hora = [0, 1, 2].map(() => ({ todo: [ceros(10), ceros(10), ceros(10)], anio: [ceros(10), ceros(10), ceros(10)], ix: [] }));
  const par = [ceros(100), ceros(100)], ult = [0, 1, 2].map(() => Array(10).fill(-1));
  const trans = [1, 3].map(() => [0, 1, 2].map(() => Array.from({ length: 10 }, () => new Float64Array(10).fill(20))));
  const jal = jaladeras.map((l) => Array.from({ length: 100 }, (_, k) => {
    const f = Array(100).fill(1);
    for (const x of l.datos[String(k).padStart(2, '0')] || []) f[+x] += 1; // un jalado vale el doble que uno que no
    return norma(f);
  }));

  const E = [];
  const digitos = (nombre, fn) => E.push({ nombre, fn: (t) => { const q = fn(t); return q ? { q } : null; } });
  VENTANAS.forEach(([, txt], k) => {
    digitos(`Calientes de ${txt}`, () => vent[k].map((c) => suave(c, 100)));
    digitos(`Fríos de ${txt}`, () => vent[k].map((c) => invertir(suave(c, 100))));
  });
  for (const [c, txt] of [['todo', 'todo el historial'], ['anio', 'el último año']]) {
    digitos(`Calientes de su horario, ${txt}`, (t) => hora[H[t]][c].map((x) => suave(x, 100)));
    digitos(`Fríos de su horario, ${txt}`, (t) => hora[H[t]][c].map((x) => invertir(suave(x, 100))));
  }
  ['todo el historial', 'el último año'].forEach((txt, k) => {
    E.push({ nombre: `Últimos dos más salidos de ${txt}`, fn: () => ({ q: [suave(vent[k][0], 100)], b: suave(par[k], 1000) }) });
    E.push({ nombre: `Últimos dos menos salidos de ${txt}`, fn: () => ({ q: [invertir(suave(vent[k][0], 100))], b: invertir(suave(par[k], 1000)) }) });
  });
  for (const [sg, txt] of [[1, 'Atrasados'], [-1, 'Recientes']]) {
    digitos(txt, (t) => ult.map((u) => norma(u.map((x) => Math.exp(sg * 0.15 * Math.min(3, Math.max(-1, ((x < 0 ? 30 : t - x) - 10) / 10)))))));
  }
  [[1, 'al sorteo anterior'], [3, 'al de ayer a la misma hora']].forEach(([atras, txt], k) => {
    digitos(`Lo que le sigue ${txt}`, (t) => (t < atras ? null : trans[k].map((m, p) => norma(Array.from(m[N[t - atras][p]])))));
    for (const [f, v] of [[1.15, 'Repite'], [0.85, 'No repite']]) {
      digitos(`${v} dígitos (respecto ${txt})`, (t) => (t < atras ? null : N[t - atras].map((x) => norma(PLANO.map((_, d) => (d === x ? f : 1))))));
    }
    jal.forEach((J, i) => E.push({ nombre: `Jaladera ${jaladeras[i].nombre} (respecto ${txt})`, fn: (t) => (t < atras ? null : { q: [PLANO], b: J[N[t - atras][1] * 10 + N[t - atras][2]] }) }));
  });
  digitos('Vecinos del sorteo anterior', (t) => (t < 1 ? null : N[t - 1].map((x) => norma(PLANO.map((_, d) => ((d === (x + 1) % 10 || d === (x + 9) % 10) ? 1.12 : 1))))));
  for (const [sg, txt] of [[1, 'La suma se compensa'], [-1, 'La suma sigue igual']]) {
    digitos(txt, (t) => {
      if (t < 30) return null;
      let s = 0; for (let i = t - 30; i < t; i++) s += N[i][0] + N[i][1] + N[i][2];
      const q = norma(PLANO.map((_, d) => Math.exp(sg * 0.02 * (13.5 - s / 30) * (d - 4.5))));
      return [q, q, q];
    });
  }

  const K = E.length;
  let w0 = 0.5, w = Array(K).fill(0.5 / K), log = 0, max = 0;
  /** Predicción del sorteo t mezclando todas las estrategias según su peso. */
  const mezclar = (t) => {
    const P = new Float64Array(1000).fill(w0 * 0.001);
    E.forEach((e, k) => {
      if (w[k] < 1e-7) { for (let i = 0; i < 1000; i++) P[i] += w[k] * 0.001; return; }
      const r = e.fn(t);
      const [a, b] = !r ? [PLANO, PLANO2] : r.b ? [r.q[0], r.b] : deDigitos(r.q);
      for (let i = 0; i < 10; i++) for (let j = 0; j < 100; j++) P[i * 100 + j] += w[k] * a[i] * b[j];
    });
    return P;
  };
  const sumar = (cs, x, s) => { for (let p = 0; p < 3; p++) cs[p][x[p]] += s; };
  for (let t = 0; t < n; t++) {
    if (alPredecir && t >= desde) alPredecir(t, mezclar(t));
    const x = N[t], xb = x[1] * 10 + x[2];
    let m = w0;
    const g = E.map((e, k) => {
      const r = e.fn(t), v = !r ? 1 : r.b ? 1000 * r.q[0][x[0]] * r.b[xb] : 1000 * r.q[0][x[0]] * r.q[1][x[1]] * r.q[2][x[2]];
      m += w[k] * v;
      return v;
    });
    log += Math.log(m); max = Math.max(max, log);
    w0 = (1 - CAMBIO) * (w0 / m) + CAMBIO * 0.5;
    w = w.map((v, k) => (1 - CAMBIO) * (v * g[k] / m) + CAMBIO * 0.5 / K);
    // Lo que se aprende de este sorteo sirve desde el siguiente
    VENTANAS.forEach(([v], k) => { sumar(vent[k], x, 1); if (t >= v) sumar(vent[k], N[t - v], -1); });
    par[0][xb]++; par[1][xb]++;
    if (t >= 1070) par[1][N[t - 1070][1] * 10 + N[t - 1070][2]]--;
    const h = hora[H[t]];
    sumar(h.todo, x, 1); sumar(h.anio, x, 1); h.ix.push(t);
    if (h.ix.length > 357) sumar(h.anio, N[h.ix[h.ix.length - 358]], -1);
    for (let p = 0; p < 3; p++) { ult[p][x[p]] = t; if (t >= 1) trans[0][p][N[t - 1][p]][x[p]]++; if (t >= 3) trans[1][p][N[t - 3][p]][x[p]]++; }
  }
  return {
    n, capital: Math.exp(log), capitalMax: Math.exp(max), pesoAzar: w0,
    estrategias: E.map((e, k) => ({ nombre: e.nombre, peso: w[k] })).sort((a, b) => b.peso - a.peso),
    /** Probabilidades de los 1000 números para el siguiente sorteo, que se juega a la `hora` dada. */
    predecir: (horaSig) => { H.push(MZ.HORAS.indexOf(horaSig)); const P = mezclar(n); H.pop(); return P; },
  };
}

/** Generador de números al azar con semilla (mismo sorteo, mismas sugerencias). */
export function semilla(texto) {
  let a = 2166136261;
  for (const c of texto) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Las `cuantas` mejores jugadas de una modalidad: las de mayor probabilidad de ganar que no se estorban entre sí.
 * No comparten dígito en la misma posición, así nunca se paga dos veces por el mismo resultado.
 */
export function mejores(modo, P, { cuantas = 3, azar = Math.random } = {}) {
  const lista = [];
  for (let i = 0; i < 1000; i++) {
    const n = tresCifras(i);
    if (jugadaValida(modo, n)) { const v = valor(modo, n, P); lista.push({ n, alguna: v.alguna, orden: v.alguna * 1e6 + v.exacta * 1e3 + azar() * 1e-6 }); }
  }
  lista.sort((a, b) => b.orden - a.orden);
  const out = [];
  for (const c of lista) {
    if (out.length === cuantas) break;
    if (out.some((o) => o.n[0] === c.n[0] || o.n[1] === c.n[1] || o.n[2] === c.n[2] || mismas(o.n, c.n))) continue;
    out.push({ n: c.n, p: c.alguna });
  }
  return out;
}

/** Sugerencias del sorteo { fecha, hora } con los sorteos anteriores a él. */
export function sugerir(sorteos, jaladeras, prox) {
  const c = comite(sorteos, { jaladeras }), P = c.predecir(prox.hora);
  const jugadas = {};
  for (const modo of Object.keys(MODOS)) {
    jugadas[modo] = mejores(modo, P, { azar: semilla(`${prox.fecha} ${prox.hora} ${modo}`) }).map((j) => ({ n: j.n, p: +j.p.toFixed(6) }));
  }
  return {
    jugadas,
    modelo: {
      version: MZ.VERSION, sorteos: c.n, capital: +c.capital.toFixed(3), capitalMax: +c.capitalMax.toFixed(3), pesoAzar: +c.pesoAzar.toFixed(4),
      estrategias: c.estrategias.slice(0, 5).map((e) => ({ nombre: e.nombre, peso: +e.peso.toFixed(4) })), total: c.estrategias.length,
    },
  };
}

/** Jugada al azar válida para la modalidad. */
export function alAzar(modo, azar = Math.random) {
  for (;;) { const n = tresCifras(Math.floor(azar() * 1000)); if (jugadaValida(modo, n)) return n; }
}

/** Resultado de un grupo de jugadas ya sorteadas: [{ modo, jugadas: ['123'], salio }] → premios y lo que pagaron. */
export function balance(filas) {
  let compradas = 0, premios = 0, veces = 0, esperados = 0;
  for (const f of filas) {
    for (const j of f.jugadas) {
      const v = premio(f.modo, j, f.salio);
      compradas++; esperados += valor(f.modo, j).alguna;
      if (v) { premios++; veces += v; }
    }
  }
  return { compradas, premios, veces, esperados };
}

// ============================================================ Estadísticas
/** Resumen de un periodo: dígitos por posición, últimos dos, tipos de número y atrasos. */
export function analizar(sorteos) {
  const n = sorteos.length;
  const pos = [0, 1, 2].map(() => Array.from({ length: 10 }, (_, d) => ({ d, veces: 0, atraso: n })));
  const finales = Array.from({ length: 100 }, (_, i) => ({ n: String(i).padStart(2, '0'), veces: 0, atraso: n }));
  const numeros = new Map(), tipos = { trio: 0, pareja: 0, distintos: 0 };
  sorteos.forEach((s, i) => {
    dig(s.numero).forEach((d, p) => { pos[p][d].veces++; pos[p][d].atraso = n - 1 - i; });
    const f = finales[+s.numero.slice(1)]; f.veces++; f.atraso = n - 1 - i;
    if (!numeros.has(s.numero)) numeros.set(s.numero, []);
    numeros.get(s.numero).push(s);
    tipos[['trio', 'pareja', 'distintos'][new Set(s.numero).size - 1]]++;
  });
  const chi = pos.map((c) => (n ? c.reduce((a, x) => a + (x.veces - n / 10) ** 2 / (n / 10), 0) : 0));
  return {
    n, pos, chi, finales, tipos, esperadosTipos: { trio: n * 0.01, pareja: n * 0.27, distintos: n * 0.72 },
    repetidos: [...numeros].filter(([, v]) => v.length > 1).map(([num, v]) => ({ n: num, veces: v.length, ultima: v[v.length - 1] })).sort((a, b) => b.veces - a.veces || b.ultima.fecha.localeCompare(a.ultima.fecha)),
  };
}

/** Cómo le habría ido a una jugada en cada sorteo del periodo. */
export function historia(j, sorteos) {
  const de = (f) => { const l = sorteos.filter(f); return { veces: l.length, ultima: l[l.length - 1] || null }; };
  return {
    orden: de((s) => s.numero === j),
    desorden: de((s) => mismas(s.numero, j)),
    finales: de((s) => s.numero.slice(1) === j.slice(1)),
  };
}
