// Lectores de las páginas de resultados. Los ejemplos son trozos mínimos escritos a mano con la forma de cada página:
// si una página cambia su diseño, estas pruebas siguen pasando y el aviso llega por sync_log / region_sync_log.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../supabase/functions/sync-region/parsers.js';
import * as P from '../supabase/functions/sync-resultados/parsers.js';
import * as T from '../supabase/functions/sync-lotto/parsers.js';
import * as M from '../supabase/functions/sync-monazos/parsers.js';

const txt = (filas) => filas.map((r) => `${r.fecha} ${r.hora} ${r.numero}`);

test('Papa · LoteriasCostaRica: solo la fecha pedida, sin el de las 10 PM, y descarta un sorteo con dos números distintos', () => {
  const card = (nom, f, ...n) => `<div class="card result-card x"><h5 class="mb-0">${nom}</h5><small>${f}</small>${n.map((v) => `<a class="btn-circle">${v}</a>`).join('')}</div>`;
  const html = card('PAPA CALIENTE 11:30', '2026-12-23', '49') + card('PAPA CALIENTE 4 PM', '2026-12-22', '92') + card('TICA', '2026-12-23', '20') + card('PAPA CALIENTE 4 PM', '2026-12-23', '11', '12') + card('PAPA CALIENTE 10 PM', '2026-12-23', '11');
  assert.deepEqual(txt(R.parsePapaLCR(html, '2026-12-23')), ['2026-12-23 11:30 49']);
});
test('Papa · ResultadosLoterias: solo Día y Tarde, y nada si la página muestra otra fecha', () => {
  const html = 'Fecha: <strong>2026-12-23</strong><h2>Resultados La Papa Caliente</h2><table><tr><th>Día</th><th>Tarde</th><th>Noche</th></tr><tr><td><b>49</b></td><td>22</td><td>33</td></tr></table>';
  assert.deepEqual(txt(R.parsePapaRLN(html, '2026-12-23')), ['2026-12-23 11:30 49', '2026-12-23 16:00 22']);
  assert.deepEqual(R.parsePapaRLN(html, '2026-12-22'), []);
});
test('El Salvador oficial: un vacío es 00 solo si ya se publicó un sorteo posterior y pasó suficiente tiempo', () => {
  let viejo = true;
  const sv = (...dias) => txt(R.parseLotoSV(dias, ['11:00', '18:00', '21:00'], () => viejo));
  assert.deepEqual(sv(['2026-12-23', '{"11":{"par1":"4"},"18":{"par1":"20"},"21":null}']), ['2026-12-23 11:00 04', '2026-12-23 18:00 20']);
  assert.deepEqual(sv(['2026-12-23', '{"11":{"par1":"4"},"18":null,"21":{"par1":"7"}}']), ['2026-12-23 11:00 04', '2026-12-23 18:00 00', '2026-12-23 21:00 07']);
  assert.deepEqual(sv(['2026-12-24', '{"11":{"par1":"9"}}'], ['2026-12-23', '{"21":null}']), ['2026-12-23 21:00 00', '2026-12-24 11:00 09']);
  viejo = false;
  assert.deepEqual(sv(['2026-12-28', '{"11":{"par1":"12"},"18":null,"21":{"par1":"56"}}']), ['2026-12-28 11:00 12', '2026-12-28 21:00 56']);
});
test('Honduras · DataLoto y Bolita Sabia', () => {
  assert.deepEqual(txt(R.parseDataLoto('{"diaria":[{"fecha":"3-12-2026","n11am":"04","n3pm":"","n9pm":"28"}]}', R.CAMPOS_HN)), ['2026-12-03 11:00 04', '2026-12-03 21:00 28']);
  assert.deepEqual(txt(R.parseBolita('Sorteo 3:00 PM →</a> <span>Diaria 20 +0</span> Sorteo 5:00 PM →</a> <span>Diaria 33', '2026-12-23', ['15:00'])), ['2026-12-23 15:00 20']);
});
test('magayo: último resultado y lista reciente', () => assert.deepEqual(txt(R.parseMagayo(
  '<h5>23 de diciembre de 2026</h5><p> <img src="x?p2=0"> <img src="x?p2=4"></p><div class="col-md-4">22 de diciembre de 2026</div> <div class="col-md"> 56 </div>', '11:00')),
['2026-12-23 11:00 04', '2026-12-22 11:00 56']));

test('Costa Rica · API de la JPS: solo sorteos terminados', () => assert.deepEqual(
  txt(P.parseApiJPS('[{"manana":{"estado":3,"numero":7,"fecha":"2026-12-23T12:55:00"},"mediaTarde":{"estado":1,"numero":0,"fecha":"2026-12-23T16:30:00"},"tarde":null}]')), ['2026-12-23 12:55 07']));
test('TiemposHoy: separa Costa Rica y Nicaragua, y la 1:00 PM es el sorteo de las 12:55', () => {
  const t = (h, n, v) => `<p>${h}</p><p class="x">${n}</p></div><div><p class="result-number big">${v}</p>`;
  const html = `<p>miércoles, 23 de diciembre de 2026</p>${t('1:00 PM', 'Nuevos Tiempos Costa Rica', 5)}${t('9:00 PM', 'Loto Diaria Nicaragua', 54)}`;
  assert.deepEqual(txt(P.parseTiemposHoy(html, 'cr')), ['2026-12-23 12:55 05']);
  assert.deepEqual(txt(P.parseTiemposHoy(html, 'ni')), ['2026-12-23 21:00 54']);
});
const tablaLF = (horas, ...celdas) => `<div id="pastresWrapper"><table><tr><th>Date</th>${horas.map((h) => `<th>${h}</th>`).join('')}</tr><tr><td><b>23/12/2026</b></td>${
  celdas.map((c) => `<td title="Winning numbers">${[...c].map((d) => `<div class="lotto_no">${d}</div>`).join('')}</td>`).join('')}</tr></table></div>`;
test('LotteryFool: una columna por horario y casillas vacías sin número', () => assert.deepEqual(
  txt(P.parseLotteryFool(tablaLF(['12:55PM', '4:30PM', '9PM'], '48', '', '07'))), ['2026-12-23 12:55 48', '2026-12-23 21:00 07']));
test('3 Monazos · API de la JPS y LotteryFool', () => {
  const x = (n, estado = 3) => ({ estado, numeroSorteo: 6729, fecha: '2026-12-28T19:30:00', numeros: n });
  assert.deepEqual(M.parseApiMonazos(JSON.stringify({ manana: x(['0', '8', '2']), mediaTarde: x([], 1), tarde: x(['7', '1']) })), [{ sorteo: 6729, fecha: '2026-12-28', hora: '12:55', numero: '082' }]);
  assert.deepEqual(txt(M.parseLotteryFool(tablaLF(['12:55PM', '4:30PM', '7:30PM'], '082', '695', ''))), ['2026-12-23 12:55 082', '2026-12-23 16:30 695']);
});
test('Nicaragua · Lotería y Pirámides', () => {
  assert.deepEqual(txt(P.parseLyP('<td>23/12/2026</td><td>9:00 PM</td><td><span class="a">5</span>&nbsp;<span>4</span></td>')), ['2026-12-23 21:00 54']);
});
test('Lotto · JPS: acepta solo sorteos terminados con 5 números válidos', () => {
  const x = { estado: 3, numeroSorteo: 2700, fecha: '2026-12-23T19:30:00', numeros: [5, 0, 40, 12, 7], numerosRevancha: [1, 2, 3, 4, 5] };
  const r = T.parseJPS(JSON.stringify([x, { ...x, estado: 1 }, { ...x, numeros: [5, 5, 1, 2, 3] }, { ...x, numeros: [5, 41, 1, 2, 3] }]));
  assert.deepEqual(r.map((s) => [s.sorteo, s.fecha, s.numeros, s.revancha]), [[2700, '2026-12-23', [5, 0, 40, 12, 7], [1, 2, 3, 4, 5]]]);
});
