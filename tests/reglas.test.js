// Reglas de la cadena, del pronóstico y de los resultados pendientes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { grupos, principales } from './historial.js';

const G = grupos();
const fuentes = (g, id, fecha) => L.fuentesDe(G[g].cadena.find((s) => s.id === id), fecha, G[g].cadena, G[g].idx)
  .map((x) => `${x.rel} ${x.fecha}: ${x.items.map((i) => `${i.sorteo.pais} ${i.sorteo.hora}`).join(', ')}`);

test('el primer sorteo del día usa todos los del día anterior', () => assert.deepEqual(fuentes('principal', 'Nicaragua 11:00', '2026-12-23'), [
  'anterior 2026-12-22: Nicaragua 11:00, Costa Rica 12:55, Nicaragua 15:00, Costa Rica 16:30, Costa Rica 19:30, Nicaragua 21:00']));
test('los demás usan los anteriores del mismo día, mezclando países', () => assert.deepEqual(fuentes('principal', 'Costa Rica 16:30', '2026-12-23'), [
  'mismo 2026-12-23: Nicaragua 11:00, Costa Rica 12:55, Nicaragua 15:00']));
test('Papa Caliente recibe a Nicaragua, Costa Rica y a la misma Papa', () => assert.deepEqual(fuentes('PC', 'PC-16:00', '2026-12-23'), [
  'mismo 2026-12-23: Nicaragua 11:00, Papa Caliente 11:30, Costa Rica 12:55, Nicaragua 15:00']));
test('con Papa en la cadena, Costa Rica no la usa como fuente', () => assert.deepEqual(fuentes('PC', 'Costa Rica 12:55', '2026-12-23'), [
  'mismo 2026-12-23: Nicaragua 11:00']));
test('Papa Caliente juega a las 11:30 AM y 4 PM, y no aparece ningún resultado viejo de las 10 PM', () => {
  assert.deepEqual(L.sorteosRegion('PC').map((s) => s.hora), ['11:30', '16:00']);
  const f = (hora) => ({ id: hora, pais: 'PC', hora, fecha: '2026-12-18', numero: '10' });
  assert.deepEqual(L.resultadosRegion([f('16:00'), f('22:00')], 'PC').map((r) => r.id), ['16:00']);
});
test('días sin sorteo: Costa Rica sigue el calendario de la JPS y la Papa descansa el 1 de enero y el 25 de diciembre', () => {
  const juegan = (fecha) => [...principales, ...L.sorteosRegion('PC')].filter((s) => L.juegaEn(s, fecha)).map((s) => s.id).filter((id) => !id.startsWith('Nica'));
  const cr = ['Costa Rica 12:55', 'Costa Rica 16:30', 'Costa Rica 19:30'], pc = ['PC-11:30', 'PC-16:00'];
  assert.deepEqual(juegan('2026-12-23'), [...cr, ...pc]);
  assert.deepEqual(juegan('2026-12-24'), [...cr.slice(0, 2), ...pc]);
  assert.deepEqual(juegan('2026-12-25'), []);
  assert.deepEqual(juegan('2027-03-26'), pc); // Viernes Santo
});
test('El Salvador de las 6 PM existe desde el 24 de agosto de 2026', () => {
  const s = L.sorteosRegion('SV').find((x) => x.hora === '18:00');
  assert.equal(L.juegaEn(s, '2026-08-23'), false);
  assert.equal(L.juegaEn(s, '2026-08-24'), true);
  assert.deepEqual(fuentes('SV', 'SV-21:00', '2026-08-23'), ['mismo 2026-08-23: El Salvador 11:00']);
  assert.deepEqual(fuentes('SV', 'SV-21:00', '2026-08-24'), ['mismo 2026-08-24: El Salvador 11:00, El Salvador 18:00']);
});

test('la jaladera unida pone primero los que se repiten y luego los de más arriba', () => {
  const it = (numero) => ({ sorteo: {}, res: { numero } });
  const p = L.pronostico([{ items: [it('10'), it('20'), { sorteo: {}, res: null }] }], { 10: ['01', '02', '03'], 20: ['04', '03'] });
  assert.deepEqual(p.ranking.map((c) => `${c.numero}x${c.count}`), ['03x2', '01x1', '04x1', '02x1']);
  assert.equal(p.pendientes, 1);
});
test('las probabilidades suman 100 % entre los 100 números', () => {
  const m = { porPais: new Map([['X', []]]), jal: {}, rec: {} };
  const p = L.pronostico([{ items: [{ sorteo: {}, res: { numero: '00' } }] }], { '00': Array.from({ length: 100 }, (_, i) => L.pad2(i)) });
  assert.ok(Math.abs(L.pronosticoEstadistico(p, m, 'X', '2026-12-23').probLista - 1) < 1e-9);
});
test('la frecuencia reciente cuenta los 30 días anteriores, sin incluir el mismo día', () => {
  const dia = (n) => L.addDias('2026-12-23', -n);
  const main = [31, 30, 1, 0].map((n, i) => ({ id: i, sorteo_id: 'Nicaragua 11:00', fecha: dia(n), numero: '05' }));
  assert.equal(L.conteoReciente(L.resultadosPorPais(principales, main).get('Nicaragua'), '2026-12-23')[5], 2);
});
test('normNum acepta del 0 al 99 y rechaza lo demás', () => {
  assert.deepEqual(['0', '7', ' 45 ', '99'].map(L.normNum), ['00', '07', '45', '99']);
  assert.deepEqual(['', '100', '-1', 'a', '4.5', null, undefined].map(L.normNum), Array(7).fill(null));
});

// ---------- Resultados pendientes
const hora = (h) => new Date(2026, 11, 23, ...h.split(':').map(Number));
const pend = (sorteos, res, op) => L.sorteosPendientes(sorteos, L.indexarResultados(res), { desde: '2026-12-22', hasta: '2026-12-23', ...op })
  .map((p) => `${p.fecha} ${p.sorteo.id}`);
const lleno = (salvo) => ['2026-12-22', '2026-12-23'].flatMap((fecha) => principales.map((s) => ({ fecha, sorteo_id: s.id, numero: '00' })))
  .filter((r) => !salvo.includes(`${r.fecha} ${r.sorteo_id}`));

test('pendientes: solo los que ya jugaron y no tienen resultado, del más nuevo al más viejo', () => {
  const faltan = ['2026-12-22 Costa Rica 19:30', '2026-12-23 Nicaragua 11:00', '2026-12-23 Nicaragua 21:00'];
  assert.deepEqual(pend(principales, lleno(faltan), { ahora: hora('20:00') }), [faltan[1], faltan[0]]);
  assert.deepEqual(pend(principales, lleno([]), { ahora: hora('23:00') }), []);
});
test('pendientes: da tiempo a la carga automática (45 min; Papa, 20)', () => {
  const f = ['2026-12-23 Nicaragua 11:00'], papa = L.sorteosRegion('PC').filter((s) => s.hora === '11:30');
  assert.deepEqual(pend(principales, lleno(f), { ahora: hora('11:44') }), []);
  assert.deepEqual(pend(principales, lleno(f), { ahora: hora('11:45') }), f);
  assert.deepEqual(pend(papa, [], { desde: '2026-12-23', ahora: hora('11:49') }), []);
  assert.deepEqual(pend(papa, [], { desde: '2026-12-23', ahora: hora('11:50') }), ['2026-12-23 PC-11:30']);
});
test('pendientes: no pide sorteos que no juegan ese día ni de antes de su primer dato', () => {
  const navidad = { desde: '2026-12-24', hasta: '2026-12-25', ahora: new Date(2026, 11, 26, 9) }, cr = principales.filter((s) => s.pais === 'Costa Rica');
  assert.deepEqual(pend([...cr, ...L.sorteosRegion('PC')], [], navidad), ['2026-12-24 PC-11:30', '2026-12-24 Costa Rica 12:55', '2026-12-24 PC-16:00', '2026-12-24 Costa Rica 16:30']);
  assert.deepEqual(pend(principales.slice(0, 1), [], { ahora: hora('23:00'), inicio: () => '2026-12-23' }), ['2026-12-23 Nicaragua 11:00']);
  assert.deepEqual(pend(principales, [], { ahora: hora('23:00'), inicio: () => undefined }), []);
});
