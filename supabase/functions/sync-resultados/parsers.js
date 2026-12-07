// Lectores de resultados (sin dependencias: corren en Deno y en Node para pruebas).
// Cada lector devuelve [{ fecha: 'YYYY-MM-DD', hora: 'HH:MM', numero: 'NN' }]

const MESES = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
  septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};
const p2 = (n) => String(n).padStart(2, '0');
function hora24(h, m, ap) {
  h = +h;
  if (ap === 'PM' && h !== 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  return `${p2(h)}:${p2(m)}`;
}
const unicos = (arr) => [...new Map(arr.map((x) => [`${x.fecha}|${x.hora}`, x])).values()];

/** JPS Costa Rica · Nuevos Tiempos: datos JSON incrustados en la página (Next.js). */
export function parseJPS(html) {
  const txt = html.replace(/\\"/g, '"');
  const re = /\{"hora":\d+,"numero":(\d{1,2}),[^{}]*?"fecha":"(\d{4}-\d\d-\d\d)T(\d\d:\d\d):\d\d"[^{}]*?"tipoSorteoCode":"nuevostiempos"[^{}]*\}/g;
  return unicos([...txt.matchAll(re)].map((m) => ({ fecha: m[2], hora: m[3], numero: p2(m[1]) })));
}

/** loteriaypiramides.com · Loto Diaria Nicaragua: tabla HTML. */
export function parseLyP(html) {
  const re = /<td>\s*(\d{2})\/(\d{2})\/(\d{4})\s*<\/td>\s*<td>\s*(\d{1,2}):(\d{2})\s*(AM|PM)\s*<\/td>\s*<td>\s*<span[^>]*>\s*(\d)\s*<\/span>(?:\s|&nbsp;)*<span[^>]*>\s*(\d)\s*<\/span>/g;
  return unicos([...html.matchAll(re)].map((m) => ({
    fecha: `${m[3]}-${m[2]}-${m[1]}`, hora: hora24(m[4], m[5], m[6]), numero: m[7] + m[8],
  })));
}

/**
 * loteriaypiramides.com · Nuevos Tiempos Costa Rica (copia de la JPS).
 * Trae el bloque "Estado de los sorteos de hoy" y la tabla del último día completo.
 */
const TURNOS_CR = { mediodia: '12:55', tarde: '16:30', noche: '19:30' };
export function parseLyPCR(html) {
  const out = [];
  // Hoy
  const hoy = html.match(/Estado de los sorteos de hoy[\s\S]*?ltima actualizaci[^<]*<\/strong>\s*(\d{2})\/(\d{2})\/(\d{4})/);
  if (hoy) {
    const fecha = `${hoy[3]}-${hoy[2]}-${hoy[1]}`;
    const desde = hoy.index + hoy[0].length;
    const bloque = html.slice(desde, desde + 8000);
    const re = /Horario:\s*(\d{1,2}):(\d{2})\s*([ap])\.\s*m\.\s*<\/p>\s*<\/div>\s*<span class="badge bg-success">resultado publicado<\/span>[\s\S]{0,700}?<span class="badge rounded-pill[^"]*">\s*(\d{1,2})\s*<\/span>/g;
    for (const m of bloque.matchAll(re)) {
      out.push({ fecha, hora: hora24(m[1], m[2], m[3].toUpperCase() + 'M'), numero: p2(m[4]) });
    }
  }
  // Tabla del último día
  const ini = html.search(/<h2 class="text-white[^"]*">\s*Nuevos Tiempos\s*<\/h2>/);
  if (ini >= 0) {
    const tabla = html.slice(ini, ini + 20000);
    const f = tabla.match(/<th class="text-center fs-5">\s*[^<,]*,\s*(\d{1,2}) de ([a-z]+) de (\d{4})\s*<\/th>/i);
    const mes = f && MESES[f[2].toLowerCase()];
    if (mes) {
      const fecha = `${f[3]}-${p2(mes)}-${p2(f[1])}`;
      const re = /Sorteo:\s*\d+\s*-\s*(Mediod(?:&#237;|í|i)a|Tarde|Noche)\s*<\/b>[\s\S]{0,600}?<span class="badge rounded-pill[^"]*">\s*(\d{1,2})\s*<\/span>/g;
      for (const m of tabla.matchAll(re)) {
        const turno = m[1].toLowerCase().startsWith('medio') ? 'mediodia' : m[1].toLowerCase();
        out.push({ fecha, hora: TURNOS_CR[turno], numero: p2(m[2]) });
      }
    }
  }
  return unicos(out);
}

/** yelu.com.ni · Loto Diaria Nicaragua: tabla de últimos sorteos. */
export function parseYelu(html) {
  const re = /<td title="Fecha del Sorteo">\s*(\d{1,2}) de ([A-Za-z]+) (\d{4})[^<]*<\/td>\s*<td[^>]*>\s*<a[^>]*>Loto Diaria<\/a>\s*<sup>\s*(\d{1,2})\s*(AM|PM)\s*<\/sup>\s*<\/td>\s*<td[^>]*>\s*<div class="t_line\d+">\s*<div class="lotto_no_r bbb1">(\d)<\/div>\s*<div class="lotto_no_r bbb2">(\d)<\/div>/g;
  const out = [];
  for (const m of html.matchAll(re)) {
    const mes = MESES[m[2].toLowerCase()];
    if (!mes) continue;
    out.push({ fecha: `${m[3]}-${p2(mes)}-${p2(m[1])}`, hora: hora24(m[4], 0, m[5]), numero: m[6] + m[7] });
  }
  return unicos(out);
}

export const indexar = (lista) => new Map(lista.map((x) => [`${x.fecha}|${x.hora}`, x.numero]));
