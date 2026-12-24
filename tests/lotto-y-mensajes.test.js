// Lotto, importación de jaladeras y mensajes de WhatsApp.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as Lt from '../js/lotto.js';
import * as W from '../js/compartir.js';
import { interpretarFilas, unirJaladeras } from '../js/excel.js';

const sorteos = (() => { // historial inventado, siempre el mismo
  const r = Lt.mulberry32(7), saca = () => { const s = new Set(); while (s.size < 5) s.add(Math.floor(r() * 41)); return [...s]; };
  return Array.from({ length: 150 }, (_, i) => ({ sorteo: 2500 + i, fecha: '2026-01-03', numeros: saca(), revancha: saca() }));
})();

test('Lotto: 3 jugadas válidas, sin repetir números entre ellas y siempre las mismas', () => {
  const a = Lt.generarSugerencias(sorteos, { numero: 2650 }), nums = a.secuencias.flatMap((s) => s.nums);
  assert.equal(a.secuencias.length, 3);
  assert.ok(a.secuencias.every((s) => s.nums.length === 5));
  assert.equal(new Set(nums).size, 15);
  assert.ok(nums.every((n) => Number.isInteger(n) && n >= 0 && n <= 40));
  assert.deepEqual(Lt.generarSugerencias(sorteos, { numero: 2650 }), a);
});
test('Lotto: probabilidades y punto en que se empareja', () => {
  assert.equal(Lt.TOTAL_COMB, 749398);
  assert.ok(Math.abs([0, 1, 2, 3, 4, 5].reduce((s, k) => s + Lt.probAciertos(k), 0) - 1) < 1e-12);
  for (const j of ['lotto', 'revancha']) assert.ok(Math.abs(Lt.valorJugada(j, Lt.valorJugada(j, 0).empareja).por100 - 100) < 1e-9);
});
test('Lotto: el siguiente sorteo es lunes, miércoles o sábado', () => {
  assert.deepEqual(Lt.proximoSorteo({ sorteo: 1, fecha: '2026-12-23' }), { sorteo: 2, fecha: '2026-12-26' });
  assert.deepEqual(Lt.proximoSorteo({ sorteo: 2, fecha: '2026-12-26' }), { sorteo: 3, fecha: '2026-12-28' });
});

test('Excel: lee una fila por número y junta varias hojas', () => {
  const r = interpretarFilas([['0', '12', '34'], ['7', '5', '99']]);
  assert.deepEqual(r.datos, { '00': ['12', '34'], '07': ['05', '99'] });
  assert.deepEqual(unirJaladeras([{ '00': ['12', '34'] }, { '00': ['34', '56'] }]), { '00': ['34', '12', '56'] });
});

const s = (pais, hora) => ({ pais, hora });
const lista = (nombre, ...nums) => ({ nombre, p: { map: new Map(nums.map((n) => [n, {}])) }, pe: { top: nums[0], ranking: nums.map((numero) => ({ numero })) } });
const grupo = [{ items: [{ sorteo: s('Nicaragua', '11:00'), res: { numero: '56' } }, { sorteo: s('Costa Rica', '12:55'), res: null }] }];
test('WhatsApp: pronóstico con una jaladera, y con las dos', () => {
  const base = { sorteo: s('Nicaragua', '15:00'), fecha: '2026-12-23', res: null, grupos: grupo };
  const a = W.textoPronostico({ ...base, listas: [lista('Quirós', '05', '54')] });
  assert.match(a, /\*Jaladera Quirós\*\n⭐ Más probable: \*05\*\nLe siguen: 54/);
  assert.match(a, /Falta 1 resultado anterior: puede cambiar\./);
  assert.doesNotMatch(a, /undefined|NaN|null/);
  const b = W.textoPronostico({ ...base, res: { numero: '54' }, listas: [lista('Quirós', '05', '54'), lista('Viejito', '54', '10')] });
  assert.match(b, /Salió el \*54\*/);
  assert.match(b, /Coinciden en las dos: 54/);
  assert.equal(W.textoPronostico({ ...base, listas: [{ nombre: 'X', p: {}, pe: null }] }), '');
});
test('WhatsApp: resultados con aciertos y sin mensaje cuando no ha salido nada', () => {
  const f = [{ sorteo: s('Nicaragua', '11:00'), res: { numero: '56' }, aciertos: ['Quirós'] }, { sorteo: s('Costa Rica', '19:30'), res: null, futuro: true }];
  const t = W.textoResultados({ titulo: 'Resultados del día', fecha: '2026-12-23', filas: f, jaladeras: ['Quirós'] });
  assert.match(t, /11:00 AM Nicaragua: \*56\* ✅\n7:30 PM Costa Rica: por jugar/);
  assert.equal(W.textoResultados({ titulo: 'x', fecha: '2026-12-23', filas: f.slice(1), jaladeras: ['Quirós'] }), '');
});
test('WhatsApp: el enlace conserva tildes, emojis y saltos de línea', () => {
  for (const movil of [true, false]) assert.equal(new URL(W.urlWhatsApp('🎱 mañana ✅\n*05* & 54', movil)).searchParams.get('text'), '🎱 mañana ✅\n*05* & 54');
});
