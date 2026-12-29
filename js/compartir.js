// Mensajes para compartir por WhatsApp. Solo arma texto con los datos que recibe: la app calcula el pronóstico
// y los aciertos, así el mensaje dice lo mismo que la pantalla.
import { fmtFecha, fmtHora } from './logic.js?v=20261228a';

/** Quita los signos que WhatsApp usa para dar formato, por si un alias los trae. */
const limpio = (s) => String(s).replace(/[*_~`]/g, '').trim();
const conEnlace = (lineas, enlace) => [...lineas, ...(enlace ? ['', enlace] : [])].join('\n');

/**
 * Abre WhatsApp con el texto escrito; la persona elige el chat y lo envía. En celular abre la aplicación;
 * en computadora va directo a WhatsApp Web, porque la página intermedia de WhatsApp muestra mal los emojis.
 */
export const urlWhatsApp = (texto, movil) => `https://${movil ? 'api' : 'web'}.whatsapp.com/send${movil ? '' : '/'}?text=${encodeURIComponent(texto)}`;

/**
 * Pronóstico de un sorteo.
 * listas: [{ nombre, p, pe }] (p = pronostico, pe = pronosticoEstadistico o null); res: resultado si ya jugó.
 * Devuelve '' si ninguna jaladera tiene números todavía.
 */
export function textoPronostico({ sorteo, fecha, res, grupos, listas, completa, enlace }) {
  const con = listas.filter((x) => x.pe?.top);
  if (!con.length) return '';
  const items = grupos.flatMap((g) => g.items);
  const t = [`🎱 *${sorteo.pais} ${fmtHora(sorteo.hora)}*`, fmtFecha(fecha, true)];
  if (res) t.push('', `Salió el *${res.numero}*`);
  for (const { nombre, p, pe } of con) {
    const nums = pe.ranking.map((c) => c.numero);
    t.push('', `*Jaladera ${limpio(nombre).replace(/^jaladera\s+/i, '')}*`, `⭐ Más probable: *${nums[0]}*`);
    if (nums.length > 1) t.push(`Le siguen: ${nums.slice(1, 6).join(' · ')}`);
    if (completa) t.push(`Lista completa (${nums.length}): ${nums.join(' ')}`);
    if (res) t.push(p.map.has(res.numero) ? `✅ El ${res.numero} estaba en la lista` : `El ${res.numero} no estaba en la lista`);
  }
  if (con.length > 1) {
    const comunes = con[0].pe.ranking.map((c) => c.numero).filter((n) => con.every((x) => x.p.map.has(n)));
    if (comunes.length) t.push('', `Coinciden en ${con.length === 2 ? 'las dos' : 'todas'}: ${comunes.join(' · ')}`);
  }
  const salieron = items.filter((it) => it.res), faltan = items.length - salieron.length;
  t.push('', `Sale de: ${salieron.map((it) => `${it.res.numero} (${it.sorteo.pais} ${fmtHora(it.sorteo.hora)})`).join(', ')}`);
  if (faltan && !res) t.push(`Falta${faltan > 1 ? 'n' : ''} ${faltan} resultado${faltan > 1 ? 's' : ''} anterior${faltan > 1 ? 'es' : ''}: puede cambiar.`);
  if (!res) t.push('', '_Es una guía para divertirse: el sorteo es al azar._ 🍀');
  return conEnlace(t, enlace);
}

/**
 * Resultados del día.
 * filas / informativos: [{ sorteo, res, futuro, aciertos: [nombres de jaladera que tenían el número] }]
 * Devuelve '' si todavía no salió ninguno.
 */
export function textoResultados({ titulo, fecha, filas, informativos = [], jaladeras, enlace }) {
  if (![...filas, ...informativos].some((x) => x.res)) return '';
  const varias = jaladeras.length > 1;
  const unPais = new Set([...filas, ...informativos].map((x) => x.sorteo.pais)).size === 1; // ya está en el título
  const linea = ({ sorteo, res, futuro, aciertos = [] }) => `${fmtHora(sorteo.hora)}${unPais ? '' : ` ${sorteo.pais}`}: ${res
    ? `*${res.numero}*${aciertos.length ? ` ✅${varias ? ` ${aciertos.map(limpio).join(' y ')}` : ''}` : ''}`
    : futuro ? 'por jugar' : 'sin resultado'}`;
  const t = [`🎱 *${titulo}*`, fmtFecha(fecha, true), '', ...filas.map(linea)];
  if (filas.some((x) => x.aciertos?.length)) t.push('', varias ? '✅ = estaba en esa jaladera' : `✅ = estaba en la jaladera ${limpio(jaladeras[0]).replace(/^jaladera\s+/i, '')}`);
  if (informativos.length) t.push('', '*Honduras y El Salvador*', ...informativos.map(linea));
  return conEnlace(t, enlace);
}

/** Jugadas de 3 Monazos para un sorteo: `jugadas` = ['913', …]. */
export function textoMonazos({ fecha, hora, modo, jugadas }) {
  const varias = jugadas.length > 1;
  return [`🐒 *3 Monazos ${fmtHora(hora)}*`, fmtFecha(fecha, true), '', ...jugadas.map((n, i) => `${varias ? `${i + 1}) ` : ''}*${[...n].join(' - ')}*`),
    '', `Modalidad: ${modo}`, '', '_Es una guía para divertirse: el sorteo es al azar._ 🍀'].join('\n');
}
