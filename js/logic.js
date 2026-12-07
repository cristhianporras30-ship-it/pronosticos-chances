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
export function minutosPara(fecha, hora) {
  const [H, M] = normHora(hora).split(':').map(Number);
  const d = parseISO(fecha);
  d.setHours(H, M, 0, 0);
  return Math.round((d - new Date()) / 60000);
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

/** Sorteos activos del mismo país ordenados por hora (la "cadena"). */
export function cadenaDe(sorteos, s) {
  return sorteos
    .filter((x) => x.activo && x.pais === s.pais)
    .sort((a, b) => normHora(a.hora).localeCompare(normHora(b.hora)));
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

/**
 * Sorteos que alimentan el pronóstico de `s` en `fecha`:
 *  - si no es el primero del día → los anteriores del mismo día y país
 *  - si es el primero → todos los del día anterior del mismo país
 */
export function fuentesDe(s, fecha, sorteos, resIdx) {
  const cad = cadenaDe(sorteos, s);
  const i = cad.findIndex((x) => x.id === s.id);
  if (i < 0) return [];
  const item = (f) => (x) => ({ sorteo: x, fecha: f, res: resIdx.get(claveRes(f, x.id)) || null });
  if (i > 0) return [{ fecha, rel: 'mismo', items: cad.slice(0, i).map(item(fecha)) }];
  const f = addDias(fecha, -1);
  return [{ fecha: f, rel: 'anterior', items: cad.map(item(f)) }];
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
      let c = map.get(n);
      if (!c) { c = { numero: n, count: 0, mejorPos: pos, de: [] }; map.set(n, c); }
      if (!c.de.includes(fi)) { c.count++; c.de.push(fi); }
      c.mejorPos = Math.min(c.mejorPos, pos);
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
