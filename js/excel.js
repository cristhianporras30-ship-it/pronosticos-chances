// Lectura de la lista de "jaladeras" desde Excel (.xlsx / .xls / .csv)
// Formatos aceptados (se detecta automáticamente):
//  A) Por filas:    | 43 | 12 | 34 | 56 | ...      (número en la 1ª columna, su lista a la derecha)
//                   | 43 | 12-34-56 |              (o la lista en una sola celda, separada por - , ; espacios)
//                   | 43 | 12 |  + | 43 | 34 | ... (formato largo: una fila por par número→jalado)
//  B) Por columnas: encabezados 00..99 en una fila y la lista de cada número hacia abajo.
import { pad2 } from './logic.js?v=20261223f';

const FUENTES_XLSX = [
  'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm',
];

async function cargarXLSX() {
  let ultimo;
  for (const url of FUENTES_XLSX) {
    try { return await import(url); } catch (e) { ultimo = e; }
  }
  throw new Error('No se pudo cargar el lector de Excel (' + (ultimo?.message || 'red') + ')');
}

/** Números contenidos en una celda (solo si la celda es "numérica"). */
function numsCelda(v) {
  if (v === null || v === undefined || v === '') return [];
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 && v <= 99 ? [pad2(v)] : [];
  const s = String(v).trim();
  if (!s || !/^[\d\s,;\-–/|.·]+$/.test(s)) return [];
  return s.split(/[^\d]+/).filter((p) => p && p.length <= 2).map((p) => pad2(parseInt(p, 10)));
}
const unico = (arr) => [...new Set(arr)];

function porFilas(rows) {
  const out = {};
  for (const row of rows) {
    if (!row) continue;
    const celdas = row.filter((c) => c !== null && c !== undefined && c !== '');
    if (celdas.length < 2) continue;
    const k = numsCelda(celdas[0]);
    if (k.length !== 1) continue;
    const lista = celdas.slice(1).flatMap(numsCelda);
    if (!lista.length) continue;
    out[k[0]] = unico([...(out[k[0]] || []), ...lista]);
  }
  return out;
}

function porColumnas(rows) {
  let h = -1, mejor = 0;
  rows.forEach((row, i) => {
    const n = (row || []).filter((c) => numsCelda(c).length === 1).length;
    if (n > mejor) { mejor = n; h = i; }
  });
  if (h < 0) return {};
  const out = {};
  const head = rows[h];
  head.forEach((c, j) => {
    const k = numsCelda(c);
    if (k.length !== 1) return;
    const lista = [];
    for (let i = h + 1; i < rows.length; i++) lista.push(...numsCelda(rows[i]?.[j]));
    if (lista.length) out[k[0]] = unico([...(out[k[0]] || []), ...lista]);
  });
  return out;
}

export function interpretarFilas(rows) {
  const anchoMax = Math.max(0, ...rows.map((r) => (r || []).filter((c) => numsCelda(c).length).length));
  const filasNum = rows.filter((r) => (r || []).some((c) => numsCelda(c).length)).length;
  const modo = anchoMax >= 50 && filasNum < 50 ? 'columnas' : 'filas';
  const datos = modo === 'columnas' ? porColumnas(rows) : porFilas(rows);
  return { modo, datos, total: Object.keys(datos).length };
}

/**
 * Junta varias listas del mismo número (p. ej. una hoja por sorteo) en una sola.
 * Orden: primero los que aparecen en más hojas; luego por su mejor posición relativa en su lista.
 */
export function unirJaladeras(conjuntos) {
  const out = {};
  const claves = new Set(conjuntos.flatMap((d) => Object.keys(d)));
  for (const k of claves) {
    const info = new Map();
    for (const d of conjuntos) {
      const lista = d[k] || [];
      lista.forEach((n, pos) => {
        const rel = lista.length > 1 ? pos / lista.length : 0;
        const x = info.get(n) || { veces: 0, rel: 1, pos: 1e9 };
        x.veces++; x.rel = Math.min(x.rel, rel); x.pos = Math.min(x.pos, pos);
        info.set(n, x);
      });
    }
    out[k] = [...info.entries()]
      .sort((a, b) => b[1].veces - a[1].veces || a[1].rel - b[1].rel || a[1].pos - b[1].pos || a[0].localeCompare(b[0]))
      .map(([n]) => n);
  }
  return out;
}

export async function leerArchivoJaladeras(file) {
  const XLSX = await cargarXLSX();
  const wb = XLSX.read(await file.arrayBuffer(), { raw: true }) /* raw: que un CSV no lea "01 07" como fecha */;
  const hojas = [];
  for (const hoja of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[hoja], { header: 1, raw: true, defval: null, blankrows: false });
    const r = interpretarFilas(rows);
    if (r.total) hojas.push({ ...r, hoja });
  }
  if (!hojas.length) throw new Error('No encontré números con su lista en el archivo.');
  // Todas las hojas que parecen una lista completa de jaladeras (50+ números) se juntan en una sola
  hojas.sort((a, b) => b.total - a.total);
  const completas = hojas.filter((h) => h.total >= 50);
  const usar = completas.length > 1 ? completas : [hojas[0]];
  const datos = usar.length > 1 ? unirJaladeras(usar.map((h) => h.datos)) : usar[0].datos;
  const mejor = {
    modo: usar[0].modo, datos, total: Object.keys(datos).length,
    hoja: usar.map((h) => h.hoja).join(', '), unidas: usar.length,
  };
  const claves = Object.keys(mejor.datos).sort();
  const largos = claves.map((k) => mejor.datos[k].length);
  const faltan = [];
  for (let i = 0; i < 100; i++) if (!mejor.datos[pad2(i)]) faltan.push(pad2(i));
  return {
    ...mejor,
    claves,
    faltan,
    promedio: largos.reduce((a, b) => a + b, 0) / largos.length,
    min: Math.min(...largos),
    max: Math.max(...largos),
    hojas: wb.SheetNames.length,
  };
}
