// Lectores de 3 Monazos. Devuelven [{ sorteo|null, fecha: 'YYYY-MM-DD', hora: 'HH:MM', numero: 'NNN' }].

/** API oficial de la JPS: /api/App/tresmonazos/{n} (un día) o /page (lista de días). Solo sorteos terminados (estado 3). */
export function parseApiMonazos(texto) {
  const j = JSON.parse(texto), out = [];
  for (const dia of Array.isArray(j) ? j : [j]) {
    // La media tarde se jugó unas semanas de 2021 a las 5:00 y 5:30 PM: se guarda con su horario de siempre
    for (const [campo, hora] of [['manana', '12:55'], ['mediaTarde', '16:30'], ['tarde', '19:30']]) {
      const x = dia?.[campo], numero = (x?.numeros || []).join('');
      if (x?.estado === 3 && /^\d{3}$/.test(numero)) out.push({ sorteo: Number(x.numeroSorteo) || null, fecha: String(x.fecha).slice(0, 10), hora, numero });
    }
  }
  return out;
}

const HORAS = { '12:55PM': '12:55', '4:30PM': '16:30', '7:30PM': '19:30' };
/** lotteryfool.com/result/jps-tres-monazos: tabla "Past Results" con una fila por día y una columna por horario. */
export function parseLotteryFool(html) {
  const ini = html.indexOf('id="pastresWrapper"'), fin = html.indexOf('</table>', ini);
  if (ini < 0 || fin < 0) return [];
  const filas = html.slice(ini, fin).split(/<tr[^>]*>/).slice(1), out = [];
  const horas = [...(filas.shift() || '').matchAll(/<th>([^<]*)<\/th>/g)].slice(1).map((m) => HORAS[m[1].trim()]);
  for (const fila of filas) {
    const f = fila.match(/<b>(\d{2})\/(\d{2})\/(\d{4})<\/b>/);
    if (!f) continue;
    fila.split(/<td[^>]*title="Winning numbers"[^>]*>/).slice(1).forEach((celda, i) => {
      const numero = [...celda.matchAll(/<div class="lotto_no">(\d)</g)].map((m) => m[1]).join('');
      if (horas[i] && /^\d{3}$/.test(numero)) out.push({ sorteo: null, fecha: `${f[3]}-${f[2]}-${f[1]}`, hora: horas[i], numero });
    });
  }
  return out;
}
