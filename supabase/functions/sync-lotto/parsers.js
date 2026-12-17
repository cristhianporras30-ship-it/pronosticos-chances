// Lectores de resultados del Lotto (JPS). Devuelven [{ sorteo, fecha|null, numeros:[5], revancha:[5], premios|null }]
// con los números en el orden en que salieron.

const valido = (a) => Array.isArray(a) && a.length === 5 && a.every((v) => Number.isInteger(v) && v >= 0 && v <= 40) && new Set(a).size === 5;

/** API oficial de la JPS: /api/App/lotto/last o /api/App/lotto/{n} (un objeto) o /page (lista). */
export function parseJPS(texto) {
  const j = JSON.parse(texto);
  const lista = Array.isArray(j) ? j : [j];
  return lista
    .filter((x) => x && x.estado === 3 && valido(x.numeros))
    .map((x) => ({
      sorteo: Number(x.numeroSorteo),
      fecha: String(x.fecha || '').slice(0, 10) || null,
      numeros: x.numeros.map(Number),
      revancha: valido(x.numerosRevancha) ? x.numerosRevancha.map(Number) : null,
      premios: x.premiosLotto ?? null,
    }));
}

const decodificar = (s) => s
  .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d))
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const texto = (html) => decodificar(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
const nums = (s, sep) => s.trim().split(sep).map(Number);

/** loteriaypiramides.com/costa-rica/lotto: último sorteo + tabla de resultados recientes. */
export function parseLyP(html) {
  const t = texto(html);
  const out = new Map();
  const ult = t.match(/sorteo (\d{4}) N\S{0,8}meros ganadores de Lotto ((?:\d{2} ){4}\d{2}) N\S{0,8}meros de Revancha ((?:\d{2} ){4}\d{2})/i);
  if (ult) out.set(+ult[1], { sorteo: +ult[1], fecha: null, numeros: nums(ult[2], ' '), revancha: nums(ult[3], ' '), premios: null });
  for (const m of t.matchAll(/\b\d{1,2}\/[^\s]{2,8} (\d{4}) (\d{2}(?:;\d{2}){4}) (\d{2}(?:;\d{2}){4})/g)) {
    if (!out.has(+m[1])) out.set(+m[1], { sorteo: +m[1], fecha: null, numeros: nums(m[2], ';'), revancha: nums(m[3], ';'), premios: null });
  }
  return [...out.values()].filter((r) => valido(r.numeros));
}
