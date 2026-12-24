// Vuelve a guardar los aciertos y pronósticos esperados. Usar SOLO cuando se cambió una regla a propósito:
// muestra qué cambió para poder revisarlo antes de aceptarlo.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resumen } from './historial.js';

const archivo = new URL('./datos/esperado.json', import.meta.url);
const antes = existsSync(archivo) ? JSON.parse(readFileSync(archivo, 'utf8')) : { aciertos: {}, pronosticos: {} };
const ahora = resumen();
let n = 0;
for (const parte of ['aciertos', 'pronosticos']) {
  for (const k of new Set([...Object.keys(antes[parte]), ...Object.keys(ahora[parte])])) {
    const a = JSON.stringify(antes[parte][k]), b = JSON.stringify(ahora[parte][k]);
    if (a !== b) { n++; console.log(`${k}\n  antes: ${a ?? '—'}\n  ahora: ${b ?? '—'}`); }
  }
}
writeFileSync(archivo, `${JSON.stringify(ahora, null, 1)}\n`);
console.log(n ? `\n${n} cambios guardados en tests/datos/esperado.json` : 'Sin cambios');
