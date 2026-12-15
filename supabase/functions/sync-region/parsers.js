// Lectores de resultados de La Diaria (Honduras y El Salvador).
// Todos devuelven [{ fecha: 'YYYY-MM-DD', hora: 'HH:MM', numero: 'NN' }].
// Solo se usan páginas que responden desde los servidores de Supabase (otras bloquean con 403).

const pad2 = (n) => String(n).padStart(2, '0');
const num = (v) => (typeof v === 'string' && /^\d{2}$/.test(v.trim()) ? v.trim() : null);
const MESES = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };

/** '14-12-2026' o '14/12/2026' → '2026-12-14' */
function fechaDMY(s) {
  const m = String(s || '').match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  return m ? `${m[3]}-${pad2(m[2])}-${pad2(m[1])}` : null;
}
/** '14 de diciembre de 2026' → '2026-12-14' */
function fechaLarga(s) {
  const m = String(s).trim().toLowerCase().match(/^(\d{1,2}) de ([a-z]+) de (\d{4})$/);
  return m && MESES[m[2]] ? `${m[3]}-${pad2(MESES[m[2]])}-${pad2(m[1])}` : null;
}

/** JSON de datalotohn.com: { diaria: [{ fecha: 'd-m-yyyy', n11am, n3pm, n9pm }] } */
export function parseDataLoto(texto, campos) {
  const j = JSON.parse(texto);
  const out = [];
  for (const r of j.diaria || []) {
    const fecha = fechaDMY(r.fecha);
    if (!fecha) continue;
    for (const [campo, hora] of Object.entries(campos)) {
      const n = num(r[campo]);
      if (n) out.push({ fecha, hora, numero: n });
    }
  }
  return out;
}
export const CAMPOS_HN = { n11am: '11:00', n3pm: '15:00', n9pm: '21:00' };

/**
 * API oficial de Loto El Salvador (loto.sv/api/resultados_diaria_sv.php?fecha=YYYY-MM-DD):
 * { "11": { par1: "71" } | null, "18": …, "21": … }. Ojo: el 00 llega como null, así que null = sin dato.
 */
export function parseLotoSV(texto, fecha, horasValidas) {
  const j = JSON.parse(texto);
  const out = [];
  for (const [h, v] of Object.entries(j || {})) {
    const hora = `${pad2(h)}:00`;
    const n = v && v.par1 != null ? num(String(v.par1).trim().padStart(2, '0')) : null;
    if (n && horasValidas.includes(hora)) out.push({ fecha, hora, numero: n });
  }
  return out;
}

/** bolitasabia.com/sorteo/YYYY-MM-DD: "Sorteo 9:00 PM →</a> <span>Diaria 56 +0 · …" */
export function parseBolita(html, fecha, horasValidas) {
  const out = [];
  for (const m of html.matchAll(/Sorteo (\d{1,2}):(\d{2}) ([AP])M[^<]*<\/a>\s*<span>\s*Diaria (\d{2})\b/g)) {
    let h = +m[1] % 12;
    if (m[3] === 'P') h += 12;
    const hora = `${pad2(h)}:${m[2]}`;
    if (horasValidas.includes(hora)) out.push({ fecha, hora, numero: m[4] });
  }
  return out;
}

/**
 * magayo.com/es/resultados-loteria-3d4d/<pais>/diaria-HHMM/: último resultado (dígitos en imágenes)
 * y lista de "Recientes Números Ganadores" (≈30 días).
 */
export function parseMagayo(html, hora) {
  const out = [];
  const ult = html.match(/<h5>([^<]+)<\/h5>\s*<p>((?:\s*<img[^>]*p2=\d[^>]*>){2})/);
  if (ult) {
    const fecha = fechaLarga(ult[1]);
    const dig = [...ult[2].matchAll(/p2=(\d)/g)].map((x) => x[1]).join('');
    if (fecha && dig.length === 2) out.push({ fecha, hora, numero: dig });
  }
  for (const m of html.matchAll(/<div class="col-md-4">([^<]+)<\/div>\s*<div class="col-md">\s*(\d{2})\s*<\/div>/g)) {
    const fecha = fechaLarga(m[1]);
    if (fecha) out.push({ fecha, hora, numero: m[2] });
  }
  return out;
}

export function indexar(lista) {
  const m = new Map();
  for (const r of lista) m.set(`${r.fecha}|${r.hora}`, r.numero);
  return m;
}
