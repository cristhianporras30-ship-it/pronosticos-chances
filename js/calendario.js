// Días en que la JPS de Costa Rica no hace los sorteos diarios (Nuevos Tiempos y 3 Monazos).
// Comprobado con los sorteos oficiales de 2024, 2025 y 2026: no se juega el 1 de enero, de Jueves a Domingo Santo
// ni el 25 de diciembre, y el 24 y el 31 de diciembre no hay sorteo de la noche.
// Copia idéntica en supabase/functions/sync-resultados y sync-monazos (una prueba lo comprueba).

/** Domingo de Pascua (cálculo gregoriano) → 'YYYY-MM-DD' */
export function domingoPascua(anio) {
  const a = anio % 19, b = Math.floor(anio / 100), c = anio % 100, d = b >> 2, e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 19 * l) / 433);
  const mes = Math.floor((h + l - 7 * m + 90) / 25), dia = (h + l - 7 * m + 33 * mes + 19) % 32;
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
/** Suspensiones de un solo día fuera de la regla: elecciones nacionales. */
const SUELTOS = ['2026-02-01'];

/** ¿Hay sorteo diario de la JPS ese día a esa hora ('HH:MM')? */
export function juegaJPS(fecha, hora) {
  const md = fecha.slice(5);
  if (md === '01-01' || md === '12-25' || SUELTOS.includes(fecha)) return false;
  if ((md === '12-24' || md === '12-31') && String(hora).slice(0, 5) >= '19:00') return false;
  const falta = (Date.parse(`${domingoPascua(+fecha.slice(0, 4))}T00:00:00Z`) - Date.parse(`${fecha}T00:00:00Z`)) / 86400000;
  return !(falta >= 0 && falta <= 3);
}
