// Lectores de las páginas de resultados. Los ejemplos son trozos mínimos escritos a mano con la forma de cada página:
// si una página cambia su diseño, estas pruebas siguen pasando y el aviso llega por sync_log / region_sync_log.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../supabase/functions/sync-region/parsers.js';
import * as P from '../supabase/functions/sync-resultados/parsers.js';
import * as T from '../supabase/functions/sync-lotto/parsers.js';

const txt = (filas) => filas.map((r) => `${r.fecha} ${r.hora} ${r.numero}`);

test('Papa · LoteriasCostaRica: solo la fecha pedida, y descarta un sorteo con dos números distintos', () => {
  const card = (nom, f, ...n) => `<div class="card result-card x"><h5 class="mb-0">${nom}</h5><small>${f}</small>${n.map((v) => `<a class="btn-circle">${v}</a>`).join('')}</div>`;
  const html = card('PAPA CALIENTE 11:30', '2026-12-23', '49') + card('PAPA CALIENTE 4 PM', '2026-12-22', '92') + card('TICA', '2026-12-23', '20') + card('PAPA CALIENTE 10 PM', '2026-12-23', '11', '12');
  assert.deepEqual(txt(R.parsePapaLCR(html, '2026-12-23')), ['2026-12-23 11:30 49']);
});
test('Papa · ResultadosLoterias: tabla Día/Tarde/Noche, y nada si la página muestra otra fecha', () => {
  const html = 'Fecha: <strong>2026-12-23</strong><h2>Resultados La Papa Caliente</h2><table><tr><th>Día</th><th>Tarde</th><th>Noche</th></tr><tr><td><b>49</b></td><td>22</td><td>-</td></tr></table>';
  assert.deepEqual(txt(R.parsePapaRLN(html, '2026-12-23')), ['2026-12-23 11:30 49', '2026-12-23 16:00 22']);
  assert.deepEqual(R.parsePapaRLN(html, '2026-12-22'), []);
});
test('El Salvador oficial: null no se toma como 00', () => assert.deepEqual(
  txt(R.parseLotoSV('{"11":{"par1":"4"},"18":{"par1":"20"},"21":null}', '2026-12-23', ['11:00', '18:00', '21:00'])), ['2026-12-23 11:00 04', '2026-12-23 18:00 20']));
test('Honduras · DataLoto y Bolita Sabia', () => {
  assert.deepEqual(txt(R.parseDataLoto('{"diaria":[{"fecha":"3-12-2026","n11am":"04","n3pm":"","n9pm":"28"}]}', R.CAMPOS_HN)), ['2026-12-03 11:00 04', '2026-12-03 21:00 28']);
  assert.deepEqual(txt(R.parseBolita('Sorteo 3:00 PM →</a> <span>Diaria 20 +0</span> Sorteo 5:00 PM →</a> <span>Diaria 33', '2026-12-23', ['15:00'])), ['2026-12-23 15:00 20']);
});
test('magayo: último resultado y lista reciente', () => assert.deepEqual(txt(R.parseMagayo(
  '<h5>23 de diciembre de 2026</h5><p> <img src="x?p2=0"> <img src="x?p2=4"></p><div class="col-md-4">22 de diciembre de 2026</div> <div class="col-md"> 56 </div>', '11:00')),
['2026-12-23 11:00 04', '2026-12-22 11:00 56']));

test('Costa Rica · JPS', () => assert.deepEqual(
  txt(P.parseJPS('{\\"hora\\":1,\\"numero\\":7,\\"fecha\\":\\"2026-12-23T12:55:00\\",\\"tipoSorteoCode\\":\\"nuevostiempos\\"}')), ['2026-12-23 12:55 07']));
test('Nicaragua · Lotería y Pirámides y Yelu', () => {
  assert.deepEqual(txt(P.parseLyP('<td>23/12/2026</td><td>9:00 PM</td><td><span class="a">5</span>&nbsp;<span>4</span></td>')), ['2026-12-23 21:00 54']);
  assert.deepEqual(txt(P.parseYelu('<td title="Fecha del Sorteo">23 de Diciembre 2026</td><td><a href="#">Loto Diaria</a> <sup>11 AM</sup></td><td><div class="t_line1"><div class="lotto_no_r bbb1">5</div><div class="lotto_no_r bbb2">6</div>')), ['2026-12-23 11:00 56']);
});
test('Lotto · JPS: acepta solo sorteos terminados con 5 números válidos', () => {
  const x = { estado: 3, numeroSorteo: 2700, fecha: '2026-12-23T19:30:00', numeros: [5, 0, 40, 12, 7], numerosRevancha: [1, 2, 3, 4, 5] };
  const r = T.parseJPS(JSON.stringify([x, { ...x, estado: 1 }, { ...x, numeros: [5, 5, 1, 2, 3] }, { ...x, numeros: [5, 41, 1, 2, 3] }]));
  assert.deepEqual(r.map((s) => [s.sorteo, s.fecha, s.numeros, s.revancha]), [[2700, '2026-12-23', [5, 0, 40, 12, 7], [1, 2, 3, 4, 5]]]);
});
