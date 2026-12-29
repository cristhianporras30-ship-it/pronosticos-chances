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

/**
 * API oficial de la JPS (/api/App/nuevostiempos/page): lista de días con mañana, media tarde y tarde.
 * Solo valen los sorteos terminados (estado 3).
 */
export function parseApiJPS(texto) {
  const out = [];
  for (const dia of JSON.parse(texto)) {
    for (const [campo, hora] of [['manana', '12:55'], ['mediaTarde', '16:30'], ['tarde', '19:30']]) {
      const x = dia?.[campo];
      if (x && x.estado === 3 && Number.isInteger(x.numero) && x.numero >= 0 && x.numero <= 99) out.push({ fecha: String(x.fecha).slice(0, 10), hora, numero: p2(x.numero) });
    }
  }
  return unicos(out);
}

/** tiemposhoy.com: tarjetas del día con la hora y el número de Nicaragua y de Costa Rica (el sorteo de 12:55 sale como 1:00 PM). */
export function parseTiemposHoy(html, pais) {
  const f = html.match(/(?:lunes|martes|mi[^\s,]{1,8}rcoles|jueves|viernes|s[^\s,]{1,8}bado|domingo), (\d{1,2}) de ([a-z]+) de (\d{4})/i);
  const mes = f && MESES[f[2].toLowerCase()];
  if (!mes) return [];
  const fecha = `${f[3]}-${p2(mes)}-${p2(f[1])}`;
  const nombre = pais === 'cr' ? 'Nuevos Tiempos Costa Rica' : 'Loto Diaria Nicaragua';
  const out = [];
  for (const m of html.matchAll(/(\d{1,2}):(\d{2}) (AM|PM)<\/p><p[^>]*>([^<]*)<\/p><\/div>[\s\S]{0,120}?<p class="result-number[^"]*">\s*(\d{1,2})\s*<\/p>/g)) {
    if (m[4].trim() !== nombre) continue;
    const hora = hora24(m[1], m[2], m[3]);
    out.push({ fecha, hora: hora === '13:00' ? '12:55' : hora, numero: p2(m[5]) });
  }
  return unicos(out);
}

/** lotteryfool.com: tabla "Past Results" con una fila por día y una columna por horario. */
export function parseLotteryFool(html) {
  const ini = html.indexOf('id="pastresWrapper"'), fin = html.indexOf('</table>', ini);
  if (ini < 0 || fin < 0) return [];
  const filas = html.slice(ini, fin).split(/<tr[^>]*>/).slice(1);
  const horas = [...(filas.shift() || '').matchAll(/<th>([^<]*)<\/th>/g)].slice(1).map((m) => {
    const h = m[1].match(/^(\d{1,2})(?::(\d{2}))?(AM|PM)$/);
    return h && hora24(h[1], h[2] || 0, h[3]);
  });
  const out = [];
  for (const fila of filas) {
    const f = fila.match(/<b>(\d{2})\/(\d{2})\/(\d{4})<\/b>/);
    if (!f) continue;
    fila.split(/<td[^>]*title="Winning numbers"[^>]*>/).slice(1).forEach((celda, i) => {
      const numero = [...celda.matchAll(/<div class="lotto_no">(\d{1,2})</g)].map((m) => m[1]).join('');
      if (horas[i] && numero) out.push({ fecha: `${f[3]}-${f[2]}-${f[1]}`, hora: horas[i], numero: p2(numero) });
    });
  }
  return unicos(out);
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

export const indexar = (lista) => new Map(lista.map((x) => [`${x.fecha}|${x.hora}`, x.numero]));
