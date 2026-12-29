// 3 Monazos: calendario de la JPS, premios del reglamento y algoritmo de sugerencias.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/monazos.js';
import { domingoPascua, juegaJPS } from '../js/calendario.js';

const cr = (iso) => Date.parse(`${iso}:00-06:00`);
/** Historial inventado, siempre el mismo. `trampa(i, azar)` puede forzar el número de un sorteo. */
const inventado = (n, trampa = () => null) => {
  const azar = M.semilla('prueba');
  return Array.from({ length: n }, (_, i) => ({
    fecha: new Date(Date.UTC(2020, 0, 1 + Math.floor(i / 3))).toISOString().slice(0, 10), hora: M.MZ.HORAS[i % 3],
    numero: trampa(i, azar) ?? M.tresCifras(Math.floor(azar() * 1000)),
  }));
};
const jaladeras = [{ nombre: 'A', datos: { '00': ['12', '34'] } }];

test('calendario: Pascua y días sin sorteo de la JPS', () => {
  assert.deepEqual([2024, 2025, 2026, 2027].map(domingoPascua), ['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28']);
  const no = ['2027-01-01 12:55', '2027-03-25 12:55', '2027-03-28 19:30', '2026-12-25 16:30', '2026-12-24 19:30', '2026-12-31 19:30'];
  const si = ['2027-03-24 19:30', '2027-03-29 12:55', '2026-12-24 16:30', '2026-12-31 16:30', '2026-12-26 12:55'];
  for (const x of no) assert.equal(juegaJPS(...x.split(' ')), false, x);
  for (const x of si) assert.equal(juegaJPS(...x.split(' ')), true, x);
});
test('siguiente sorteo y anterior, saltando los días sin sorteo', () => {
  assert.deepEqual(M.proximoSorteo(cr('2026-12-29T12:54'), juegaJPS), { fecha: '2026-12-29', hora: '12:55' });
  assert.deepEqual(M.proximoSorteo(cr('2026-12-29T12:55'), juegaJPS), { fecha: '2026-12-29', hora: '16:30' });
  assert.deepEqual(M.proximoSorteo(cr('2026-12-31T17:00'), juegaJPS), { fecha: '2027-01-02', hora: '12:55' });
  assert.deepEqual(M.sorteoAnterior({ fecha: '2027-01-02', hora: '12:55' }, juegaJPS), { fecha: '2026-12-31', hora: '16:30' });
});
test('premios de cada modalidad según el reglamento', () => {
  const p = (modo, j, salio) => M.premio(modo, j, salio);
  assert.deepEqual([p('final', '913', '913'), p('final', '913', '013'), p('final', '913', '931'), p('final', '144', '244')], [500, 15, 0, 15]);
  assert.deepEqual([p('orden', '913', '913'), p('orden', '913', '319')], [650, 0]);
  assert.deepEqual([p('combo', '913', '913'), p('combo', '913', '319'), p('combo', '913', '318')], [500, 25, 0]);
  assert.deepEqual([p('desorden', '913', '913'), p('desorden', '913', '139')], [100, 100]);
  assert.deepEqual(['final', 'orden', 'combo', 'desorden'].map((m) => M.jugadaValida(m, '144')), [true, true, false, false]);
});
test('la probabilidad y lo que devuelve cada modalidad coinciden con contar los 1000 números', () => {
  for (const modo of Object.keys(M.MODOS)) {
    const pagos = Array.from({ length: 1000 }, (_, i) => M.premio(modo, '913', M.tresCifras(i))), v = M.valor(modo, '913');
    assert.ok(Math.abs(v.alguna - pagos.filter(Boolean).length / 1000) < 1e-12, modo);
    assert.ok(Math.abs(v.retorno - pagos.reduce((a, b) => a + b, 0) / 1000) < 1e-9, modo);
  }
  const c = M.cuentas({ modo: 'final', jugadas: 3, sorteos: 1, monto: 100 });
  assert.equal(c.gasto, 300);
  assert.ok(Math.abs(c.algunPremio - 0.03) < 1e-12 && Math.abs(c.vuelve - 190.5) < 1e-9);
});
test('algoritmo: 3 jugadas válidas por modalidad, sin estorbarse y siempre las mismas', () => {
  const s = inventado(600), prox = { fecha: '2026-12-29', hora: '12:55' }, g = M.sugerir(s, jaladeras, prox);
  for (const [modo, l] of Object.entries(g.jugadas)) {
    assert.equal(l.length, 3);
    assert.ok(l.every((j) => M.jugadaValida(modo, j.n)), modo);
    for (const p of [0, 1, 2]) assert.equal(new Set(l.map((j) => j.n[p])).size, 3, `${modo}: repiten posición ${p + 1}`);
  }
  assert.deepEqual(M.sugerir(s, jaladeras, prox), g);
});
test('algoritmo: las probabilidades suman 1 y solo usa los sorteos anteriores', () => {
  const s = inventado(300), t = 200;
  let conFuturo;
  M.comite(s, { jaladeras, desde: t, alPredecir: (i, P) => { if (i === t) conFuturo = P; } });
  const soloPasado = M.comite(s.slice(0, t), { jaladeras }).predecir(s[t].hora);
  assert.ok(Math.abs(soloPasado.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(soloPasado.every((p, i) => Math.abs(p - conFuturo[i]) < 1e-15));
});
test('algoritmo: no se alarma con azar puro y sí detecta un juego cargado', () => {
  const limpio = M.comite(inventado(2000), { jaladeras });
  assert.ok(limpio.capital < M.UMBRAL && limpio.pesoAzar > 0.5);
  const cargado = M.comite(inventado(2000, (i, azar) => (azar() < 0.15 ? `${Math.floor(azar() * 10)}${Math.floor(azar() * 10)}7` : null)), { jaladeras });
  assert.ok(cargado.capital > M.UMBRAL);
  assert.ok(M.mejores('final', cargado.predecir('12:55'))[0].n.endsWith('7'));
});
test('balance de las jugadas sugeridas', () => {
  const b = M.balance([{ modo: 'final', jugadas: ['913', '568'], salio: '013' }, { modo: 'final', jugadas: ['144'], salio: '000' }]);
  assert.deepEqual([b.compradas, b.premios, b.veces], [3, 1, 15]);
  assert.ok(Math.abs(b.esperados - 0.03) < 1e-12);
});
test('números al azar válidos para la modalidad', () => {
  const azar = M.semilla('x');
  for (let i = 0; i < 300; i++) assert.ok(M.jugadaValida('desorden', M.alAzar('desorden', azar)));
});
