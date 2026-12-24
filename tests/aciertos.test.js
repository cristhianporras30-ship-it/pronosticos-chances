// Lo más importante: que un cambio en la app no altere los aciertos ni los pronósticos que ya existían,
// y que los sorteos que "no influyen" de verdad no influyan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluar, grupos, huella, jaladeras, resultados, resumen } from './historial.js';

const esperado = JSON.parse(readFileSync(new URL('./datos/esperado.json', import.meta.url), 'utf8'));
const actual = resumen();
const AYUDA = 'Si cambiaste la regla a propósito, revisa el cambio con: npm run test:actualizar';

for (const [k, v] of Object.entries(esperado.aciertos)) {
  test(`aciertos sin cambios · ${k}: ${v.aciertos} de ${v.sorteos}`, () => assert.deepEqual(actual.aciertos[k], v, AYUDA));
}
test('los pronósticos del 23 y 24 de diciembre no cambian', () => assert.deepEqual(actual.pronosticos, esperado.pronosticos, AYUDA));

const otro = (n) => String((+n + 37) % 100).padStart(2, '0');
/** Cambia todos los resultados de las columnas que empiezan con `pref` y dice qué grupos se movieron. */
function queCambia(pref) {
  const a = grupos(), b = grupos(resultados((c, f, n) => (c.startsWith(pref) ? otro(n) : n)));
  return Object.keys(a).filter((g) => jaladeras.some((j) => huella(evaluar(a[g], j)) !== huella(evaluar(b[g], j))));
}
test('Papa Caliente no afecta a Nicaragua, Costa Rica, Honduras ni El Salvador', () => assert.deepEqual(queCambia('PC '), ['PC']));
test('Honduras solo se afecta a sí misma', () => assert.deepEqual(queCambia('HN '), ['HN']));
test('El Salvador solo se afecta a sí mismo', () => assert.deepEqual(queCambia('SV '), ['SV']));
test('Nicaragua y Costa Rica afectan a la cadena principal y a Papa Caliente', () => {
  assert.deepEqual(queCambia('Nicaragua'), ['principal', 'PC']);
  assert.deepEqual(queCambia('Costa Rica'), ['principal', 'PC']);
});
