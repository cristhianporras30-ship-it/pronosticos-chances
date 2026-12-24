// Carga la copia fija del historial y calcula los aciertos y pronósticos igual que la app.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as L from '../js/logic.js';

const crudo = JSON.parse(readFileSync(new URL('./datos/historial-2026.json', import.meta.url), 'utf8'));
export const jaladeras = crudo.jaladeras.map((j) => ({
  nombre: j.nombre, datos: Object.fromEntries(Object.entries(j.datos).map(([k, v]) => [k, v ? v.split(' ') : []])),
}));

const esRegion = (k) => /^(PC|HN|SV) /.test(k);
/** Los 6 sorteos principales, con la forma de la tabla `sorteos`. */
export const principales = crudo.columnas.filter((k) => !esRegion(k)).map((k) => {
  const i = k.lastIndexOf(' ');
  return { id: k, nombre: '', pais: k.slice(0, i), hora: k.slice(i + 1), color: '#fff', activo: true };
});

/** Resultados de cada grupo. `cambiar(columna, fecha, numero)` permite alterar números para probar la independencia. */
export function resultados(cambiar = (c, f, n) => n) {
  const main = [], region = [];
  for (const [fecha, linea] of Object.entries(crudo.dias)) {
    linea.split(' ').forEach((n, i) => {
      if (n === '--') return;
      const col = crudo.columnas[i], numero = cambiar(col, fecha, n);
      if (esRegion(col)) region.push({ id: `${col}|${fecha}`, pais: col.slice(0, 2), hora: col.slice(3), fecha, numero });
      else main.push({ id: `${col}|${fecha}`, sorteo_id: col, fecha, numero });
    });
  }
  return { main, region };
}

/** Los cuatro grupos tal como los arma la app (ver procesarRegion en js/app.js). */
export function grupos(datos = resultados()) {
  const out = { principal: { sorteos: principales, cadena: principales, res: datos.main, idx: L.indexarResultados(datos.main) } };
  for (const cod of Object.keys(L.REGION)) {
    const sorteos = L.sorteosRegion(cod), res = L.resultadosRegion(datos.region, cod), recibe = L.REGION[cod].soloRecibe;
    out[cod] = { sorteos, cadena: recibe ? [...principales, ...sorteos] : sorteos, res, idx: L.indexarResultados(recibe ? [...datos.main, ...res] : res) };
  }
  return out;
}

export const evaluar = (g, jal) => L.evaluarTodo(g.cadena, g.res, g.idx, jal.datos);
/** Huella de todas las evaluaciones: cambia si un solo sorteo se evalúa distinto. */
export const huella = (ev) => createHash('sha256')
  .update([...ev].map(([id, e]) => `${id}:${+e.acierto}:${e.count}:${e.total}`).sort().join('\n')).digest('hex').slice(0, 16);

/** Aciertos por grupo y jaladera, y los 6 números más probables de cada sorteo del 23 y 24 de diciembre. */
export function resumen() {
  const G = grupos(), aciertos = {}, pronosticos = {};
  for (const j of jaladeras) {
    for (const [nombre, g] of Object.entries(G)) {
      const ev = evaluar(g, j), r = L.resumirAciertos([...ev.values()]);
      aciertos[`${j.nombre} · ${nombre}`] = { aciertos: r.a, sorteos: r.n, huella: huella(ev) };
      for (const fecha of ['2026-12-23', '2026-12-24']) {
        const modelo = L.entrenarModelo(g.cadena, g.res, g.idx, j.datos, fecha);
        for (const s of g.sorteos.filter((x) => L.juegaEn(x, fecha))) {
          const p = L.pronostico(L.fuentesDe(s, fecha, g.cadena, g.idx), j.datos);
          if (p.top) pronosticos[`${j.nombre} · ${s.pais} ${s.hora} · ${fecha}`] = L.pronosticoEstadistico(p, modelo, s.pais, fecha).ranking.slice(0, 6).map((c) => c.numero).join(' ');
        }
      }
    }
  }
  return { aciertos, pronosticos };
}
