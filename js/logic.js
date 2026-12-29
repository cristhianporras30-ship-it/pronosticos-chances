import { pChi2 } from './gordo.js?v=20261228a';
import { juegaJPS } from './calendario.js?v=20261228a';

// ============ Utilidades de números y fechas ============
export const pad2 = (n) => String(n).padStart(2, '0');

/** Normaliza un valor a número de chance "00".."99" o null. */
export function normNum(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!/^\d{1,2}$/.test(s)) return null;
  return pad2(parseInt(s, 10));
}

export const isoLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const hoyISO = () => isoLocal(new Date());
export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDias(iso, n) {
  const d = parseISO(iso);
  return isoLocal(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}
export const normHora = (h) => String(h || '00:00').slice(0, 5);
export function fmtHora(h) {
  const [H, M] = normHora(h).split(':').map(Number);
  return `${((H + 11) % 12) + 1}:${pad2(M)} ${H >= 12 ? 'PM' : 'AM'}`;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function fmtFecha(iso, largo = false) {
  const d = parseISO(iso);
  const o = largo
    ? { weekday: 'long', day: 'numeric', month: 'long' }
    : { weekday: 'short', day: 'numeric', month: 'short' };
  return cap(d.toLocaleDateString('es', o).replace(/\./g, ''));
}
export function relDia(iso) {
  const h = hoyISO();
  if (iso === h) return 'Hoy';
  if (iso === addDias(h, -1)) return 'Ayer';
  if (iso === addDias(h, 1)) return 'Mañana';
  return '';
}
/** Minutos desde ahora hasta la hora del sorteo en la fecha dada (negativo = ya pasó). */
export function minutosPara(fecha, hora, ahora = new Date()) {
  const [H, M] = normHora(hora).split(':').map(Number);
  const d = parseISO(fecha);
  d.setHours(H, M, 0, 0);
  return Math.round((d - ahora) / 60000);
}
export function fmtFalta(min) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// ============ Sorteos y cadenas ============
export const claveRes = (fecha, sorteoId) => `${fecha}|${sorteoId}`;

export function indexarResultados(resultados) {
  const m = new Map();
  for (const r of resultados) m.set(claveRes(r.fecha, r.sorteo_id), r);
  return m;
}

export function etiquetaSorteo(s) {
  return s.nombre ? `${s.nombre} · ${fmtHora(s.hora)}` : fmtHora(s.hora);
}

/**
 * La "cadena" del día: todos los sorteos activos en orden de hora, mezclando países
 * (Nica 11 AM → CR 12:55 → Nica 3 PM → CR 4:30 → CR 7:30 → Nica 9 PM).
 */
export function cadenaDe(sorteos) {
  return sorteos
    .filter((x) => x.activo)
    .sort((a, b) => normHora(a.hora).localeCompare(normHora(b.hora)) || a.pais.localeCompare(b.pais));
}

/** Países activos, ordenados por su primer sorteo del día. */
export function paisesActivos(sorteos) {
  const m = new Map();
  for (const s of sorteos) {
    if (!s.activo) continue;
    const h = normHora(s.hora);
    if (!m.has(s.pais) || h < m.get(s.pais)) m.set(s.pais, h);
  }
  return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([p]) => p);
}

/** ¿El sorteo se juega ese día? Costa Rica sigue el calendario de la JPS y la Papa descansa el 1 de enero y el 25 de diciembre. */
export function juegaEn(s, fecha) {
  if (s.desde && fecha < s.desde) return false;
  if (s.pais === 'Costa Rica') return juegaJPS(fecha, s.hora);
  return s.pais !== 'Papa Caliente' || !['01-01', '12-25'].includes(fecha.slice(5));
}

/** Minutos que se le dan a la carga automática antes de avisar que falta un resultado (la de Papa casi nunca entra). */
const esperaAviso = (s) => (s.soloRecibe ? 20 : 45);
/**
 * Sorteos que ya jugaron y siguen sin resultado, del más nuevo al más viejo y dentro del día en orden de hora.
 * `inicio(s)` = primera fecha con datos de ese sorteo: antes de ella no se le puede exigir nada.
 */
export function sorteosPendientes(sorteos, resIdx, { desde, hasta, inicio = () => desde, ahora = new Date() }) {
  const cad = cadenaDe(sorteos), out = [];
  for (let f = hasta; f >= desde; f = addDias(f, -1)) {
    for (const s of cad) {
      const ini = inicio(s);
      if (!ini || f < ini || !juegaEn(s, f) || resIdx.has(claveRes(f, s.id))) continue;
      if (minutosPara(f, s.hora, ahora) <= -esperaAviso(s)) out.push({ fecha: f, sorteo: s });
    }
  }
  return out;
}

/**
 * Sorteos que alimentan el pronóstico de `s` en `fecha` (cadena con todos los países):
 *  - si no es el primero del día → todos los anteriores del mismo día
 *  - si es el primero → todos los del día anterior
 * Un sorteo con `soloRecibe` (Papa Caliente) usa las jaladeras de los demás y las suyas,
 * pero sus resultados no cuentan para los otros sorteos.
 */
export function fuentesDe(s, fecha, sorteos, resIdx) {
  const todos = cadenaDe(sorteos).filter((x) => !x.soloRecibe || x.pais === s.pais);
  const cad = todos.filter((x) => juegaEn(x, fecha));
  const i = cad.findIndex((x) => x.id === s.id);
  if (i < 0) return [];
  const item = (f) => (x) => ({ sorteo: x, fecha: f, res: resIdx.get(claveRes(f, x.id)) || null });
  if (i > 0) return [{ fecha, rel: 'mismo', items: cad.slice(0, i).map(item(fecha)) }];
  const f = addDias(fecha, -1);
  return [{ fecha: f, rel: 'anterior', items: todos.filter((x) => juegaEn(x, f)).map(item(f)) }];
}

/**
 * Combina las jaladeras de las fuentes.
 * ranking: [{numero, count, mejorPos, de:[índices de fuente]}] ordenado por
 *   nº de jaladeras en que aparece ↓, mejor posición ↑, número ↑
 */
export function pronostico(grupos, jal) {
  const fuentes = [];
  for (const g of grupos) {
    for (const it of g.items) {
      if (!it.res) continue;
      fuentes.push({ ...it, numero: it.res.numero, lista: jal[it.res.numero] || [] });
    }
  }
  const map = new Map();
  fuentes.forEach((f, fi) => {
    f.lista.forEach((n, pos) => {
      const rel = f.lista.length > 1 ? pos / f.lista.length : 0; // 0 = arriba, →1 = abajo
      let c = map.get(n);
      if (!c) { c = { numero: n, count: 0, mejorPos: pos, mejorRel: rel, de: [] }; map.set(n, c); }
      if (!c.de.includes(fi)) { c.count++; c.de.push(fi); }
      c.mejorPos = Math.min(c.mejorPos, pos);
      c.mejorRel = Math.min(c.mejorRel, rel);
    });
  });
  const ranking = [...map.values()].sort(
    (a, b) => b.count - a.count || a.mejorPos - b.mejorPos || a.numero.localeCompare(b.numero),
  );
  const pendientes = grupos.reduce((n, g) => n + g.items.filter((it) => !it.res).length, 0);
  const conLista = fuentes.some((f) => f.lista.length > 0);
  return { fuentes, ranking, map, top: ranking[0] || null, pendientes, conLista };
}

/** Evalúa todos los resultados contra su pronóstico (para historial y estadísticas). */
export function evaluarTodo(sorteos, resultados, resIdx, jal) {
  const porId = new Map(sorteos.map((s) => [s.id, s]));
  const ev = new Map();
  for (const r of resultados) {
    const s = porId.get(r.sorteo_id);
    if (!s || !s.activo) continue;
    const p = pronostico(fuentesDe(s, r.fecha, sorteos, resIdx), jal);
    if (!p.conLista) continue;
    const c = p.map.get(r.numero);
    ev.set(r.id, { acierto: !!c, count: c ? c.count : 0, cand: c || null, total: p.ranking.length });
  }
  return ev;
}

/**
 * Resumen de aciertos de una jaladera sobre una lista de evaluaciones ({acierto, total}).
 * `esp` = aciertos que daría el azar con listas de ese mismo tamaño (cada número vale 1/100).
 */
export function resumirAciertos(evs) {
  const n = evs.length;
  const a = evs.filter((e) => e.acierto).length;
  const esp = evs.reduce((s, e) => s + e.total / 100, 0);
  return { n, a, esp, pct: n ? a / n : 0, azar: n ? esp / n : 0, prom: n ? (esp * 100) / n : 0, razon: esp ? a / esp : 0 };
}

/**
 * ¿Una jaladera es mejor que otra, o es suerte? Prueba pareada sobre los mismos sorteos:
 * en cada uno se compara (acierto − lo que daría el azar) de las dos, así una lista más larga no gana por ser larga.
 */
export function compararPareado(ids, evA, evB) {
  let suma = 0, var_ = 0, n = 0;
  for (const id of ids) {
    const x = evA.get(id), y = evB.get(id);
    if (!x || !y) continue;
    const d = (x.acierto - x.total / 100) - (y.acierto - y.total / 100);
    suma += d; var_ += d * d; n++;
  }
  const z = var_ > 0 ? suma / Math.sqrt(var_) : 0;
  return { n, z, p: pChi2(z * z, 1) };
}

// ============ Modelo estadístico del grupo ============
// Empírico-bayesiano: con los resultados ya registrados mide cuántas veces salió un número según
//  (a) su situación en las jaladeras: en cuántas listas está y si está arriba, en medio o abajo, y
//  (b) cuántas veces salió en ese país en los últimos 30 días.
// Para cada situación v se compara salidas_v con esperadas_v (lo que daría el azar: cada número 1/100).
// Encogimiento jerárquico (DerSimonian–Laird): se estima cuánta diferencia real hay entre situaciones (τ²)
// descontando el ruido de Poisson; si las diferencias caben en el azar, τ² = 0 y todos los efectos valen ×1.
// Cada efecto = 1 + (1 − B)(razón − 1), con B = ruido / (ruido + τ²): menos datos ⇒ más cerca de ×1.
// La probabilidad de cada número es proporcional al producto de sus efectos (normalizada a 100%).
export const DIAS_RECIENTES = 30;
const TERCIO = ['arriba', 'medio', 'abajo'];

export function celdaJal(c) {
  if (!c) return 'fuera';
  return `${Math.min(c.count, 3)}|${TERCIO[Math.min(2, Math.floor(c.mejorRel * 3))]}`;
}
export function nombreCeldaJal(celda) {
  if (celda === 'fuera') return 'No está en ninguna jaladera';
  const [k, t] = celda.split('|');
  return `En ${k === '3' ? '3 o más' : k} jaladera${k === '1' ? '' : 's'} · ${t === 'arriba' ? 'primer tercio' : t === 'medio' ? 'tercio medio' : 'último tercio'}`;
}
export const celdaRec = (veces) => `r${Math.min(veces, 2)}`;
export const nombreCeldaRec = (c) => ({ r0: 'No salió en los últimos 30 días', r1: 'Salió 1 vez en los últimos 30 días', r2: 'Salió 2 o más veces en 30 días' })[c];

/** Índice país → resultados ordenados por fecha (para contar apariciones recientes). */
export function resultadosPorPais(sorteos, resultados) {
  const porId = new Map(sorteos.map((s) => [s.id, s]));
  const m = new Map();
  for (const r of resultados) {
    const s = porId.get(r.sorteo_id);
    if (!s) continue;
    if (!m.has(s.pais)) m.set(s.pais, []);
    m.get(s.pais).push(r);
  }
  for (const l of m.values()) l.sort((a, b) => a.fecha.localeCompare(b.fecha));
  return m;
}
/** Veces que salió cada número 00–99 en el país en los DIAS_RECIENTES días antes de `fecha`. */
export function conteoReciente(lista, fecha) {
  const c = Array(100).fill(0);
  const desde = addDias(fecha, -DIAS_RECIENTES);
  for (const r of lista || []) {
    if (r.fecha >= fecha) break;
    if (r.fecha >= desde) c[+r.numero]++;
  }
  return c;
}

/** Efectos encogidos hacia ×1 según la evidencia (método de momentos de DerSimonian–Laird). */
export function encoger(tabla) {
  // Solo situaciones con suficientes datos (≥ 2 salidas esperadas) entran a la prueba
  const filas = Object.entries(tabla).filter(([, x]) => x.esperadas >= 2);
  const W = filas.reduce((a, [, x]) => a + x.esperadas, 0);
  let tau2 = 0, p = 1;
  if (filas.length > 1 && W > 0) {
    const media = filas.reduce((a, [, x]) => a + x.salidas, 0) / W; // ≈ 1 (siempre sale un número)
    const Q = filas.reduce((a, [, x]) => a + x.esperadas * (x.salidas / x.esperadas - media) ** 2, 0);
    const c = W - filas.reduce((a, [, x]) => a + x.esperadas ** 2, 0) / W;
    p = pChi2(Q, filas.length - 1);
    // Si la diferencia entre situaciones cabe en el azar (p ≥ 0,05) no se usa: todos ×1
    tau2 = c > 0 && p < 0.05 ? Math.max(0, (Q - (filas.length - 1)) / c) : 0;
  }
  const celdas = Object.fromEntries(Object.entries(tabla).map(([k, x]) => {
    if (!x.esperadas) return [k, { ...x, efecto: 1 }];
    const ruido = 1 / x.esperadas;
    const B = tau2 > 0 ? ruido / (ruido + tau2) : 1;
    const razon = (x.salidas + 2) / (x.esperadas + 2); // 2 pseudo-salidas: celdas chicas no se disparan
    return [k, { ...x, efecto: Math.max(0.05, 1 + (1 - B) * (razon - 1)) }];
  }));
  return { celdas, tau2, p };
}

/** Aprende los efectos con los resultados anteriores a `hasta` (sin mirar el futuro). */
export function entrenarModelo(sorteos, resultados, resIdx, jal, hasta) {
  const porId = new Map(sorteos.map((s) => [s.id, s]));
  const porPais = resultadosPorPais(sorteos, resultados);
  const primera = new Map([...porPais].map(([p, l]) => [p, l[0]?.fecha]));
  const acc = { jal: {}, rec: {} };
  const sumar = (tabla, celda, esperado, salio) => {
    const x = (tabla[celda] ||= { salidas: 0, esperadas: 0 });
    x.esperadas += esperado;
    if (salio) x.salidas++;
  };
  let nJal = 0, nRec = 0;
  for (const r of resultados) {
    if (r.fecha >= hasta) continue;
    const s = porId.get(r.sorteo_id);
    if (!s || !s.activo) continue;
    const p = pronostico(fuentesDe(s, r.fecha, sorteos, resIdx), jal);
    if (p.conLista) {
      nJal++;
      const cuenta = {};
      for (const c of p.map.values()) { const k = celdaJal(c); cuenta[k] = (cuenta[k] || 0) + 1; }
      cuenta.fuera = 100 - p.map.size;
      const ganadora = celdaJal(p.map.get(r.numero));
      for (const [k, n] of Object.entries(cuenta)) sumar(acc.jal, k, n / 100, k === ganadora);
    }
    if (addDias(primera.get(s.pais), DIAS_RECIENTES) <= r.fecha) {
      nRec++;
      const rc = conteoReciente(porPais.get(s.pais), r.fecha);
      const cuenta = {};
      rc.forEach((v) => { const k = celdaRec(v); cuenta[k] = (cuenta[k] || 0) + 1; });
      const ganadora = celdaRec(rc[+r.numero]);
      for (const [k, n] of Object.entries(cuenta)) sumar(acc.rec, k, n / 100, k === ganadora);
    }
  }
  const jalE = encoger(acc.jal), recE = encoger(acc.rec);
  return { jal: jalE.celdas, rec: recE.celdas, pJal: jalE.p, pRec: recE.p, nJal, nRec, porPais };
}

/**
 * Probabilidad estimada de cada número para un pronóstico.
 * Devuelve el ranking de la lista unida ordenado por probabilidad, la probabilidad total de la lista
 * y los factores de cada número (para explicarlo).
 */
export function pronosticoEstadistico(p, modelo, pais, fecha) {
  const rc = conteoReciente(modelo.porPais.get(pais), fecha);
  const ef = (t, k) => t[k]?.efecto ?? 1;
  const peso = Array.from({ length: 100 }, (_, i) => {
    const n = pad2(i);
    return ef(modelo.jal, celdaJal(p.map.get(n))) * ef(modelo.rec, celdaRec(rc[i]));
  });
  const total = peso.reduce((a, b) => a + b, 0);
  const ranking = p.ranking.map((c) => {
    const i = +c.numero;
    return {
      ...c, prob: peso[i] / total, recientes: rc[i],
      fJal: ef(modelo.jal, celdaJal(c)), fRec: ef(modelo.rec, celdaRec(rc[i])),
    };
  }).sort((a, b) => b.prob - a.prob || b.count - a.count || a.mejorRel - b.mejorRel || a.mejorPos - b.mejorPos || a.numero.localeCompare(b.numero));
  const probLista = ranking.reduce((a, c) => a + c.prob, 0);
  return { pais, ranking, top: ranking[0] || null, probLista, azarLista: p.map.size / 100, rc };
}

// ============ Otros sorteos (Papa Caliente de Costa Rica y La Diaria de Honduras y El Salvador) ============
// Papa Caliente sale en la cadena de Hoy y recibe las jaladeras de Nicaragua y Costa Rica, sin aportarles (soloRecibe).
// Los demás van aparte de la cadena principal: cada uno forma su propia cadena con sus sorteos del día
// y se pronostica con la misma jaladera y el mismo modelo estadístico.
export const REGION = {
  PC: { cod: 'PC', nombre: 'Papa Caliente', color: '#fb923c', horas: ['11:30', '16:00'], soloRecibe: true },
  HN: { cod: 'HN', nombre: 'Honduras', color: '#2dd4bf', horas: ['11:00', '15:00', '21:00'] },
  // El sorteo de las 6 PM empezó el 24 de agosto de 2026
  SV: { cod: 'SV', nombre: 'El Salvador', color: '#818cf8', horas: ['11:00', '18:00', '21:00'], desde: { '18:00': '2026-08-24' } },
};

/** Sorteos de un país de la región con la misma forma que los de la tabla `sorteos`. */
export function sorteosRegion(cod) {
  const r = REGION[cod];
  return r.horas.map((hora) => ({ id: `${cod}-${hora}`, nombre: '', pais: r.nombre, hora, color: r.color, activo: true, desde: r.desde?.[hora], soloRecibe: !!r.soloRecibe }));
}
/** Filas de `region_resultados` de un país → resultados con `sorteo_id` como los principales (sin horarios que ya no se usan). */
export function resultadosRegion(filas, cod) {
  return filas.filter((f) => f.pais === cod && REGION[cod].horas.includes(f.hora))
    .map((f) => ({ id: f.id, sorteo_id: `${cod}-${f.hora}`, fecha: f.fecha, numero: f.numero, autor: f.autor, created_at: f.created_at }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.sorteo_id.localeCompare(b.sorteo_id));
}

/** Prueba chi-cuadrado de uniformidad para 10 grupos (terminaciones o decenas). */
export function pruebaDigitos(cuentas) {
  const n = cuentas.reduce((a, b) => a + b, 0);
  const esperado = n / 10;
  const chi2 = esperado ? cuentas.reduce((a, o) => a + (o - esperado) ** 2 / esperado, 0) : 0;
  return { n, esperado, chi2, p: esperado ? pChi2(chi2, 9) : 1 };
}
