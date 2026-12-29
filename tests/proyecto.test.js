// Descuidos fáciles de cometer al publicar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { REGION } from '../js/logic.js';
import { MZ } from '../js/monazos.js';

const raiz = new URL('../', import.meta.url);
const leer = (r) => readFileSync(new URL(r, raiz), 'utf8').replace(/\r\n/g, '\n');
const sinVersion = (s) => s.replace(/\?v=\w+/g, '');
const propios = readdirSync(new URL('js/', raiz)).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`);

test('todos los archivos usan la misma versión ?v= y ningún import quedó sin ella', () => {
  const versiones = new Set();
  for (const f of ['index.html', ...propios]) {
    const t = leer(f);
    for (const m of t.matchAll(/\?v=(\w+)/g)) versiones.add(m[1]);
    assert.doesNotMatch(t, /from '\.\/[\w-]+\.js'/, `${f} tiene un import sin ?v=`);
  }
  assert.equal(versiones.size, 1, `versiones distintas: ${[...versiones].join(', ')}`);
});
test('las copias del servidor son iguales a las de la app', () => {
  assert.equal(sinVersion(leer('supabase/functions/sync-lotto/lotto.js')), sinVersion(leer('js/lotto.js')), 'copia js/lotto.js a sync-lotto');
  assert.equal(sinVersion(leer('supabase/functions/gordo-ia/gordo.js')), sinVersion(leer('js/gordo.js')), 'copia js/gordo.js a gordo-ia');
  assert.equal(leer('supabase/functions/sync-monazos/monazos.js'), leer('js/monazos.js'), 'copia js/monazos.js a sync-monazos');
  for (const f of ['sync-resultados', 'sync-monazos']) assert.equal(leer(`supabase/functions/${f}/calendario.js`), leer('js/calendario.js'), `copia js/calendario.js a ${f}`);
});
test('la carga automática y la base usan los mismos horarios que la app', () => {
  const ts = leer('supabase/functions/sync-region/index.ts'), sql = leer('supabase/schema.sql');
  for (const [cod, r] of Object.entries(REGION)) {
    const horas = ts.match(new RegExp(`const HORAS[^\\n]*\\b${cod}: \\[([^\\]]*)\\]`))[1].match(/\d\d:\d\d/g);
    assert.deepEqual(horas, r.horas, `sync-region · ${r.nombre}`);
    const regla = sql.slice(sql.indexOf('create table if not exists public.region_resultados')).match(new RegExp(`\\(pais = '${cod}' and [^\\n]*`))[0];
    for (const h of r.horas) assert.ok(regla.includes(`'${h}'`), `schema.sql no acepta ${r.nombre} ${h}`);
    for (const f of Object.values(r.desde ?? {})) assert.ok(regla.includes(`'${f}'`), `schema.sql no tiene la fecha de inicio ${f}`);
  }
});
test('3 Monazos: la base acepta los mismos horarios que la app y su carga automática está programada', () => {
  const sql = leer('supabase/schema.sql');
  const tabla = sql.slice(sql.indexOf('create table if not exists public.monazos_resultados'));
  assert.deepEqual(tabla.match(/check \(hora in \(([^)]*)\)\)/)[1].match(/\d\d:\d\d/g), MZ.HORAS);
  for (const f of ['sync-resultados', 'sync-region', 'sync-lotto', 'sync-monazos']) assert.ok(sql.includes(`/functions/v1/${f}'`), `falta programar ${f}`);
});
test('no se publicó ninguna llave secreta', () => {
  for (const f of [...propios, 'index.html', 'README.md', 'supabase/schema.sql']) assert.doesNotMatch(leer(f), /sb_secret_|service_role['"]?\s*[:=]\s*['"]ey|eyJhbGciOi/, f);
});
