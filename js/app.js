import { crearStore, PinError } from './store.js?v=20261228a';
import * as L from './logic.js?v=20261228a';
import { leerArchivoJaladeras } from './excel.js?v=20261228a';
import { analizarGordo, GORDO_2026 } from './gordo.js?v=20261228a';
import * as Lt from './lotto.js?v=20261228a';
import * as Mz from './monazos.js?v=20261228a';
import { juegaJPS } from './calendario.js?v=20261228a';
import * as W from './compartir.js?v=20261228a';

// ================================================================ Utilidades
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CANCEL = Symbol('cancel');

const P = {
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15v4M17 17h4"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  flame: '<path d="M12 22c4 0 7-3 7-7 0-3-2-5-3-7-1 2-2 3-3 3 0-3-1-6-4-9 0 4-4 7-4 12 0 4 3 8 7 8z"/>',
  snow: '<path d="M12 2v20M4.9 4.9l14.2 14.2M2 12h20M4.9 19.1 19.1 4.9"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-7"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  ticket: '<path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4z"/><path d="M14 5v2M14 11v2M14 17v2"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
};
const I = (name, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name]}</svg>`;
const ball = (n, size = 'md', extra = '', style = '') =>
  `<span class="ball ball-${size} ${extra}"${style ? ` style="${style}"` : ''}><b>${esc(n)}</b></span>`;
const ballVacia = (size = 'md') => `<span class="ball ball-${size} ball-empty"><b>?</b></span>`;

const pref = {
  get(k) { try { return localStorage.getItem('pc_' + k) ?? sessionStorage.getItem('pc_' + k); } catch { return null; } },
  set(k, v, persistente = true) { try { (persistente ? localStorage : sessionStorage).setItem('pc_' + k, v); } catch { /* */ } },
  del(k) { try { localStorage.removeItem('pc_' + k); sessionStorage.removeItem('pc_' + k); } catch { /* */ } },
};

// ================================================================ Estado
// La pestaña del Gordo Navideño solo se usa en diciembre, antes del sorteo. Para volver a mostrarla:
// poner esto en true, agregar su botón en index.html y actualizar GORDO_2026 en gordo.js.
const GORDO_ACTIVO = false;
const VISTAS = ['hoy', 'region', 'lotto', 'monazos', ...(GORDO_ACTIVO ? ['gordo'] : []), 'historial', 'estadisticas', 'jaladeras', 'ajustes'];
const vistaHash = () => { const v = location.hash.slice(1); return VISTAS.includes(v) ? v : 'hoy'; };

const state = {
  view: vistaHash(),
  fecha: L.hoyISO(),
  selId: null,
  editando: false,
  hl: null,
  sorteos: [], resultados: [],
  // Jaladeras: todas las listas, la que está en uso (jalId) y sus números (jal)
  listas: [], jalId: Number(pref.get('jaladera')) || null, jal: {}, destinoImportar: null,
  resIdx: new Map(), evs: new Map(), ev: new Map(),
  histMes: L.hoyISO().slice(0, 7),
  statsRango: 90,
  jalBuscar: '',
  cargando: true, error: null,
  tienePin: null,
  sync: null, sincronizando: false,
  modelos: new Map(),
  gordo: null, gordoA: null, gordoErr: null, gordoCargando: false, iaPensando: false,
  // Honduras y El Salvador
  region: {
    cod: L.REGION[pref.get('region')] ? pref.get('region') : 'PC', sub: 'pronostico', rango: 90, verDias: 14,
    filas: null, sync: null, soloNube: false, err: null, sincronizando: false,
    datos: new Map(), sel: {},
  },
  // Lotto (JPS)
  lotto: {
    sorteos: null, sugerencias: [], sync: null, soloNube: false, err: null, sincronizando: false, cache: {},
    sub: 'sugerencias', detalle: false, verReg: 3, tombola: 'lotto', periodo: '2026', ver: 20,
    jugada: (() => { try { const j = JSON.parse(pref.get('lottoJugada') || '[]'); return Array.isArray(j) ? j.filter((n) => Number.isInteger(n) && n >= 0 && n <= 40).slice(0, 5) : []; } catch { return []; } })(),
  },
  // 3 Monazos (JPS)
  monazos: {
    sorteos: null, sugerencias: [], modelo: null, sync: null, soloNube: false, err: null, sincronizando: false, cache: {},
    sub: 'jugadas', modo: Mz.MODOS[pref.get('mzModo')] ? pref.get('mzModo') : 'final', detalle: false, verReg: 6, ver: 15, rango: 0, hora: '',
    jugada: /^\d{3}$/.test(pref.get('mzJugada') || '') ? pref.get('mzJugada') : '', lote: [], gira: false, monto: 100, cant: 1,
  },
};
let store;
const view = $('#view');

// ================================================================ Datos
async function recargar() {
  try {
    const [d, sync, reg, lot, mon] = await Promise.all([
      store.cargarTodo(), store.ultimaSync().catch(() => state.sync),
      store.cargarRegion().catch((e) => { state.region.err = e.message; return null; }),
      store.cargarLotto().catch((e) => { state.lotto.err = e.message; return null; }),
      store.cargarMonazos().catch((e) => { state.monazos.err = e.message; return null; }),
    ]);
    state.sync = sync;
    state.sorteos = d.sorteos;
    state.resultados = d.resultados;
    state.listas = d.listas;
    state.resIdx = L.indexarResultados(d.resultados);
    state.evs = new Map(d.listas.map((l) => [l.id, L.evaluarTodo(d.sorteos, d.resultados, state.resIdx, l.datos)]));
    state.modelos = new Map();
    ponerJaladera(state.jalId);
    if (reg) { state.region.filas = reg.filas; state.region.sync = reg.sync; state.region.soloNube = !!reg.soloNube; state.region.err = null; }
    procesarRegion();
    if (lot) {
      const T = state.lotto;
      T.sorteos = lot.sorteos.map((x) => ({ ...x, numeros: x.numeros.map(Number), revancha: x.revancha ? x.revancha.map(Number) : null }));
      T.sugerencias = lot.sugerencias || []; T.sync = lot.sync; T.soloNube = !!lot.soloNube; T.err = null; T.cache = {};
    }
    if (mon) Object.assign(state.monazos, { soloNube: false, ...mon, err: null, cache: {} });
    state.error = null;
  } catch (e) {
    console.error(e);
    state.error = e.message || 'No se pudo conectar';
  }
  state.cargando = false;
  render();
}
/** Deja en uso la jaladera `id` (o la primera si ya no existe). Los aciertos de todas ya están calculados. */
function ponerJaladera(id) {
  const l = state.listas.find((x) => x.id === id) || state.listas[0];
  state.jalId = l?.id ?? null;
  state.jal = l?.datos ?? {};
  state.ev = state.evs.get(state.jalId) ?? new Map();
}
/** "la jaladera Quirós", o "la Jaladera 3" si todavía no tiene alias. */
const laJal = (l) => (/^jaladera\b/i.test(l.nombre) ? `la ${l.nombre}` : `la jaladera ${l.nombre}`);
const listaPorId = (id) => state.listas.find((l) => l.id === id);
const activos = () => state.sorteos.filter((s) => s.activo).sort((a, b) => a.hora.localeCompare(b.hora));
/** Contexto de datos de la cadena principal (CR/Nica); la región usa ctxRegion(). */
const CTX_MAIN = {
  tipo: 'main', actSel: 'sel', form: 'resultado', actBorrar: 'borrarRes',
  get sorteos() { return state.sorteos; },
  get resIdx() { return state.resIdx; },
  get ev() { return state.ev; },
  get evs() { return state.evs; },
  get resultados() { return state.resultados; },
  get selId() { return state.selId; },
  modelo: (f, id) => modeloPara(f, id),
};
const resDe = (fecha, id, ctx = CTX_MAIN) => ctx.resIdx.get(L.claveRes(fecha, id)) || null;
const sorteoPorId = (id) => state.sorteos.find((s) => s.id === id);
/** Cadena de la vista Hoy en una fecha: los sorteos principales más Papa Caliente, en orden de hora. */
const cadenaHoy = (f = state.fecha) => L.cadenaDe([...state.sorteos, ...(ctxRegion('PC')?.sorteos ?? [])]).filter((s) => L.juegaEn(s, f));
/** Contexto de un sorteo de la vista Hoy (los de Papa Caliente guardan sus datos aparte). */
const ctxHoy = (s) => (s?.soloRecibe ? { ...ctxRegion('PC'), actSel: 'sel', selId: state.selId } : CTX_MAIN);
/** De dónde salió un resultado (solo para los cargados por el sistema; no se muestran nombres). */
const origen = (r) => (/^Auto/.test(r.autor || '') ? 'Cargado automáticamente' : r.autor === 'Carga histórica' ? 'Carga histórica' : '');
const hayJaladeras = () => Object.keys(state.jal).length > 0;
/** Modelo estadístico de una jaladera, entrenado con los resultados anteriores a `fecha` (se guarda en memoria). */
function modeloPara(fecha, id = state.jalId) {
  const k = `${id}|${fecha}`;
  if (!state.modelos.has(k)) state.modelos.set(k, L.entrenarModelo(state.sorteos, state.resultados, state.resIdx, listaPorId(id)?.datos ?? {}, fecha));
  return state.modelos.get(k);
}
const fmtPct = (x) => `${(x * 100).toFixed(x < 0.1 ? 1 : 0).replace('.', ',')}%`;
const fmtEf = (x) => `×${x.toFixed(2).replace('.', ',')}`;

// ================================================================ Render principal
function render() {
  $$('[data-nav]').forEach((b) => b.classList.toggle('active', b.dataset.nav === state.view && b.tagName === 'BUTTON'));

  const a = document.activeElement;
  const keep = a && a.id && view.contains(a) && 'value' in a
    ? { id: a.id, val: a.value, s: a.selectionStart } : null;

  let html;
  if (state.cargando) html = renderCargando();
  else if (state.error) html = renderError();
  else html = { hoy: renderHoy, region: renderRegion, lotto: renderLotto, monazos: renderMonazos, gordo: renderGordo, historial: renderHistorial, estadisticas: renderStats, jaladeras: renderJaladeras, ajustes: renderAjustes }[state.view]();
  view.innerHTML = html;

  if (keep) {
    const el = document.getElementById(keep.id);
    if (el) { el.value = keep.val; el.focus(); try { el.setSelectionRange(keep.s, keep.s); } catch { /* */ } }
  }
}

function renderCargando() {
  return `<div class="loading"><div class="balls">${ball('0', 'md', 'gold')}${ball('7', 'md')}${ball('3', 'md')}</div><p>Cargando sorteos…</p></div>`;
}
function renderError() {
  return `<div class="empty" style="margin-top:40px">${I('alert')}<strong>No se pudo cargar la información</strong>
    <p>${esc(state.error)}</p><button class="btn btn-primary" data-act="reintentar">Reintentar</button></div>`;
}

// ================================================================ Varias jaladeras: interruptor y comparación
/** Aciertos de cada jaladera en los sorteos de `ctx` desde una fecha. */
function aciertosPorLista(ctx, desde = '0000-00-00') {
  const activo = new Set(ctx.sorteos.filter((s) => s.activo !== false).map((s) => s.id));
  const ids = ctx.resultados.filter((r) => r.fecha >= desde && r.fecha <= L.hoyISO() && activo.has(r.sorteo_id)).map((r) => r.id);
  return { ids, filas: state.listas.map((l) => ({ l, ...L.resumirAciertos(ids.map((id) => ctx.evs.get(l.id)?.get(id)).filter(Boolean)) })) };
}
/** Interruptor para cambiar de jaladera; cada opción muestra los aciertos que habría tenido. */
function renderInterruptor(ctx = CTX_MAIN, desde, periodo = 'en todo el historial') {
  if (state.listas.length < 2) return '';
  const { filas } = aciertosPorLista(ctx, desde);
  return `<section class="jal-switch" role="radiogroup" aria-label="Jaladera en uso">
    <div class="js-tit"><b>Jaladera en uso</b><small>Aciertos ${periodo}</small></div>
    <div class="js-ops">${filas.map((x) => {
      const on = x.l.id === state.jalId;
      return `<button class="js-op${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-act="usarJal" data-id="${x.l.id}">
        <span class="js-dot"></span><span class="js-txt"><b>${esc(x.l.nombre)}</b><small>${x.n ? `${x.a} de ${x.n} · ${fmtPct(x.pct)}` : 'Sin datos todavía'}</small></span></button>`;
    }).join('')}</div>
  </section>`;
}

/** Tarjeta que compara todas las jaladeras y dice cuál va mejor (y si la diferencia puede ser suerte). */
function renderComparacion(ctx, desde, periodo) {
  if (state.listas.length < 2) return '';
  const { ids, filas } = aciertosPorLista(ctx, desde);
  const con = filas.filter((x) => x.n).sort((a, b) => b.razon - a.razon);
  if (con.length < 2) return '';
  const [mejor, segunda] = con;
  // Con 3 o más jaladeras se exige más, porque alguna siempre va a salir "ganadora" por casualidad
  const prueba = L.compararPareado(ids, ctx.evs.get(mejor.l.id), ctx.evs.get(segunda.l.id));
  const clara = prueba.p * (con.length - 1) < 0.05 && mejor.razon > 1;
  const max = Math.max(...con.map((x) => Math.max(x.pct, x.azar))) * 1.15 || 1;
  const signo = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(0)}`;
  return `<div class="card comp-card">
    <h3>${I('target')} ¿Cuál jaladera conviene más?</h3>
    <p class="sub">Los aciertos que habría tenido cada una ${periodo}, con los mismos sorteos. La raya marca lo que daría el azar con esa cantidad de números.</p>
    <div class="comp-filas">${con.map((x, i) => {
      const on = x.l.id === state.jalId, dif = x.a - x.esp;
      return `<button class="comp-fila${on ? ' on' : ''}" data-act="usarJal" data-id="${x.l.id}" aria-pressed="${on}">
        <span class="cf-nom"><b>${esc(x.l.nombre)}</b>${i === 0 ? `<span class="badge gold">${I('trophy')} Va mejor</span>` : ''}${on ? '<span class="badge ok">En uso</span>' : ''}</span>
        <span class="cf-num"><strong>${x.a}</strong> aciertos de ${x.n} · <b>${fmtPct(x.pct)}</b></span>
        <span class="cf-bar"><i style="width:${((x.pct / max) * 100).toFixed(1)}%"></i><em style="left:${((x.azar / max) * 100).toFixed(1)}%"></em></span>
        <small>~${Math.round(x.prom)} números por sorteo · el azar daría ${Math.round(x.esp)} aciertos (<b class="${dif > 0.5 ? 'up' : dif < -0.5 ? 'down' : ''}">${signo(dif)}</b>)</small>
      </button>`;
    }).join('')}</div>
    <div class="veredicto ${clara ? 'ok' : 'warn'}">${I(clara ? 'check' : 'info')}<p><b>${clara ? `Conviene ${esc(laJal(mejor.l))}.` : `Por ahora va mejor ${esc(laJal(mejor.l))}, pero no es seguro.`}</b>
      ${clara ? 'La ventaja es más grande de lo que explica la suerte.' : `Una diferencia así puede salir por pura suerte (p = ${prueba.p.toFixed(2).replace('.', ',')}; haría falta menos de ${(0.05 / (con.length - 1)).toFixed(con.length > 2 ? 3 : 2).replace('.', ',')}). Con más sorteos se va a ver mejor.`}</p></div>
  </div>`;
}

/** Para un sorteo: el número que daría cada jaladera y los que coinciden en todas. */
function renderPorJaladera(s, ctx, grupos, r) {
  if (state.listas.length < 2) return '';
  const f = state.fecha;
  const filas = state.listas.map((l) => {
    const p = L.pronostico(grupos, l.datos);
    return { l, p, pe: p.top ? L.pronosticoEstadistico(p, ctx.modelo(f, l.id), s.pais, f) : null };
  });
  const con = filas.filter((x) => x.pe);
  if (!con.length) return '';
  const comunes = con.length > 1 ? con[0].pe.ranking.filter((c) => con.every((x) => x.p.map.has(c.numero))).map((c) => c.numero) : [];
  return `<section class="por-jal">
    <div class="panel-head"><h3>Este sorteo con cada jaladera</h3><span class="hint">Toca una para usarla</span></div>
    <div class="pj-grid">${filas.map((x) => {
      const on = x.l.id === state.jalId, c = r && x.p.map.get(r.numero);
      return `<button class="pj${on ? ' on' : ''}" data-act="usarJal" data-id="${x.l.id}" aria-pressed="${on}">
        <span class="pj-nom"><b>${esc(x.l.nombre)}</b>${on ? '<span class="badge ok">En uso</span>' : ''}</span>
        ${x.pe ? `<span class="pj-nums">${ball(x.pe.top.numero, 'md', 'gold')}${x.pe.ranking.slice(1, 5).map((n) => ball(n.numero, 'sm')).join('')}</span>
          <small>${x.p.ranking.length} números en total${r ? ` · ${c ? `<b class="up">tenía el ${r.numero}</b>` : `no tenía el ${r.numero}`}` : ''}</small>` : '<small>Sin números para este sorteo</small>'}
      </button>`;
    }).join('')}</div>
    ${con.length > 1 ? `<p class="pj-com">${comunes.length ? `<b>Coinciden en ${con.length === 2 ? 'las dos' : 'todas'}:</b> ${comunes.map((n) => `<button class="chip${r?.numero === n ? ' hit' : ''}" data-act="hl" data-n="${n}">${n}</button>`).join('')}`
      : 'Ningún número coincide entre las jaladeras en este sorteo.'}</p>` : ''}
  </section>`;
}

// ================================================================ Vista: HOY
function estadoSorteo(s, fecha, ctx = CTX_MAIN) {
  const r = resDe(fecha, s.id, ctx);
  if (r) return { tipo: 'hecho', r };
  const min = L.minutosPara(fecha, s.hora);
  return min > 0 ? { tipo: 'futuro', min } : { tipo: 'esperando', min };
}

function seleccionPorDefecto() {
  const act = cadenaHoy();
  if (!act.length) return null;
  const f = state.fecha;
  // Un resultado de Papa que no llegó no detiene la selección: no afecta a los demás
  const sinRes = act.filter((s) => !resDe(f, s.id, ctxHoy(s)) && !(s.soloRecibe && L.minutosPara(f, s.hora) <= 0));
  if (f === L.hoyISO()) {
    return sinRes.find((s) => L.minutosPara(f, s.hora) > -180) || sinRes[0] || act[act.length - 1];
  }
  return sinRes[0] || act[0];
}

function renderHoy() {
  const act = cadenaHoy();
  if (!activos().length) {
    return `<div class="empty" style="margin-top:30px">${I('info')}<strong>No hay sorteos activos</strong>
      <p>Agrega los sorteos que juegan en Ajustes.</p><button class="btn btn-primary" data-nav="ajustes">Ir a Ajustes</button></div>`;
  }
  if (!state.selId || !act.some((s) => s.id === state.selId)) state.selId = seleccionPorDefecto()?.id;
  const sel = act.find((s) => s.id === state.selId);
  const hoy = L.hoyISO();
  const prox = state.fecha === hoy ? act.find((s) => !resDe(hoy, s.id, ctxHoy(s)) && L.minutosPara(hoy, s.hora) > 0) : null;

  return `
    ${renderDayBar()}
    ${renderPendientes()}
    ${renderInterruptor()}
    ${!hayJaladeras() ? `<div class="alert">${I('upload')}<div class="alert-text"><strong>Falta cargar la lista de jaladeras</strong>
      <span class="muted">Importa tu Excel para ver los números probables.</span></div>
      <button class="btn btn-primary" data-act="importar">${I('upload')} Importar Excel</button></div>` : ''}
    <section class="chains">${renderCadena(prox?.id)}</section>
    ${sel ? renderDetalle(sel, ctxHoy(sel)) : ''}`;
}

function renderDayBar() {
  const f = state.fecha, hoy = L.hoyISO();
  return `<section class="daybar">
    <button class="icon-btn" data-act="dia" data-d="-1" aria-label="Día anterior">${I('left')}</button>
    <div class="day-center" data-act="calendario" role="button" tabindex="0" aria-label="Elegir fecha">
      ${I('cal', 'cal')}
      <span class="txt"><span class="day-rel">${L.relDia(f) || 'Fecha'}</span><span class="day-label">${L.fmtFecha(f, true)}</span></span>
      <input type="date" id="fechaInput" value="${f}" max="${L.addDias(hoy, 1)}" tabindex="-1">
    </div>
    <button class="icon-btn" data-act="dia" data-d="1" aria-label="Día siguiente" ${f >= L.addDias(hoy, 1) ? 'disabled' : ''}>${I('right')}</button>
    ${f !== hoy ? `<button class="btn" data-act="irHoy">Hoy</button>` : ''}
  </section>`;
}

/** Nombre corto del país para las etiquetas. */
const CORTOS = { 'Costa Rica': 'CR', Nicaragua: 'Nica', Honduras: 'HN', 'El Salvador': 'SV', 'Papa Caliente': 'Papa' };
const corto = (pais) => CORTOS[pais] || pais;

/** Páginas donde se puede ver cada resultado cuando la carga automática no lo trae. */
const PAGINAS = {
  'Papa Caliente': [['LoteriasCostaRica', 'https://loteriascostarica.com/'], ['ResultadosLoterias', 'https://resultadosloterias.net/resultados-loteria-la-papa/']],
  'Costa Rica': [['JPS', 'https://www.jps.go.cr/resultados/nuevos-tiempos-reventados']],
  Nicaragua: [['LotteryFool', 'https://www.lotteryfool.com/result/nicaragua-loto-diaria'], ['TiemposHoy', 'https://tiemposhoy.com/']],
  Honduras: [['Bolita Sabia', 'https://bolitasabia.com/']],
  'El Salvador': [['Loto El Salvador', 'https://loto.sv/']],
};
const enlacesDe = (pais) => (PAGINAS[pais] || []).map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`).join(' o ');

// ---------------------------------------------------------------- Resultados pendientes
const DIAS_PENDIENTES = 7;
const ctxDeSorteo = (s) => { const cod = Object.keys(L.REGION).find((c) => L.REGION[c].nombre === s.pais && s.id.startsWith(`${c}-`)); return cod ? ctxRegion(cod) : CTX_MAIN; };
const clavePend = (p) => `${p.fecha}|${p.sorteo.id}`;
/** Los que se marcaron como "no se jugó" en este equipo. */
const pendOcultos = () => { try { const a = JSON.parse(pref.get('pendOcultos') || '[]'); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); } };
/** Sorteos sin resultado de todos los países. `todos`: también los de hace más de una semana y los ocultos. */
function pendientes(todos = false) {
  const hoy = L.hoyISO(), semana = L.addDias(hoy, 1 - DIAS_PENDIENTES), ocultos = pendOcultos();
  const de = (ctx, sorteos) => {
    const ini = new Map();
    for (const r of ctx.resultados) if (!ini.has(r.sorteo_id) || r.fecha < ini.get(r.sorteo_id)) ini.set(r.sorteo_id, r.fecha);
    const primera = [...ini.values()].sort()[0];
    if (!primera) return [];
    return L.sorteosPendientes(sorteos, ctx.resIdx, { desde: todos ? primera : semana, hasta: hoy, inicio: (s) => ini.get(s.id) });
  };
  return [CTX_MAIN, ...Object.keys(L.REGION).map((c) => ctxRegion(c)).filter(Boolean)].flatMap((ctx) => de(ctx, ctx.sorteos))
    .filter((p) => todos || !ocultos.has(clavePend(p)))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.sorteo.hora.localeCompare(b.sorteo.hora) || a.sorteo.pais.localeCompare(b.sorteo.pais));
}
/** Aviso con los sorteos de la última semana que no tienen resultado (en Hoy y en Otros). */
function renderPendientes() {
  const lista = pendientes();
  if (!lista.length) return '';
  const txt = lista.slice(0, 3).map((p) => `${esc(corto(p.sorteo.pais))} ${L.fmtHora(p.sorteo.hora)} (${(L.relDia(p.fecha) || L.fmtFecha(p.fecha)).toLowerCase()})`).join(', ');
  return `<div class="alert pend">${I('clock')}<div class="alert-text"><strong>${lista.length === 1 ? 'Falta 1 resultado' : `Faltan ${lista.length} resultados`}</strong>
    <span class="muted">${txt}${lista.length > 3 ? ` y ${lista.length - 3} más` : ''}</span></div>
    <button class="btn btn-primary" data-act="pendientes">${I('edit')} Registrar</button></div>`;
}
/** Ventana para registrar varios resultados de una vez. */
function modalPendientes() {
  let todos = false;
  const escrito = new Map(); // lo que se va escribiendo, para no perderlo al redibujar
  const m = modal('<form class="modal-form pend-form"></form>', { wide: true });
  const form = $('.pend-form', m.el);
  const pintar = () => {
    const lista = pendientes(todos), ocultos = pendOcultos(), otros = pendientes(true).length - pendientes().length;
    if (!lista.length && !otros) { m.cerrar(); return; }
    const paises = [...new Set(lista.map((p) => p.sorteo.pais))];
    const dias = [...new Set(lista.map((p) => p.fecha))];
    form.innerHTML = `<div><h3>Resultados pendientes</h3><p class="muted">Escribe los que sepas y deja vacíos los demás. La app los sigue buscando sola.</p></div>
      ${lista.length ? `<ul class="pend-links">${paises.map((p) => `<li><b>${esc(corto(p))}:</b> ${enlacesDe(p) || 'sin página conocida'}</li>`).join('')}</ul>
      <div class="pend-lista">${dias.map((f) => `<fieldset><legend>${L.relDia(f) ? `${L.relDia(f)} · ` : ''}${L.fmtFecha(f, true)}</legend>
        ${lista.filter((p) => p.fecha === f).map((p) => {
          const k = clavePend(p), nom = `${p.sorteo.pais} ${L.fmtHora(p.sorteo.hora)}`, oc = ocultos.has(k);
          return `<div class="pend-fila" style="--c:${p.sorteo.color}"><i></i><label for="p-${esc(k)}"><b>${esc(p.sorteo.pais)}</b> ${L.fmtHora(p.sorteo.hora)}</label>
            <button type="button" class="btn btn-ghost btn-sm" data-ocultar="${esc(k)}" aria-label="${oc ? 'Volver a avisar de' : 'No se jugó'} ${esc(nom)}">${oc ? 'Volver a avisar' : 'No se jugó'}</button>
            <input id="p-${esc(k)}" data-k="${esc(k)}" class="num-input" inputmode="numeric" maxlength="2" placeholder="00" autocomplete="off" value="${esc(escrito.get(k) || '')}"></div>`;
        }).join('')}</fieldset>`).join('')}</div>` : '<p class="muted">No falta ninguno de esta semana.</p>'}
      ${otros ? `<label class="check"><input type="checkbox" id="pendTodos" ${todos ? 'checked' : ''}> Ver también los más viejos y los marcados "No se jugó" (${otros})</label>` : ''}
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cerrar</button>
        <button class="btn btn-primary" type="submit">${I('check')} <span></span></button></div>`;
    $('[data-close]', form).addEventListener('click', m.cerrar);
    contar();
  };
  const contar = () => {
    const n = [...escrito.values()].filter(Boolean).length, b = $('[type=submit]', form);
    b.disabled = !n; $('span', b).textContent = n > 1 ? `Guardar ${n}` : 'Guardar';
  };
  form.addEventListener('input', (e) => {
    const i = e.target;
    if (i.id === 'pendTodos') { todos = i.checked; pintar(); return; }
    i.value = i.value.replace(/\D/g, '').slice(0, 2);
    escrito.set(i.dataset.k, i.value); contar();
    if (i.value.length === 2) { const c = $$('.num-input', form); c.slice(c.indexOf(i) + 1).find((x) => !x.value)?.focus(); }
  });
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ocultar]');
    if (!b) return;
    const s = pendOcultos(), k = b.dataset.ocultar;
    if (!s.delete(k)) { s.add(k); escrito.delete(k); }
    pref.set('pendOcultos', JSON.stringify([...s])); pintar(); render();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const lote = pendientes(true).filter((p) => escrito.get(clavePend(p))).map((p) => ({ ...p, numero: L.normNum(escrito.get(clavePend(p))) })).reverse();
    const btn = $('[type=submit]', form);
    if (!lote.length || btn.disabled) return;
    btn.disabled = true;
    try {
      const r = await guardarLote(lote);
      for (const x of lote) if (x.listo) escrito.delete(clavePend(x));
      if (r !== CANCEL && !r.error) { m.cerrar(); return; }
      if (r.error) toast(r.error, 'error');
      pintar();
    } catch (er) { toast(er.message, 'error'); contar(); }
  });
  pintar();
}
/**
 * Guarda varios resultados con un solo PIN. Antes vuelve a leer los datos: lo que ya se registró mientras tanto no se cambia.
 * Marca `listo` en cada uno que quedó resuelto; devuelve CANCEL, o { error } si algo quedó sin guardar.
 */
async function guardarLote(lote) {
  await recargar();
  if (state.error) return { error: `No se guardó nada: ${state.error}` };
  const distintos = [];
  for (const x of lote) {
    const ya = resDe(x.fecha, x.sorteo.id, ctxDeSorteo(x.sorteo));
    if (!ya) continue;
    x.listo = true;
    if (ya.numero !== x.numero) distintos.push(`${corto(x.sorteo.pais)} ${L.fmtHora(x.sorteo.hora)}: ya tenía el ${ya.numero}`);
  }
  if (distintos.length) toast(`No se cambió ${distintos.join(', ')}. Si está mal, corrígelo en su sorteo.`, 'error');
  const nuevos = lote.filter((x) => !x.listo);
  if (!nuevos.length) { if (!distintos.length) toast('Ya estaban registrados', 'ok'); return {}; }
  let error = null;
  const r = await conPin(async (pin) => {
    for (const x of nuevos) {
      if (x.listo) continue;
      const ctx = ctxDeSorteo(x.sorteo);
      if (ctx.tipo === 'region') await store.guardarResultadoRegion(pin, { pais: ctx.cod, hora: x.sorteo.hora, fecha: x.fecha, numero: x.numero });
      else await store.guardarResultado(pin, { sorteo_id: x.sorteo.id, fecha: x.fecha, numero: x.numero, autor: null });
      x.listo = true;
    }
  }).catch((e) => { error = e.message; });
  const hechos = nuevos.filter((x) => x.listo);
  if (hechos.length) {
    await recargar();
    const pegados = hechos.filter((x) => { const c = ctxDeSorteo(x.sorteo), re = resDe(x.fecha, x.sorteo.id, c); return re && c.ev.get(re.id)?.acierto; });
    const base = hechos.length === 1 ? 'Guardado 1 resultado' : `Guardados ${hechos.length} resultados`;
    if (pegados.length) { celebrar(); toast(`${base}. ¡${pegados.length === 1 ? 'Pegó' : 'Pegaron'} ${pegados.map((x) => x.numero).join(', ')}!`, 'win'); } else toast(base, 'ok');
  }
  if (error) return { error: `Faltó guardar ${nuevos.length - hechos.length}: ${error}` };
  return r === CANCEL ? CANCEL : {};
}

const NOTA_PAPA = 'Papa Caliente usa las jaladeras de los sorteos anteriores del día (Nicaragua, Costa Rica y la misma Papa). Sus resultados <b>no cuentan</b> para los demás sorteos.';
/** Aviso con enlaces cuando falta un resultado de Papa Caliente en la fecha elegida. */
function avisoPapa() {
  const ctx = ctxRegion('PC'), f = state.fecha;
  if (!ctx?.sorteos.some((s) => L.juegaEn(s, f) && !resDe(f, s.id, ctx) && L.minutosPara(f, s.hora) < -20)) return '';
  return `<p class="chain-nota falta">${I('alert')}<span><b>Falta un resultado de Papa Caliente.</b> La app lo sigue buscando, pero estas páginas a veces no le responden.
    Puedes verlo en ${enlacesDe('Papa Caliente')} y registrarlo aquí abajo.</span></p>`;
}

/** Una sola cadena con todos los sorteos del día en orden de hora. */
function renderCadena(proxId) {
  const f = state.fecha;
  const cad = cadenaHoy();
  const hechos = cad.filter((s) => resDe(f, s.id, ctxHoy(s))).length;
  const selPapa = cad.some((s) => s.soloRecibe && s.id === state.selId);
  const paises = [...new Map(cad.map((s) => [s.pais, s.color])).entries()];
  return `<div class="chain">
    <div class="chain-head"><h3>Cadena del día</h3>
      <span class="chain-paises">${paises.map(([p, c]) => `<span><i style="background:${c}"></i>${esc(p)}</span>`).join('')}</span>
      <span class="chain-meta">${hechos} de ${cad.length} registrados</span>${botonCompartir('resultados')}</div>
    <div class="chain-track" style="--n:${cad.length}">${cad.map((s) => renderPill(s, s.id === proxId, ctxHoy(s))).join('')}</div>
    ${selPapa ? `<p class="chain-nota">${I('info')}<span>${NOTA_PAPA}</span></p>${avisoPapa()}` : ''}
    ${renderInformativos()}
  </div>`;
}

/** Honduras y El Salvador dentro de la cadena de Hoy: solo para verlos, no entran en ningún cálculo. */
function renderInformativos() {
  const f = state.fecha;
  const items = ['HN', 'SV'].map((cod) => ctxRegion(cod)).filter(Boolean).flatMap((ctx) => ctx.sorteos.filter((s) => L.juegaEn(s, f)).map((s) => ({ s, ctx })))
    .sort((a, b) => a.s.hora.localeCompare(b.s.hora));
  if (!items.length) return '';
  return `<div class="info-reg">
    <div class="ir-head"><b>Honduras y El Salvador</b><span class="badge">Solo informativo</span><small>No cuentan para Nicaragua, Costa Rica ni Papa.</small></div>
    <div class="ir-track" style="--n:${items.length}">${items.map(({ s, ctx }) => {
      const st = estadoSorteo(s, f, ctx);
      const txt = st.r ? '' : st.tipo === 'futuro' ? (f === L.hoyISO() ? `en ${L.fmtFalta(st.min)}` : 'Programado') : 'Sin resultado';
      return `<button class="ir" style="--c:${s.color}" data-act="verRegion" data-v="${ctx.cod}" data-id="${s.id}" aria-label="${esc(s.pais)} ${L.fmtHora(s.hora)}: ${st.r ? st.r.numero : txt}. Ver en Otros">
        ${st.r ? ball(st.r.numero, 'sm') : ballVacia('sm')}
        <span class="ir-txt"><span class="pill-pais"><i></i>${esc(corto(s.pais))}</span><b>${L.fmtHora(s.hora)}</b>${txt ? `<small>${txt}</small>` : ''}</span></button>`;
    }).join('')}</div>
  </div>`;
}

const esMovil = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const botonCompartir = (que) => `<button class="btn btn-sm btn-wa" data-act="compartir" data-v="${que}">${I('share')} Compartir ${que === 'pronostico' ? 'pronóstico' : 'resultados'}</button>`;

/** Texto para WhatsApp de lo que se está viendo (Hoy u Otros). `jal`: id de una jaladera o 'todas'. */
function textoCompartir({ que, jal, completa, enlace }) {
  const f = state.fecha, region = state.view === 'region';
  const listas = jal === 'todas' ? state.listas : [listaPorId(jal)].filter(Boolean);
  const link = enlace ? location.origin + location.pathname : '';
  const deRegion = ctxRegion();
  const cadena = region ? deRegion.sorteos.filter((s) => L.juegaEn(s, f)) : cadenaHoy();
  const ctxDe = (s) => (region ? deRegion : ctxHoy(s));
  if (que === 'pronostico') {
    const s = cadena.find((x) => x.id === (region ? state.region.sel[deRegion.cod] : state.selId));
    if (!s) return '';
    const ctx = ctxDe(s), grupos = L.fuentesDe(s, f, ctx.cadena ?? ctx.sorteos, ctx.resIdx);
    return W.textoPronostico({
      sorteo: s, fecha: f, res: resDe(f, s.id, ctx), grupos, completa, enlace: link,
      listas: listas.map((l) => {
        const p = L.pronostico(grupos, l.datos);
        return { nombre: l.nombre, p, pe: p.top ? L.pronosticoEstadistico(p, ctx.modelo(f, l.id), s.pais, f) : null };
      }),
    });
  }
  const fila = (s, ctx, conAciertos = true) => {
    const res = resDe(f, s.id, ctx);
    return { sorteo: s, res, futuro: L.minutosPara(f, s.hora) > 0,
      aciertos: res && conAciertos ? listas.filter((l) => ctx.evs.get(l.id)?.get(res.id)?.acierto).map((l) => l.nombre) : [] };
  };
  return W.textoResultados({
    titulo: region ? `Resultados de ${L.REGION[deRegion.cod].nombre}` : 'Resultados del día',
    fecha: f, enlace: link, jaladeras: listas.map((l) => l.nombre), filas: cadena.map((s) => fila(s, ctxDe(s))),
    informativos: region ? [] : ['HN', 'SV'].map((c) => ctxRegion(c)).filter(Boolean)
      .flatMap((ctx) => ctx.sorteos.filter((s) => L.juegaEn(s, f)).map((s) => fila(s, ctx, false)))
      .sort((a, b) => a.sorteo.hora.localeCompare(b.sorteo.hora)),
  });
}

/** Ventana para escoger qué compartir, ver el mensaje y abrir WhatsApp o copiarlo. */
function modalCompartir(que) {
  const op = { que, jal: state.jalId, completa: false, enlace: true };
  const seg = (k, titulo, ops) => `<div class="seg wa-seg" role="group" aria-label="${titulo}">${ops.map(([v, t]) => `<button type="button" data-k="${k}" data-v="${v}">${esc(t)}</button>`).join('')}</div>`;
  const varias = state.listas.length > 1;
  const m = modal(`<div class="modal-form wa">
    <h3>Compartir por WhatsApp</h3>
    ${seg('que', 'Qué compartir', [['pronostico', 'Pronóstico'], ['resultados', 'Resultados del día']])}
    ${varias ? `<div class="wa-jal"><span class="eyebrow">Jaladera</span>${seg('jal', 'Jaladera', [...state.listas.map((l) => [l.id, l.nombre]), ['todas', state.listas.length === 2 ? 'Las dos' : 'Todas']])}</div>` : ''}
    <div class="wa-previa" tabindex="0" aria-label="Vista previa del mensaje" aria-live="polite"></div>
    <label class="check" data-solo="pronostico"><input type="checkbox" data-k="completa"> Incluir la lista completa de números</label>
    <label class="check"><input type="checkbox" data-k="enlace" checked> Incluir el enlace de la app</label>
    <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button>
      <button class="btn" data-copiar>${I('copy')} Copiar</button>
      <a class="btn btn-wa-solid" target="_blank" rel="noopener">${I('share')} Abrir WhatsApp</a></div>
    <p class="hint">Se abre con el mensaje escrito; tú escoges el chat y lo envías.</p></div>`);
  const previa = $('.wa-previa', m.el), abrir = $('.btn-wa-solid', m.el), copiar = $('[data-copiar]', m.el);
  let texto = '';
  const pintar = () => {
    texto = textoCompartir(op);
    $$('.wa-seg button', m.el).forEach((b) => { const on = String(op[b.dataset.k]) === b.dataset.v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('[data-solo]', m.el).hidden = op.que !== 'pronostico';
    previa.innerHTML = texto ? esc(texto).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(^|\n)_([^_\n]+)_/g, '$1<i>$2</i>')
      : `<span class="muted">${op.que === 'pronostico' ? 'Este sorteo todavía no tiene pronóstico: faltan los resultados anteriores.' : 'Todavía no hay resultados en esta fecha.'}</span>`;
    copiar.disabled = !texto;
    if (texto) abrir.href = W.urlWhatsApp(texto, esMovil()); else abrir.removeAttribute('href');
    abrir.classList.toggle('off', !texto); abrir.setAttribute('aria-disabled', !texto);
  };
  $$('.wa-seg button', m.el).forEach((b) => b.addEventListener('click', () => {
    op[b.dataset.k] = b.dataset.k === 'jal' && b.dataset.v !== 'todas' ? Number(b.dataset.v) : b.dataset.v; pintar();
  }));
  $$('input[data-k]', m.el).forEach((c) => c.addEventListener('change', () => { op[c.dataset.k] = c.checked; pintar(); }));
  copiar.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(texto); toast('Mensaje copiado: pégalo en el chat', 'ok'); }
    catch { toast('No se pudo copiar', 'error'); }
  });
  pintar();
}

function renderPill(s, esProx, ctx = CTX_MAIN) {
  const f = state.fecha;
  const st = estadoSorteo(s, f, ctx);
  const ev = st.r ? ctx.ev.get(st.r.id) : null;
  const cls = ['pill', st.tipo];
  if (s.id === ctx.selId) cls.push('sel');
  if (esProx) cls.push('prox');
  if (ev?.acierto) cls.push('hit');
  let txt;
  if (st.tipo === 'hecho') txt = ev?.acierto ? `${I('check')} Acierto` : ev ? 'Sin acierto' : 'Registrado';
  else if (st.tipo === 'futuro') txt = f === L.hoyISO() ? `${I('clock')} en ${L.fmtFalta(st.min)}` : 'Programado';
  else txt = 'Por registrar';
  return `<button class="${cls.join(' ')}" style="--c:${s.color}" data-act="${ctx.actSel}" data-id="${s.id}" aria-pressed="${s.id === ctx.selId}">
    ${ev?.acierto ? `<span class="hit-mark">${I('check')}</span>` : ''}
    <span class="pill-pais"><i></i>${esc(corto(s.pais))}</span>
    <span class="pill-time">${L.fmtHora(s.hora)}</span>
    ${st.r ? ball(st.r.numero, 'md') : ballVacia('md')}
    ${s.nombre ? `<span class="pill-name">${esc(s.nombre)}</span>` : ''}
    <span class="pill-state">${txt}</span>
  </button>`;
}

function renderDetalle(s, ctx = CTX_MAIN) {
  const f = state.fecha;
  const grupos = L.fuentesDe(s, f, ctx.cadena ?? ctx.sorteos, ctx.resIdx);
  const p = L.pronostico(grupos, state.jal);
  const pe = p.conLista ? L.pronosticoEstadistico(p, ctx.modelo(f), s.pais, f) : null;
  const r = resDe(f, s.id, ctx);
  const st = estadoSorteo(s, f, ctx);
  let estado;
  if (st.tipo === 'hecho') estado = `${I('check')} Ya jugó`;
  else if (st.tipo === 'futuro') estado = f === L.hoyISO() ? `${I('clock')} Juega en ${L.fmtFalta(st.min)}` : `${I('clock')} Programado`;
  else estado = `${I('clock')} Ya jugó · falta registrar el resultado`;

  return `<section class="detail" style="--c:${s.color}">
    <header class="detail-head">
      <div class="detail-title">
        <span class="eyebrow">Pronóstico para</span>
        <h2>${esc(s.pais)} <span class="accent">${L.fmtHora(s.hora)}</span></h2>
        <div class="status-line"><span>${L.fmtFecha(f, true)}</span><span class="dot-sep"></span><span class="row" style="gap:6px">${estado}</span></div>
        ${pe ? botonCompartir('pronostico') : ''}
      </div>
      ${renderResultado(s, r, p, ctx)}
    </header>
    <div class="detail-body">
      <div class="panel">
        <div class="panel-head"><h3>Sorteos anteriores y su jaladera</h3><span class="hint">Toca un número para ver en qué listas aparece</span></div>
        ${grupos.map((g) => renderGrupo(g, p, r)).join('')}
      </div>
      <aside class="panel picks">${renderPicks(p, r, pe, f, ctx)}</aside>
    </div>
    ${renderPorJaladera(s, ctx, grupos, r)}
  </section>`;
}

function renderResultado(s, r, p, ctx = CTX_MAIN) {
  const f = state.fecha;
  if (r && !state.editando) {
    const c = p.map.get(r.numero);
    const badge = !p.conLista ? '' : c
      ? `<span class="badge ok">${I('check')} Estaba en la lista${c.count >= 2 ? ` ×${c.count}` : ''}</span>`
      : `<span class="badge no">${I('x')} No estaba en la lista</span>`;
    return `<div class="result-box ${c ? 'is-hit' : ''}">
      ${ball(r.numero, 'lg', 'pop')}
      <div class="result-meta">
        <span class="eyebrow">Resultado</span>
        ${badge}
        ${origen(r) ? `<small>${esc(origen(r))}</small>` : ''}
        <div class="row">
          <button class="btn btn-ghost btn-sm" data-act="editarRes">${I('edit')} Cambiar</button>
          <button class="btn btn-ghost btn-sm danger" data-act="${ctx.actBorrar}" data-id="${r.id}">${I('trash')} Borrar</button>
        </div>
      </div>
    </div>`;
  }
  if (f > L.hoyISO()) return `<div class="result-box"><div class="result-meta"><span class="eyebrow">Resultado</span><span class="muted">Este sorteo aún no se juega</span></div></div>`;
  return `<form class="result-form" data-form="${ctx.form}" data-id="${s.id}">
    <label class="eyebrow" for="numInput">${r ? 'Corregir el número' : '¿Qué número salió?'}</label>
    <div class="row">
      <input id="numInput" class="num-input" inputmode="numeric" maxlength="2" placeholder="00" autocomplete="off" value="${r ? r.numero : ''}" aria-label="Número ganador">
      <button class="btn btn-primary" type="submit">${I('check')} Guardar</button>
      ${state.editando ? `<button class="btn btn-ghost" type="button" data-act="cancelarEdicion">Cancelar</button>` : ''}
    </div>
  </form>`;
}

function chip(n, p, r, prob) {
  const c = p.map.get(n);
  const cls = ['chip'];
  if (c && c.count >= 2) cls.push('rep');
  if (r && r.numero === n) cls.push('hit');
  if (state.hl === n) cls.push('hl');
  return `<button class="${cls.join(' ')}" data-act="hl" data-n="${n}"${prob ? ` data-tip="<b>${n}</b> · ${fmtPct(prob)}${c ? `<br>${esc(L.nombreCeldaJal(L.celdaJal(c)))}` : ''}"` : ''}>${n}${c && c.count >= 2 ? `<sup>×${c.count}</sup>` : ''}</button>`;
}

function renderGrupo(g, p, r) {
  const items = g.items.map((it) => {
    if (!it.res) {
      return `<div class="src src-pending"><div class="src-id"><span class="src-time">${esc(corto(it.sorteo.pais))} ${L.fmtHora(it.sorteo.hora)}</span>${ballVacia('sm')}</div>
        <div class="src-body muted">Aún no se registra este resultado.</div></div>`;
    }
    const lista = state.jal[it.res.numero] || [];
    return `<div class="src"><div class="src-id"><span class="src-time">${esc(corto(it.sorteo.pais))} ${L.fmtHora(it.sorteo.hora)}</span>${ball(it.res.numero, 'sm', '', `--c:${it.sorteo.color}`)}</div>
      <div class="src-body">
        <div class="src-label">Jaladera del <b>${it.res.numero}</b> · ${lista.length} números</div>
        ${lista.length ? `<div class="chips">${lista.map((n) => chip(n, p, r)).join('')}</div>`
          : `<span class="muted">${hayJaladeras() ? 'Este número no tiene lista cargada.' : 'Importa la lista para ver su jaladera.'}</span>`}
      </div></div>`;
  }).join('');
  return `<div class="day-group">
    <div class="day-group-head"><span class="tag">${g.rel === 'mismo' ? 'Mismo día' : 'Día anterior'}</span><strong>${L.fmtFecha(g.fecha)}</strong></div>
    ${items}
  </div>`;
}

function renderPicks(p, r, pe, f, ctx = CTX_MAIN) {
  if (!hayJaladeras()) {
    return `<div class="empty">${I('upload')}<strong>Sin lista de jaladeras</strong><p>Importa tu Excel para ver el pronóstico.</p>
      <button class="btn btn-primary" data-act="importar">Importar Excel</button></div>`;
  }
  if (!p.fuentes.length) {
    return `<div class="empty">${I('clock')}<strong>Esperando resultados</strong><p>Registra los sorteos anteriores para calcular el pronóstico.</p></div>`;
  }
  if (!p.top) {
    return `<div class="empty">${I('info')}<strong>Sin números para sugerir</strong><p>Los números anteriores no tienen jaladera cargada.</p></div>`;
  }
  const top = pe.top;
  const m = ctx.modelo(f);
  const celda = L.celdaJal(top);
  const enListas = top.de.map((fi) => {
    const fu = p.fuentes[fi];
    return `<b>${fu.numero}</b> (puesto ${fu.lista.indexOf(top.numero) + 1} de ${fu.lista.length})`;
  });
  const datoJal = m.jal[celda], datoRec = m.rec[L.celdaRec(top.recientes)];
  const razon = (texto, ef, dato) => `<li><span>${texto}</span><b class="${ef > 1.02 ? 'up' : ef < 0.98 ? 'down' : ''}"
    data-tip="${dato ? `Con los datos del grupo: salieron <b>${dato.salidas}</b> números así cuando el azar esperaba <b>${dato.esperadas.toFixed(1)}</b>` : 'Sin datos todavía'}">${fmtEf(ef)}</b></li>`;
  const siguen = pe.ranking.slice(1, 6);
  const nRep = pe.ranking.filter((c) => c.count >= 2).length;
  return `
    <div class="top-pick">
      <span class="eyebrow">El más probable</span>
      ${ball(top.numero, 'xl', 'gold pop')}
      <p>Probabilidad estimada <b>${fmtPct(top.prob)}</b> · el azar da 1%</p>
      <ul class="razones">
        <li class="fuente"><span>En la jaladera del ${enListas.join(' y del ')}</span></li>
        ${razon(L.nombreCeldaJal(celda), top.fJal, datoJal)}
        ${razon(L.nombreCeldaRec(L.celdaRec(top.recientes)).replace('30 días', `30 días en ${esc(pe.pais)}`), top.fRec, datoRec)}
      </ul>
      ${Math.abs(top.fJal - 1) < 0.005 && Math.abs(top.fRec - 1) < 0.005
        ? `<p class="desempate">Los datos todavía no muestran ventaja medible: gana por estar en ${top.count >= 2 ? `<b>${top.count} jaladeras</b>` : 'la jaladera'} y lo más arriba posible.</p>` : ''}
      ${p.pendientes ? `<p class="warn" style="margin-top:6px">Faltan ${p.pendientes} resultado${p.pendientes > 1 ? 's' : ''} anterior${p.pendientes > 1 ? 'es' : ''}: el pronóstico puede cambiar.</p>` : ''}
      ${siguen.length ? `<div class="also"><span class="eyebrow">Le siguen</span>
        <div class="row">${siguen.map((c) => `<span class="sig" data-tip="<b>${c.numero}</b> · ${fmtPct(c.prob)}<br>${esc(L.nombreCeldaJal(L.celdaJal(c)))}">${ball(c.numero, 'sm', 'gold')}<small>${fmtPct(c.prob)}</small></span>`).join('')}</div></div>` : ''}
    </div>
    <div class="cobertura">
      <div><span>La jaladera unida cubre</span><b>${fmtPct(pe.probLista)}</b><small>de probabilidad estimada · el azar daría ${fmtPct(pe.azarLista)} con ${p.ranking.length} números</small></div>
    </div>
    <div class="panel-head"><h3>Jaladera unida · ${p.ranking.length} números</h3>${nRep ? `<span class="hint">${nRep} se repiten</span>` : ''}</div>
    <p class="hint" style="margin:-8px 0 10px">Ordenada de más a menos probable.</p>
    <div class="chips">${pe.ranking.map((c) => chip(c.numero, p, r, c.prob)).join('')}</div>
    <div class="legend">
      <span><i class="rep"></i> Se repite (×2 = en 2 listas)</span>
      ${r ? '<span><i class="hit"></i> Número que salió</span>' : ''}
    </div>
    <p class="modelo-nota">${I('info')}<span>Modelo aprendido con <b>${m.nJal}</b> sorteos con jaladera y <b>${m.nRec}</b> para la frecuencia reciente. Un efecto solo se usa si los datos lo confirman; si no, vale ×1. Ningún modelo predice un sorteo al azar: es una guía para escoger.</span></p>`;
}

// ================================================================ Vista: HISTORIAL
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
function renderHistorial() {
  const mes = state.histMes;
  const [y, m] = mes.split('-').map(Number);
  const hoy = L.hoyISO();
  const mesActual = hoy.slice(0, 7);
  const ultimo = mes === mesActual ? Number(hoy.slice(8)) : new Date(y, m, 0).getDate();
  const dias = [];
  for (let d = ultimo; d >= 1; d--) dias.push(`${mes}-${L.pad2(d)}`);
  const paises = L.paisesActivos(state.sorteos);
  const cadenas = paises.map((p) => activos().filter((s) => s.pais === p));

  const delMes = state.resultados.filter((r) => r.fecha.startsWith(mes) && sorteoPorId(r.sorteo_id)?.activo);
  const evs = delMes.map((r) => state.ev.get(r.id)).filter(Boolean);
  const ac = evs.filter((e) => e.acierto).length;

  const cell = (d, s, first) => {
    const r = resDe(d, s.id);
    const g = first ? ' class="g-start"' : '';
    if (!r && !L.juegaEn(s, d)) return `<td${g}><span class="hcell sin" data-tip="Ese día no hubo sorteo">—</span></td>`;
    if (!r) return `<td${g}><button class="hcell empty" data-act="irA" data-f="${d}" data-id="${s.id}" aria-label="Registrar ${esc(s.pais)} ${L.fmtHora(s.hora)} del ${d}">·</button></td>`;
    const ev = state.ev.get(r.id);
    const tip = `<b>${r.numero}</b> · ${esc(s.pais)} ${L.fmtHora(s.hora)}<br>${ev ? (ev.acierto ? `Estaba en la lista${ev.count > 1 ? ` (×${ev.count})` : ''}` : 'No estaba en la lista') : 'Sin pronóstico'}${origen(r) ? `<br>${esc(origen(r))}` : ''}`;
    return `<td${g}><button class="hcell ${ev?.acierto ? 'hit' : ''}" data-act="irA" data-f="${d}" data-id="${s.id}" data-tip="${esc(tip)}">
      ${ball(r.numero, 'sm', '', `--c:${s.color}`)}${ev?.acierto ? `<span class="tick">${I('check')}</span>` : ''}</button></td>`;
  };

  return `
    <div class="page-head">
      <div><h1>Historial</h1><p>Toca cualquier casilla para ver su pronóstico o registrar el número.</p></div>
      <div class="month-nav">
        <button class="icon-btn" data-act="mes" data-d="-1" aria-label="Mes anterior">${I('left')}</button>
        <strong>${MESES[m - 1]} ${y}</strong>
        <button class="icon-btn" data-act="mes" data-d="1" aria-label="Mes siguiente" ${mes >= mesActual ? 'disabled' : ''}>${I('right')}</button>
      </div>
    </div>
    ${renderInterruptor(CTX_MAIN, `${mes}-01`, mes === mesActual ? 'de este mes' : `desde ${MESES[m - 1].toLowerCase()}`)}
    <div class="kpis">
      <div class="kpi"><span>Resultados del mes</span><strong>${delMes.length}</strong></div>
      <div class="kpi accent"><span>Aciertos con la jaladera</span><strong>${ac}</strong><small>de ${evs.length} con pronóstico</small></div>
      <div class="kpi"><span>Efectividad</span><strong>${evs.length ? Math.round((ac / evs.length) * 100) : 0}%</strong></div>
    </div>
    ${!dias.length ? '<div class="empty">Este mes aún no empieza.</div>' : `
    <div class="table-wrap"><table class="hist">
      <thead>
        <tr><th rowspan="2" style="text-align:left;padding-left:16px">Fecha</th>
          ${paises.map((p, i) => `<th colspan="${cadenas[i].length}" class="g-start" style="--c:${cadenas[i][0].color}">${esc(p)}</th>`).join('')}</tr>
        <tr>${cadenas.map((cad) => cad.map((s, j) => `<th${j === 0 ? ' class="g-start"' : ''}>${L.fmtHora(s.hora)}</th>`).join('')).join('')}</tr>
      </thead>
      <tbody>
        ${dias.map((d) => `<tr class="${d === hoy ? 'today' : ''}"><th scope="row">${L.fmtFecha(d)}</th>
          ${cadenas.map((cad) => cad.map((s, j) => cell(d, s, j === 0)).join('')).join('')}</tr>`).join('')}
      </tbody>
    </table></div>`}`;
}

// ================================================================ Vista: ESTADÍSTICAS
function renderStats() {
  const hoy = L.hoyISO();
  const rango = state.statsRango;
  const desde = rango ? L.addDias(hoy, -(rango - 1)) : '0000-00-00';
  const act = activos();
  const idsAct = new Set(act.map((s) => s.id));
  const res = state.resultados.filter((r) => r.fecha >= desde && r.fecha <= hoy && idsAct.has(r.sorteo_id));
  const evs = res.map((r) => ({ r, e: state.ev.get(r.id) })).filter((x) => x.e);
  const aciertos = evs.filter((x) => x.e.acierto);
  const fuertes = aciertos.filter((x) => x.e.count >= 2);
  const promLista = evs.length ? evs.reduce((a, x) => a + x.e.total, 0) / evs.length : 0;

  const seg = `<div class="seg" role="group" aria-label="Periodo">
    ${[[30, '30 días'], [90, '90 días'], [0, 'Todo']].map(([v, t]) => `<button class="${rango === v ? 'on' : ''}" data-act="rango" data-v="${v}">${t}</button>`).join('')}
  </div>`;

  if (!res.length) {
    return `<div class="page-head"><div><h1>Estadísticas</h1><p>Cómo le ha ido a la jaladera.</p></div>${seg}</div>
      <div class="empty">${I('chart')}<strong>Todavía no hay resultados en este periodo</strong><p>Registra resultados en la pestaña Hoy y aquí aparecerán los números.</p></div>`;
  }

  // Efectividad por sorteo
  const porSorteo = act.map((s) => {
    const e = evs.filter((x) => x.r.sorteo_id === s.id);
    const a = e.filter((x) => x.e.acierto).length;
    return { s, n: e.length, a, pct: e.length ? a / e.length : 0 };
  });

  // Frecuencia 00-99
  const freq = Array(100).fill(0);
  const ultimo = Array(100).fill(null);
  for (const r of res) { const i = +r.numero; freq[i]++; }
  for (const r of state.resultados) { const i = +r.numero; if (!ultimo[i] || r.fecha > ultimo[i]) ultimo[i] = r.fecha; }
  const max = Math.max(1, ...freq);
  const calientes = freq.map((c, i) => ({ n: L.pad2(i), c, u: ultimo[i] })).filter((x) => x.c > 0)
    .sort((a, b) => b.c - a.c || (b.u || '').localeCompare(a.u || '')).slice(0, 8);
  const diasDesde = (f) => f ? Math.round((L.parseISO(hoy) - L.parseISO(f)) / 86400000) : null;
  const frios = freq.map((c, i) => ({ n: L.pad2(i), d: diasDesde(ultimo[i]) }))
    .sort((a, b) => (b.d ?? 1e9) - (a.d ?? 1e9) || a.n.localeCompare(b.n)).slice(0, 8);

  const recientes = [...aciertos].sort((a, b) => b.r.fecha.localeCompare(a.r.fecha) || b.r.created_at?.localeCompare(a.r.created_at || '') || 0).slice(0, 6);

  return `
    <div class="page-head"><div><h1>Estadísticas</h1><p>Cómo le ha ido a ${state.listas.length > 1 ? esc(laJal(listaPorId(state.jalId))) : 'la jaladera'} ${rango ? `en los últimos ${rango} días` : 'desde el inicio'}.</p></div>${seg}</div>
    ${renderInterruptor(CTX_MAIN, desde, rango ? `en ${rango} días` : 'en todo el historial')}
    ${renderComparacion(CTX_MAIN, desde, rango ? `en los últimos ${rango} días` : 'desde el inicio')}
    <div class="kpis">
      <div class="kpi"><span>Resultados registrados</span><strong>${res.length}</strong></div>
      <div class="kpi accent"><span>Aciertos</span><strong>${aciertos.length}</strong><small>de ${evs.length} con pronóstico</small></div>
      <div class="kpi"><span>Efectividad</span><strong>${evs.length ? Math.round((aciertos.length / evs.length) * 100) : 0}%</strong><small>con listas de ~${Math.round(promLista)} números</small></div>
      <div class="kpi"><span>Aciertos con número repetido</span><strong>${fuertes.length}</strong><small>salió uno que estaba en 2+ listas</small></div>
    </div>
    <div class="stats-grid">
      <div class="card">
        <h3>Efectividad por sorteo</h3>
        <p class="sub">Veces que el número ganador estaba en la lista pronosticada.</p>
        <div class="bars">${porSorteo.map((x) => `
          <div class="bar-row" style="--c:${x.s.color}" data-tip="<b>${esc(x.s.pais)} ${L.fmtHora(x.s.hora)}</b><br>${x.a} aciertos de ${x.n} (${Math.round(x.pct * 100)}%)">
            <span class="lbl"><i></i>${esc(x.s.pais === 'Costa Rica' ? 'CR' : x.s.pais === 'Nicaragua' ? 'Nica' : x.s.pais)} ${L.fmtHora(x.s.hora)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${(x.pct * 100).toFixed(1)}%"></div></div>
            <span class="val"><b>${Math.round(x.pct * 100)}%</b> · ${x.a}/${x.n}</span>
          </div>`).join('')}
        </div>
      </div>
      <div class="card">
        <h3>¿Qué números salen más?</h3>
        <p class="sub">Veces que salió cada número del 00 al 99 en el periodo.</p>
        <div class="heat">${freq.map((c, i) => {
          const pct = c ? Math.round(18 + (c / max) * 82) : 0;
          const n = L.pad2(i);
          return `<button class="heat-cell ${pct > 55 ? 'dark' : ''}" style="--p:${pct}%" data-act="verJal" data-n="${n}"
            data-tip="<b>${n}</b> · salió ${c} ${c === 1 ? 'vez' : 'veces'}${ultimo[i] ? `<br>Última: ${L.fmtFecha(ultimo[i])}` : ''}">${n}</button>`;
        }).join('')}</div>
        <div class="heat-scale"><span>0</span><span class="grad"></span><span>${max} ${max === 1 ? 'vez' : 'veces'}</span></div>
      </div>
      <div class="card">
        <h3>Calientes y fríos</h3>
        <p class="sub">Los que más salen en el periodo y los que llevan más días sin salir.</p>
        <div class="two-col">
          <div><span class="eyebrow" style="display:flex;gap:6px;align-items:center;margin-bottom:6px;color:var(--gold-2)">${I('flame')} Calientes</span>
            <div class="rank-list">${calientes.map((x, i) => `<div class="rank-item"><span class="pos">${i + 1}</span>${ball(x.n, 'sm', 'gold')}<span class="info"><b>${x.c}</b> ${x.c === 1 ? 'vez' : 'veces'}</span></div>`).join('')}</div></div>
          <div><span class="eyebrow" style="display:flex;gap:6px;align-items:center;margin-bottom:6px;color:#7dd3fc">${I('snow')} Fríos</span>
            <div class="rank-list">${frios.map((x, i) => `<div class="rank-item"><span class="pos">${i + 1}</span>${ball(x.n, 'sm', '', '--c:#38bdf8')}<span class="info">${x.d === null ? '<b>Nunca</b> ha salido' : `<b>${x.d}</b> días`}</span></div>`).join('')}</div></div>
        </div>
      </div>
      ${renderCardModelo()}
      <div class="card">
        <h3>Últimos aciertos</h3>
        <p class="sub">Cuando el número ganador estaba en la jaladera.</p>
        ${recientes.length ? `<div class="rank-list hit-list">${recientes.map((x) => {
          const s = sorteoPorId(x.r.sorteo_id);
          return `<div class="rank-item">${ball(x.r.numero, 'sm', '', `--c:${s.color}`)}
            <span class="info"><b>${esc(s.pais)} ${L.fmtHora(s.hora)}</b><br>${L.fmtFecha(x.r.fecha)}${origen(x.r) ? ` · ${esc(origen(x.r))}` : ''}</span>
            ${x.e.count >= 2 ? `<span class="badge gold">×${x.e.count}</span>` : `<span class="badge ok">${I('check')}</span>`}</div>`;
        }).join('')}</div>` : `<div class="empty">${I('target')}<strong>Aún sin aciertos</strong><p>¡Ya caerá!</p></div>`}
      </div>
    </div>`;
}

// ================================================================ Vista: OTROS SORTEOS (Papa Caliente, Honduras y El Salvador)
/** Arma los datos de cada país (al cargar o cuando cambian las jaladeras). */
function procesarRegion() {
  const R = state.region;
  R.datos = new Map();
  if (!R.filas) return;
  for (const cod of Object.keys(L.REGION)) {
    const sorteos = L.sorteosRegion(cod);
    const resultados = L.resultadosRegion(R.filas, cod);
    // Papa Caliente se pronostica dentro de la cadena principal; los demás, solo con sus propios sorteos
    const enPrincipal = L.REGION[cod].soloRecibe;
    const cadena = enPrincipal ? [...state.sorteos, ...sorteos] : sorteos;
    const resIdx = L.indexarResultados(enPrincipal ? [...state.resultados, ...resultados] : resultados);
    const evs = new Map(state.listas.map((l) => [l.id, L.evaluarTodo(cadena, resultados, resIdx, l.datos)]));
    R.datos.set(cod, { sorteos, cadena, resultados, resIdx, evs, modelos: new Map() });
  }
}
/** Contexto de datos de un país de la región (misma forma que CTX_MAIN). */
function ctxRegion(cod = state.region.cod) {
  const d = state.region.datos.get(cod);
  if (!d) return null;
  return {
    tipo: 'region', cod, actSel: 'regSel', form: 'resultadoRegion', actBorrar: 'borrarResRegion',
    sorteos: d.sorteos, cadena: d.cadena, resultados: d.resultados, resIdx: d.resIdx, evs: d.evs, ev: d.evs.get(state.jalId) ?? new Map(), selId: state.region.sel[cod],
    modelo: (f, id = state.jalId) => {
      const k = `${id}|${f}`;
      if (!d.modelos.has(k)) d.modelos.set(k, L.entrenarModelo(d.cadena, d.resultados, d.resIdx, listaPorId(id)?.datos ?? {}, f));
      return d.modelos.get(k);
    },
  };
}
function seleccionDe(ctx) {
  const f = state.fecha;
  const delDia = ctx.sorteos.filter((s) => L.juegaEn(s, f));
  const sinRes = delDia.filter((s) => !resDe(f, s.id, ctx));
  if (f === L.hoyISO()) return sinRes.find((s) => L.minutosPara(f, s.hora) > -180) || sinRes[0] || delDia.at(-1);
  return sinRes[0] || delDia[0];
}
const limpiarSeleccion = () => { state.selId = null; state.region.sel = {}; };

function renderRegion() {
  const R = state.region;
  const head = `<div class="page-head"><div><h1>Otros sorteos</h1>
    <p>Papa Caliente, Honduras y El Salvador: resultados automáticos, los números que más salen y el pronóstico con tu jaladera.</p></div></div>`;
  if (R.soloNube) return head + `<div class="empty">${I('info')}<strong>Disponible solo en modo nube</strong><p>Estos resultados se cargan desde el servidor.</p></div>`;
  if (!R.filas) {
    return head + (R.err ? `<div class="empty">${I('alert')}<strong>No se pudieron cargar los resultados</strong><p>${esc(R.err)}</p><button class="btn btn-primary" data-act="reintentar">Reintentar</button></div>`
      : `<div class="loading"><div class="balls">${ball('1', 'md')}${ball('5', 'md')}${ball('9', 'md')}</div><p>Cargando resultados…</p></div>`);
  }
  const ctx = ctxRegion();
  const paises = Object.values(L.REGION).map((r) => {
    const d = R.datos.get(r.cod);
    const ult = d.resultados.at(-1);
    const on = r.cod === R.cod;
    return `<button class="reg-pais${on ? ' on' : ''}" style="--c:${r.color}" data-act="regPais" data-v="${r.cod}" role="tab" aria-selected="${on}">
      <span class="rp-cod">${r.cod}</span>
      <span class="rp-txt"><b>${r.nombre}</b><small>${r.horas.map((h) => L.fmtHora(h)).join(' · ')}</small></span>
      ${ult ? `<span class="rp-ult" data-tip="Último: ${L.fmtHora(ult.sorteo_id.slice(3))} · ${L.fmtFecha(ult.fecha)}">${ball(ult.numero, 'sm', '', `--c:${r.color}`)}</span>` : ''}
    </button>`;
  }).join('');
  const subs = [['pronostico', 'Pronóstico', 'spark'], ['estadisticas', 'Estadísticas', 'chart'], ['resultados', 'Resultados', 'cal']];
  const u = R.sync;
  const body = { pronostico: renderRegionPronostico, estadisticas: renderRegionStats, resultados: renderRegionResultados }[R.sub](ctx);
  return `${head}
    <div class="reg-paises" role="tablist" aria-label="Lotería">${paises}</div>
    <div class="reg-bar" style="--c:${L.REGION[R.cod].color}">
      <div class="seg" role="group" aria-label="Sección">${subs.map(([v, t, ic]) => `<button class="${R.sub === v ? 'on' : ''}" data-act="regSub" data-v="${v}">${I(ic)}<span>${t}</span></button>`).join('')}</div>
      <span class="reg-sync"><span class="pulse-dot"></span><span>${u ? `Revisado ${haceCuanto(u.created_at)}` : 'Carga automática'}</span>
        <button class="icon-btn icon-btn-sm" data-act="regSync" aria-label="Buscar resultados ahora" data-tip="Buscar resultados ahora" ${R.sincronizando ? 'disabled' : ''}>${I('refresh', R.sincronizando ? 'spin' : '')}</button></span>
    </div>
    ${body}`;
}

function renderRegionPronostico(ctx) {
  const R = state.region;
  const delDia = ctx.sorteos.filter((s) => L.juegaEn(s, state.fecha));
  if (!R.sel[ctx.cod] || !delDia.some((s) => s.id === R.sel[ctx.cod])) R.sel[ctx.cod] = seleccionDe(ctx)?.id;
  ctx.selId = R.sel[ctx.cod];
  const sel = ctx.sorteos.find((s) => s.id === ctx.selId);
  const hoy = L.hoyISO();
  const prox = state.fecha === hoy ? delDia.find((s) => !resDe(hoy, s.id, ctx) && L.minutosPara(hoy, s.hora) > 0) : null;
  const hechos = delDia.filter((s) => resDe(state.fecha, s.id, ctx)).length;
  return `${renderDayBar()}
    ${renderPendientes()}
    ${renderInterruptor(ctx, undefined, `en ${esc(L.REGION[ctx.cod].nombre)}`)}
    ${!hayJaladeras() ? `<div class="alert">${I('upload')}<div class="alert-text"><strong>Falta cargar la lista de jaladeras</strong>
      <span class="muted">Importa tu Excel para ver los números probables.</span></div>
      <button class="btn btn-primary" data-act="importar">${I('upload')} Importar Excel</button></div>` : ''}
    <section class="chains"><div class="chain chain-reg">
      <div class="chain-head"><h3>Cadena de ${esc(L.REGION[ctx.cod].nombre)}</h3>
        <span class="chain-meta">${hechos} de ${delDia.length} registrados</span>${botonCompartir('resultados')}</div>
      <div class="chain-track" style="--n:${delDia.length}">${delDia.map((s) => renderPill(s, s.id === prox?.id, ctx)).join('')}</div>
      <p class="chain-nota">${I('info')}<span>${ctx.cod === 'PC' ? NOTA_PAPA : 'El primer sorteo se pronostica con los del día anterior y los demás con los anteriores del mismo día, usando la jaladera que tengas elegida.'}</span></p>
      ${ctx.cod === 'PC' ? avisoPapa() : ''}
    </div></section>
    ${sel ? renderDetalle(sel, ctx) : ''}`;
}

function renderRegionStats(ctx) {
  const R = state.region, hoy = L.hoyISO(), rango = R.rango;
  const nombre = L.REGION[ctx.cod].nombre;
  const desde = rango ? L.addDias(hoy, -(rango - 1)) : '0000-00-00';
  const res = ctx.resultados.filter((r) => r.fecha >= desde && r.fecha <= hoy);
  const seg = `<div class="seg seg-sm" role="group" aria-label="Periodo">${[[30, '30 días'], [90, '90 días'], [0, 'Todo']].map(([v, t]) =>
    `<button class="${rango === v ? 'on' : ''}" data-act="regRango" data-v="${v}">${t}</button>`).join('')}</div>`;
  if (!res.length) return `<div class="reg-tools">${seg}</div><div class="empty">${I('chart')}<strong>Sin resultados en este periodo</strong></div>`;

  // Frecuencias y atraso (en sorteos) con todo el historial
  const freq = Array(100).fill(0);
  for (const r of res) freq[+r.numero]++;
  const total = ctx.resultados.length, ultIdx = Array(100).fill(-1), ultFecha = Array(100).fill(null);
  ctx.resultados.forEach((r, i) => { ultIdx[+r.numero] = i; ultFecha[+r.numero] = r.fecha; });
  const atraso = ultIdx.map((i) => (i < 0 ? null : total - 1 - i));
  const max = Math.max(1, ...freq);
  const esperado = res.length / 100;
  const orden = freq.map((c, i) => ({ n: L.pad2(i), c, a: atraso[i] })).sort((a, b) => b.c - a.c || (a.a ?? 1e9) - (b.a ?? 1e9) || a.n.localeCompare(b.n));
  const top = orden.slice(0, 10);
  const frios = freq.map((c, i) => ({ n: L.pad2(i), a: atraso[i] })).sort((a, b) => (b.a ?? 1e9) - (a.a ?? 1e9) || a.n.localeCompare(b.n)).slice(0, 8);
  const nunca = freq.filter((c) => c === 0).length;

  // Jaladera
  const evs = res.map((r) => ctx.ev.get(r.id)).filter(Boolean);
  const aciertos = evs.filter((e) => e.acierto).length;
  const promLista = evs.length ? evs.reduce((a, e) => a + e.total, 0) / evs.length : 0;

  // Dígitos
  const term = Array(10).fill(0), dec = Array(10).fill(0);
  for (const r of res) { term[+r.numero[1]]++; dec[+r.numero[0]]++; }
  const tT = L.pruebaDigitos(term), tD = L.pruebaDigitos(dec);
  const azar = tT.p > 0.05 && tD.p > 0.05;
  const pares = res.filter((r) => +r.numero % 2 === 0).length, bajos = res.filter((r) => +r.numero < 50).length;

  // Por horario
  const porHora = ctx.sorteos.map((s) => {
    const c = new Map();
    for (const r of res) if (r.sorteo_id === s.id) c.set(r.numero, (c.get(r.numero) || 0) + 1);
    const n = [...c.values()].reduce((a, b) => a + b, 0);
    return { s, n, top: [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4) };
  });
  const col = L.REGION[ctx.cod].color;
  const vez = (c) => `${c} ${c === 1 ? 'vez' : 'veces'}`;

  return `
    <div class="reg-tools"><p class="muted">${rango ? `Últimos ${rango} días` : 'Todo el historial'} · ${res.length} sorteos desde el ${L.fmtFecha(res[0].fecha)}</p>${seg}</div>
    ${renderComparacion(ctx, desde, rango ? `en los últimos ${rango} días` : 'desde el inicio')}
    <div class="kpis">
      <div class="kpi"><span>Sorteos analizados</span><strong>${res.length}</strong><small>el azar espera ${dec2(esperado)} salidas por número</small></div>
      <div class="kpi accent"><span>El que más sale</span><strong class="kpi-ball">${ball(top[0].n, 'sm', 'gold')} ${vez(top[0].c)}</strong><small>${top[1] ? `le sigue el ${top[1].n} (${vez(top[1].c)})` : ''}</small></div>
      <div class="kpi"><span>El más atrasado</span><strong class="kpi-ball">${ball(frios[0].n, 'sm', '', '--c:#38bdf8')} ${frios[0].a ?? '—'}</strong><small>sorteos sin salir</small></div>
      <div class="kpi"><span>Efectividad de la jaladera</span><strong>${evs.length ? fmtPct(aciertos / evs.length) : '—'}</strong><small>${aciertos} de ${evs.length} · el azar daría ${fmtPct(promLista / 100)}</small></div>
    </div>
    <div class="stats-grid">
      <div class="card">
        <h3>${I('flame')} Los que más salen</h3>
        <p class="sub">Top 10 en ${esc(nombre)}. La línea marca lo que daría el azar (${dec2(esperado)}).</p>
        <div class="bars top-bars" style="--ref:${(esperado / max) * 100}%">${top.map((x, i) => `
          <div class="bar-row" style="--c:${col}" data-tip="<b>${x.n}</b> · salió ${vez(x.c)}<br>${x.a === 0 ? 'Salió en el último sorteo' : `Hace ${x.a} sorteos`}${ultFecha[+x.n] ? ` (${L.fmtFecha(ultFecha[+x.n])})` : ''}">
            <span class="lbl"><span class="pos">${i + 1}</span>${ball(x.n, 'xs', 'gold')}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${((x.c / max) * 100).toFixed(1)}%"></div><i class="bar-ref"></i></div>
            <span class="val"><b>${x.c}</b></span>
          </div>`).join('')}
        </div>
      </div>
      <div class="card">
        <h3>Todos los números</h3>
        <p class="sub">Veces que salió cada número del 00 al 99 en el periodo${nunca ? ` · ${nunca} no han salido` : ''}.</p>
        <div class="heat">${freq.map((c, i) => {
          const p = c ? Math.round(18 + (c / max) * 82) : 0, n = L.pad2(i);
          return `<span class="heat-cell ${p > 55 ? 'dark' : ''}" style="--p:${p}%"
            data-tip="<b>${n}</b> · salió ${vez(c)}${atraso[i] !== null ? `<br>Hace ${atraso[i]} sorteos` : '<br>Nunca ha salido'}">${n}</span>`;
        }).join('')}</div>
        <div class="heat-scale"><span>0</span><span class="grad"></span><span>${vez(max)}</span></div>
      </div>
      <div class="card">
        <h3>Calientes y fríos</h3>
        <p class="sub">Los que más salen en el periodo y los que llevan más sorteos sin salir.</p>
        <div class="two-col">
          <div><span class="eyebrow" style="display:flex;gap:6px;align-items:center;margin-bottom:6px;color:var(--gold-2)">${I('flame')} Calientes</span>
            <div class="rank-list">${top.slice(0, 8).map((x, i) => `<div class="rank-item"><span class="pos">${i + 1}</span>${ball(x.n, 'sm', 'gold')}<span class="info"><b>${x.c}</b> ${x.c === 1 ? 'vez' : 'veces'}</span></div>`).join('')}</div></div>
          <div><span class="eyebrow" style="display:flex;gap:6px;align-items:center;margin-bottom:6px;color:#7dd3fc">${I('snow')} Fríos</span>
            <div class="rank-list">${frios.map((x, i) => `<div class="rank-item"><span class="pos">${i + 1}</span>${ball(x.n, 'sm', '', '--c:#38bdf8')}<span class="info">${x.a === null ? '<b>Nunca</b>' : `<b>${x.a}</b> sorteos`}</span></div>`).join('')}</div></div>
        </div>
      </div>
      <div class="card">
        <h3>${I('clock')} Por horario</h3>
        <p class="sub">Los números que más se repiten en cada sorteo del día.</p>
        <div class="por-hora">${porHora.map((h) => `<div class="ph-row">
          <span class="ph-h" style="--c:${col}"><b>${L.fmtHora(h.s.hora)}</b><small>${h.n} sorteos</small></span>
          <div class="ph-nums">${h.top.map(([n, c]) => `<span class="sig" data-tip="<b>${n}</b> a las ${L.fmtHora(h.s.hora)}: ${vez(c)}">${ball(n, 'sm', 'gold')}<small>×${c}</small></span>`).join('') || '<span class="muted">Sin datos</span>'}</div>
        </div>`).join('')}</div>
      </div>
      <div class="card">
        <h3>¿Hay algún patrón?</h3>
        <p class="sub">Prueba chi-cuadrado contra el azar puro (si p &gt; 0,05 no hay evidencia de favoritos).</p>
        <div class="veredicto ${azar ? 'ok' : 'warn'}">${I(azar ? 'check' : 'alert')}<p><b>${azar ? 'Se comporta como azar puro.' : 'Hay una desviación que vale la pena vigilar.'}</b>
          Terminaciones: χ² = ${dec2(tT.chi2)}, p = ${dec2(tT.p)}. Decenas: χ² = ${dec2(tD.chi2)}, p = ${dec2(tD.p)}.</p></div>
        <p class="nota">Pares ${pares} · impares ${res.length - pares} · bajos (00–49) ${bajos} · altos ${res.length - bajos}.</p>
      </div>
      <div class="card"><h3>Terminaciones</h3><p class="sub">Salidas según el último dígito.</p>${columnas(term, tT.esperado, 'Terminación', 'salidas')}</div>
      <div class="card"><h3>Decenas</h3><p class="sub">Salidas según el primer dígito (0 = del 00 al 09).</p>${columnas(dec, tD.esperado, 'Decena', 'salidas')}</div>
      ${hayJaladeras() ? renderCardModelo(ctx.modelo(L.addDias(hoy, 1))) : ''}
    </div>
    <div class="card metodo">
      <h3>${I('info')} De dónde salen los datos</h3>
      <ul>
        ${ctx.cod === 'PC' ? `<li><b>Resultados:</b> Papa Caliente juega a las 11:30 AM y 4 PM todos los días, menos el 1 de enero y el 25 de diciembre. <b>No es un juego de la JPS</b> y no hay página oficial:
          la app los busca cada 5 minutos en loteriascostarica.com y resultadosloterias.net, pero esas páginas casi siempre rechazan la consulta automática; si falta alguno, se registra a mano.</li>
        <li><b>Historial:</b> todo 2026, comparado día por día entre las dos páginas. Los pocos resultados en que no coinciden se dejaron en blanco; si sabes cuál salió, puedes registrarlo a mano.</li>` : `<li><b>Resultados:</b> La Diaria de Loto ${esc(nombre)}${ctx.cod === 'SV' ? ' (sorteos de 11 AM y 9 PM)' : ' (11 AM, 3 PM y 9 PM)'}. Se cargan solos cada 5 minutos cuando dos páginas coinciden
          (${ctx.cod === 'SV' ? 'la página oficial de Loto El Salvador y magayo' : 'DataLoto, Bolita Sabia y magayo'}); con una sola fuente se espera 20 minutos.</li>
        <li><b>Historial:</b> todo 2026, comparado entre dos o tres páginas antes de cargarlo; donde no coincidían se usó el dato que confirmaba una tercera${ctx.cod === 'SV' ? ' o la página oficial. El sorteo de las 6 PM existe desde el 24 de agosto de 2026' : ''}.</li>`}
        <li><b>Pronóstico:</b> la jaladera que tengas elegida y el mismo modelo del grupo, entrenados solo con los resultados de ${esc(nombre)}.</li>
      </ul>
    </div>`;
}

function renderRegionResultados(ctx) {
  const R = state.region;
  const fechas = [...new Set(ctx.resultados.map((r) => r.fecha))].sort().reverse();
  const hoy = L.hoyISO();
  if (fechas[0] !== hoy) fechas.unshift(hoy);
  const ver = fechas.slice(0, R.verDias);
  const col = L.REGION[ctx.cod].color;
  const total = ctx.resultados.length;
  const aciertos = ctx.resultados.filter((r) => ctx.ev.get(r.id)?.acierto).length;
  return `
    <div class="reg-tools"><p class="muted">${total} resultados desde el ${total ? L.fmtFecha(ctx.resultados[0].fecha) : '—'}${hayJaladeras() ? ` · <b>${aciertos}</b> estaban en la jaladera` : ''}</p></div>
    <div class="card res-card">
      <table class="tabla-res" style="--c:${col}">
        <thead><tr><th>Fecha</th>${ctx.sorteos.map((s) => `<th>${L.fmtHora(s.hora)}</th>`).join('')}</tr></thead>
        <tbody>${ver.map((f) => `<tr><td class="tr-f"><b>${L.relDia(f) || L.fmtFecha(f)}</b>${L.relDia(f) ? `<small>${L.fmtFecha(f)}</small>` : ''}</td>${ctx.sorteos.map((s) => {
          const r = resDe(f, s.id, ctx);
          const ev = r && ctx.ev.get(r.id);
          if (!r && !L.juegaEn(s, f)) return '<td></td>';
          if (!r) return `<td><button class="tr-cell vacio" data-act="regIr" data-f="${f}" data-id="${s.id}" aria-label="Ver ${L.fmtHora(s.hora)}">${f === hoy && L.minutosPara(f, s.hora) > 0 ? L.fmtHora(s.hora) : '—'}</button></td>`;
          return `<td><button class="tr-cell${ev?.acierto ? ' hit' : ''}" data-act="regIr" data-f="${f}" data-id="${s.id}"
            data-tip="<b>${r.numero}</b> · ${L.fmtHora(s.hora)} ${L.fmtFecha(f)}${ev ? `<br>${ev.acierto ? `Estaba en la jaladera${ev.count >= 2 ? ` (×${ev.count})` : ''}` : 'No estaba en la jaladera'}` : ''}">
            ${ball(r.numero, 'sm', '', `--c:${col}`)}${ev?.acierto ? `<span class="hit-mark">${I('check')}</span>` : ''}</button></td>`;
        }).join('')}</tr>`).join('')}</tbody>
      </table>
      ${fechas.length > R.verDias ? `<button class="btn btn-ghost btn-block" data-act="regMas">Ver más días</button>` : ''}
    </div>
    ${hayJaladeras() ? `<div class="legend"><span><i class="hit"></i> Estaba en la jaladera pronosticada</span></div>` : ''}`;
}

async function sincronizarRegion({ silencioso = false } = {}) {
  const R = state.region;
  if (R.sincronizando || store?.modo !== 'supabase') return;
  R.sincronizando = true;
  if (state.view === 'region') render();
  try {
    const r = await store.sincronizarRegion();
    const n = r.insertados ?? 0;
    if (!silencioso) {
      if (r.reciente) toast('Se acaba de revisar; intenta de nuevo en un minuto', 'info');
      else if (r.pendientes === 0) toast('Todo al día: no falta ningún resultado', 'ok');
      else if (n) toast(`Se cargaron ${n} resultado${n > 1 ? 's' : ''}`, 'ok');
      else toast('Todavía no publican los resultados pendientes', 'info');
    }
    await recargar();
  } catch (e) { if (!silencioso) toast(e.message, 'error'); }
  R.sincronizando = false;
  if (state.view === 'region') render();
}
// Respaldo del cron para la región: si un sorteo debió salir hace 15+ min y no está, pedir revisión (máx. cada 5 min)
let ultimoAutoRegion = 0;
function autoSincronizarRegion() {
  if (store?.modo !== 'supabase' || !state.region.filas || Date.now() - ultimoAutoRegion < 5 * 60000) return;
  const hoy = L.hoyISO();
  const falta = Object.keys(L.REGION).some((cod) => {
    const c = ctxRegion(cod);
    return c && c.sorteos.some((s) => L.juegaEn(s, hoy) && !resDe(hoy, s.id, c) && L.minutosPara(hoy, s.hora) <= -15 && L.minutosPara(hoy, s.hora) > -180);
  });
  if (!falta) return;
  ultimoAutoRegion = Date.now();
  sincronizarRegion({ silencioso: true });
}

async function guardarResultadoRegion(form) {
  const cod = form.dataset.id.slice(0, 2);
  const ctx = ctxRegion(cod);
  const s = ctx.sorteos.find((x) => x.id === form.dataset.id);
  const numero = L.normNum($('#numInput', form).value);
  if (!numero) { toast('Escribe un número del 00 al 99', 'error'); $('#numInput', form).focus(); return; }
  const btn = $('button[type=submit]', form); btn.disabled = true;
  try {
    const r = await conPin((pin) => store.guardarResultadoRegion(pin, { pais: ctx.cod, hora: s.hora, fecha: state.fecha, numero }));
    if (r === CANCEL) { btn.disabled = false; return; }
    state.editando = false;
    await recargar();
    const c2 = ctxRegion(cod);
    const res = resDe(state.fecha, s.id, c2);
    const ev = res && c2.ev.get(res.id);
    if (ev?.acierto) { celebrar(); toast(`¡Pegó! El ${numero} estaba en la lista${ev.count >= 2 ? ` (en ${ev.count} jaladeras)` : ''}`, 'win'); }
    else toast(`Guardado: ${s.pais} ${L.fmtHora(s.hora)} → ${numero}`, 'ok');
    if (state.view === 'hoy') { siguienteHoy(s.id); return; }
    const dia = c2.sorteos.filter((x) => L.juegaEn(x, state.fecha));
    const i = dia.findIndex((x) => x.id === s.id);
    if (i >= 0 && i < dia.length - 1) { state.region.sel[c2.cod] = dia[i + 1].id; render(); }
  } catch (e) { toast(e.message, 'error'); btn.disabled = false; }
}

// ================================================================ Vista: LOTTO (JPS)
const LOTTO_COL = '#fb7185', REV_COL = '#a78bfa';
const LN = (n) => Lt.p2(n);
const bolaL = (n, size = 'sm', extra = '', col = LOTTO_COL) => ball(LN(n), size, extra, `--c:${col}`);
const dec1 = (x) => x.toFixed(1).replace('.', ',');
const colones = (v) => (v >= 1e6 ? `₡${(v / 1e6).toLocaleString('es-CR', { maximumFractionDigits: 1 })} millones` : `₡${Number(v).toLocaleString('es-CR')}`);
const unoEn = (p) => `1 en ${Math.round(1 / p).toLocaleString('es-CR')}`;
const msSorteoLotto = (fecha) => Date.parse(`${fecha}T${Lt.LOTTO.HORA}:00-06:00`);
const ordenados = (a) => [...a].sort((x, y) => x - y);
const aciertos = (a, b) => a.filter((v) => b.includes(v)).length;
const PREMIO_K = { 2: 'dosAciertos', 3: 'tresAciertos', 4: 'cuatroAciertos', 5: 'cincoAciertos' };

function lottoCache(k, fn) { const c = state.lotto.cache; if (!(k in c)) c[k] = fn(); return c[k]; }
const lottoProx = () => Lt.proximoSorteo(state.lotto.sorteos.at(-1));
/** Sugerencias del próximo sorteo: las congeladas en el servidor o, si aún no existen, calculadas aquí (son las mismas). */
function lottoSugerencias() {
  return lottoCache('sug', () => {
    const T = state.lotto, prox = lottoProx();
    const g = T.sugerencias.find((s) => s.sorteo === prox.sorteo);
    if (g) return { ...g, guardada: true, prox };
    const c = Lt.generarSugerencias(T.sorteos, { numero: prox.sorteo });
    return { sorteo: prox.sorteo, fecha: prox.fecha, secuencias: c.secuencias, modelo: c.modelo, guardada: false, prox };
  });
}
const lottoModelo = () => lottoCache('modelo', () => Lt.modeloLotto(state.lotto.sorteos));
/** Simulación 2026: lo que el modelo habría sugerido en cada sorteo con los datos de ese momento. */
function lottoBacktest() {
  return lottoCache('bt', () => {
    const s = state.lotto.sorteos;
    const i = Math.max(1, s.findIndex((x) => x.fecha >= '2026-01-01'));
    return { ...Lt.backtest(s, { desde: i }), desde: s[i] };
  });
}
/** Registro real: sugerencias congeladas antes del sorteo contra el resultado. */
function lottoRegistro() {
  return lottoCache('reg', () => {
    const T = state.lotto, idx = new Map(T.sorteos.map((s) => [s.sorteo, s]));
    return T.sugerencias.filter((g) => idx.has(g.sorteo)).map((g) => {
      const s = idx.get(g.sorteo);
      return { g, s, lotto: g.secuencias.map((q) => aciertos(q.nums, s.numeros)), revancha: g.secuencias.map((q) => aciertos(q.nums, s.revancha || [])) };
    }).reverse();
  });
}
function lottoPeriodo() {
  const s = state.lotto.sorteos, p = state.lotto.periodo;
  if (p === '30') return { sorteos: s.slice(-30), previos: s.slice(0, -30), rotulo: 'Últimos 30 sorteos' };
  if (p === 'todo') return { sorteos: s, previos: [], rotulo: '2025 y 2026' };
  const i = s.findIndex((x) => x.fecha >= '2026-01-01');
  return { sorteos: s.slice(i), previos: s.slice(0, i), rotulo: 'Todo 2026' };
}

function htmlCuentaLotto() {
  return cajasCuenta(msSorteoLotto(lottoProx().fecha) - Date.now());
}
/** Cuenta regresiva en días, horas y minutos. */
function cajasCuenta(ms) {
  if (ms <= 0) return `<div class="cd-done">${I('clock')} Se está jugando o ya se jugó: los resultados se cargan solos.</div>`;
  const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4);
  const u = (v, t) => `<div class="cd-u"><b>${String(v).padStart(2, '0')}</b><span>${t}</span></div>`;
  return (d ? u(d, d === 1 ? 'día' : 'días') : '') + u(h, 'horas') + u(m, 'min');
}

function renderLotto() {
  const T = state.lotto;
  const head = `<div class="page-head"><div><h1>Lotto</h1>
    <p>JPS · lunes, miércoles y sábado a las 7:30 p. m. · 5 números del 00 al 40, con Revancha.</p></div></div>`;
  if (T.soloNube) return head + `<div class="empty">${I('info')}<strong>Disponible solo en modo nube</strong><p>Los resultados del Lotto se cargan desde el servidor.</p></div>`;
  if (!T.sorteos) {
    return head + (T.err ? `<div class="empty">${I('alert')}<strong>No se pudieron cargar los sorteos</strong><p>${esc(T.err)}</p><button class="btn btn-primary" data-act="reintentar">Reintentar</button></div>`
      : `<div class="loading"><div class="balls">${bolaL(5, 'md')}${bolaL(19, 'md')}${bolaL(40, 'md')}</div><p>Cargando el Lotto…</p></div>`);
  }
  if (!T.sorteos.length) return head + `<div class="empty">${I('ticket')}<strong>Todavía no hay sorteos</strong></div>`;
  const ult = T.sorteos.at(-1), prox = lottoProx(), p = ult.premios || {};
  const fila = (nums, col, tit) => `<div class="lh-fila"><span class="lh-tit">${tit}</span><div class="lh-balls">${nums.map((n) => bolaL(n, 'md', '', col)).join('')}</div></div>`;
  const subs = [['sugerencias', 'Sugerencias', 'spark'], ['estadisticas', 'Estadísticas', 'chart'], ['revisar', 'Revisar', 'target'], ['resultados', 'Resultados', 'cal']];
  const u = T.sync;
  const body = { sugerencias: renderLottoSugerencias, estadisticas: renderLottoStats, revisar: renderLottoRevisar, resultados: renderLottoResultados }[T.sub]();
  return `${head}
  <section class="lotto-hero">
    <div class="lh-info">
      <span class="eyebrow" style="color:${LOTTO_COL}">${I('ticket')} Próximo sorteo · #${prox.sorteo}</span>
      <h2>${L.fmtFecha(prox.fecha, true)} <span>· 7:30 p. m.</span></h2>
      <div class="countdown" id="lottoCuenta" aria-live="off">${htmlCuentaLotto()}</div>
      ${p.acumulado ? `<div class="lh-acum"><div><span>Acumulado Lotto</span><b>${colones(p.acumulado)}</b></div>
        ${p.acumuladoRevancha ? `<div><span>Acumulado Revancha</span><b>${colones(p.acumuladoRevancha)}</b></div>` : ''}</div>` : ''}
    </div>
    <div class="lh-ult">
      <span class="eyebrow">Último sorteo · #${ult.sorteo} · ${L.fmtFecha(ult.fecha)}</span>
      ${fila(ult.numeros, LOTTO_COL, 'Lotto')}
      ${ult.revancha ? fila(ult.revancha, REV_COL, 'Revancha') : ''}
      <small class="faint">En el orden en que salieron de la tómbola.</small>
    </div>
  </section>
  <div class="reg-bar lotto-bar" style="--c:${LOTTO_COL}">
    <div class="seg" role="group" aria-label="Sección">${subs.map(([v, t, ic]) => `<button class="${T.sub === v ? 'on' : ''}" data-act="lottoSub" data-v="${v}">${I(ic)}<span>${t}</span></button>`).join('')}</div>
    <span class="reg-sync"><span class="pulse-dot"></span><span>${u ? `Revisado ${haceCuanto(u.created_at)}` : 'Carga automática'}</span>
      <button class="icon-btn icon-btn-sm" data-act="lottoSync" aria-label="Buscar resultados ahora" data-tip="Buscar resultados ahora" ${T.sincronizando ? 'disabled' : ''}>${I('refresh', T.sincronizando ? 'spin' : '')}</button></span>
  </div>
  ${body}`;
}

/** Tarjeta "¿Cuánto vale la jugada hoy?": lo que devuelve en promedio cada ₡100 según el acumulado. */
function renderLottoValor() {
  const T = state.lotto, p = T.sorteos.at(-1).premios || {};
  if (!p.acumulado) return '';
  const previos = T.sorteos.slice(0, -1).map((s) => s.premios).filter((x) => x?.acumulado);
  const filas = [['lotto', 'Lotto', LOTTO_COL, 'acumulado', `₡${Lt.PRECIO.lotto}`], ['revancha', 'Revancha', REV_COL, 'acumuladoRevancha', `₡${Lt.PRECIO.revancha} más`]]
    .filter(([, , , campo]) => p[campo]).map(([juego, nombre, col, campo, precio]) => {
      const v = Lt.valorJugada(juego, p[campo]);
      const altos = previos.length ? previos.filter((x) => x[campo] < p[campo]).length / previos.length : 0.5;
      const nivel = v.por100 >= 100 ? ['Se empareja', 'ok'] : altos >= 0.8 ? ['Acumulado alto', 'gold'] : altos >= 0.3 ? ['Acumulado normal', ''] : ['Acumulado bajo', ''];
      return { nombre, col, precio, v, altos, nivel, acum: p[campo] };
    });
  const max = Math.max(125, ...filas.map((x) => x.v.por100 * 1.05));
  return `<div class="card valor-card">
    <h3>${I('target')} ¿Cuánto vale la jugada en este sorteo?</h3>
    <p class="sub">Lo que devuelve en promedio cada <b>₡100</b> jugados. Sube cuando crece el acumulado; no dice qué números van a salir.</p>
    ${filas.map((x) => `<div class="valor" style="--c:${x.col}">
      <div class="valor-top"><b>${x.nombre}</b><small class="muted">${x.precio}</small><span class="badge ${x.nivel[1]}">${x.nivel[0]}</span><strong>₡${Math.round(x.v.por100)}</strong></div>
      <div class="valor-bar" role="img" aria-label="${x.nombre}: devuelve ₡${Math.round(x.v.por100)} de cada ₡100"><i style="width:${Math.min(100, (x.v.por100 / max) * 100).toFixed(1)}%"></i><em style="left:${((100 / max) * 100).toFixed(1)}%"></em></div>
      <small>Acumulado de ${colones(x.acum)} · se empareja con <b>${colones(x.v.empareja)}</b> · más alto que en el ${pct(x.altos, 0)} de los sorteos desde 2025</small>
    </div>`).join('')}
    <p class="valor-nota">${I('info')}<span>La raya marca ₡100, donde se recuperaría lo jugado <b>en promedio</b>. Casi todo ese promedio viene de un premio de 1 en 749 398: sin él, cada ₡100 devuelve unos ₡${Math.round(filas[0].v.menores)}, así que lo normal es perder.
      No descuenta impuestos ni que el premio se comparta. Los precios no están confirmados con la JPS.</span></p>
  </div>`;
}

function renderLottoSugerencias() {
  const T = state.lotto, g = lottoSugerencias(), m = lottoModelo(), reg = lottoRegistro();
  const p = T.sorteos.at(-1).premios || {};
  const cob = Lt.probCobertura(g.secuencias.length), cobAmbas = 1 - (1 - cob) ** 2;
  const premio = (k, rev) => {
    if (k === 5) { const v = p[rev ? 'acumuladoRevancha' : 'acumulado']; return v ? colones(v) : '—'; }
    const v = p[PREMIO_K[k] + (rev ? 'Revancha' : '')];
    return v ? colones(v) : '—';
  };
  const texto = `Lotto #${g.sorteo}\n` + g.secuencias.map((q, i) => `${i + 1}) ${q.nums.map(LN).join(' - ')}`).join('\n');
  return `
  <div class="sug-head">
    <div><h3>Tus 3 jugadas para el sorteo #${g.sorteo}</h3>
      <p class="muted">${L.fmtFecha(g.fecha, true)} · 7:30 p. m.</p></div>
    <button class="btn btn-sm" data-act="lottoCopiar" data-texto="${esc(texto)}">${I('copy')} Copiar las 3</button>
  </div>
  <div class="sug-grid">${g.secuencias.map((q, i) => `
    <div class="sug-card">
      <div class="sug-top"><span class="sug-n">${i + 1}</span><b>Jugada ${i + 1}</b>
        <button class="btn btn-sm btn-ghost" data-act="lottoUsar" data-i="${i}" data-tip="Ver cómo le habría ido en el historial">${I('target')} Revisar</button></div>
      <div class="sug-balls">${q.nums.map((n) => ball(LN(n), 'md', 'gold')).join('')}</div>
    </div>`).join('')}
  </div>
  ${renderLottoValor()}
  <div class="card lotto-faq">
    <h3>${I('info')} ¿Estos números cambian?</h3>
    <ul>
      <li><b>Sí, en cada sorteo.</b> Estas 3 jugadas son solo para el #${g.sorteo}. El sorteo siguiente tendrá otras.</li>
      <li><b>Hasta que se juegue, quedan fijas.</b> Si entras varias veces, o entra otra persona, salen las mismas${g.guardada ? ` (se guardaron ${haceCuanto(g.created_at)})` : ''}.</li>
      <li><b>Cuando sale el resultado, se hacen 3 nuevas.</b> Pasa solo, unos 20 minutos después del sorteo. El resultado se suma al historial y las nuevas repiten como máximo un número del Lotto que acaba de salir.</li>
      <li><b>El resultado no "avisa" cuál sigue.</b> ${m.uniforme ? `En ${T.sorteos.length} sorteos ningún número ha mostrado ventaja, así que se eligen al azar entre combinaciones con forma normal y poco jugadas.` : `La historia pesa un ${pct(m.peso, 0)}; el resto es azar.`}</li>
    </ul>
  </div>

  <div class="card">
    <h3>${I('lock')} Cómo les fue a las jugadas anteriores</h3>
    <p class="sub">Lo que sugirió la app antes de cada sorteo y lo que salió de verdad. Con 2 aciertos o más ya hay premio.</p>
    ${reg.length ? `<div class="reg-lista">${reg.slice(0, T.verReg).map((r) => {
      const mejor = Math.max(...r.lotto, ...r.revancha), rv = r.s.revancha || [];
      const res = (tit, nums, col) => `<div class="rl-res"><span class="lr-tag">${tit}</span><div class="lh-balls">${ordenados(nums).map((n) => bolaL(n, 'xs', '', col)).join('')}</div></div>`;
      return `<div class="rl">
        <div class="rl-head"><b>#${r.s.sorteo}</b><span class="muted">${L.fmtFecha(r.s.fecha)}</span>${mejor >= 2 ? `<span class="badge ok">${I('trophy')} Hubo premio</span>` : '<span class="badge">Sin premio</span>'}</div>
        <div class="rl-salio"><span class="eyebrow">Salió</span>${res('Lotto', r.s.numeros, LOTTO_COL)}${rv.length ? res('Revancha', rv, REV_COL) : ''}</div>
        <div class="rl-jug"><span class="eyebrow">Jugadas sugeridas</span>${r.g.secuencias.map((q, i) => `<div class="rl-fila">
          <span class="sug-n">${i + 1}</span>
          <div class="lh-balls">${q.nums.map((n) => { const a = r.s.numeros.includes(n), b = rv.includes(n); return ball(LN(n), 'xs', a || b ? 'gold' : 'apagada', a ? `box-shadow:0 0 0 3px ${LOTTO_COL}` : b ? `box-shadow:0 0 0 3px ${REV_COL}` : ''); }).join('')}</div>
          <span class="rl-ac"><b class="${r.lotto[i] >= 2 ? 'up' : ''}">${r.lotto[i]}</b> en Lotto · <b class="${r.revancha[i] >= 2 ? 'up' : ''}">${r.revancha[i]}</b> en Revancha</span></div>`).join('')}</div>
      </div>`;
    }).join('')}</div>
    <div class="legend"><span><i class="aro" style="--c:${LOTTO_COL}"></i> acertó en Lotto</span><span><i class="aro" style="--c:${REV_COL}"></i> acertó en Revancha</span></div>
    ${reg.length > T.verReg ? `<button class="btn btn-ghost btn-block" data-act="lottoMasReg">Ver más sorteos</button>` : ''}`
    : `<div class="empty">${I('clock')}<strong>Empieza con el sorteo #${g.sorteo}</strong><p>Después de cada sorteo verás aquí cuántos aciertos tuvo cada jugada.</p></div>`}
  </div>

  <div class="gordo-honest">${I('info')}<p><b>Siendo honestos:</b> cualquier jugada tiene <b>1 en 749 398</b> de pegar los 5, y ningún modelo puede subir eso.
    Con estas 3, la probabilidad de que <b>al menos una</b> tenga algún premio es <b>${pct(cob, 1)}</b> en el Lotto y <b>${pct(cobAmbas, 1)}</b> contando la Revancha.</p></div>

  <button class="btn btn-block lotto-mas" data-act="lottoDetalle" aria-expanded="${T.detalle}">${I('chart')} ${T.detalle ? 'Ocultar' : 'Ver'} cómo se eligen, probabilidades y simulación</button>
  ${T.detalle ? htmlLottoDetalle({ T, m, g, premio }) : ''}`;
}

/** Parte técnica de las sugerencias (se abre con un botón). */
function htmlLottoDetalle({ T, m, premio }) {
  const bt = lottoBacktest();
  const per = lottoCache('a|lotto|2026', () => Lt.analizarLotto(T.sorteos.filter((s) => s.fecha >= '2026-01-01'), { tombola: 'lotto', previos: T.sorteos.filter((s) => s.fecha < '2026-01-01') }));
  const conPremio = (d) => d.slice(2).reduce((a, b) => a + b, 0);
  const pAzar = 1 - Lt.probAciertos(0) - Lt.probAciertos(1);
  return `
  <div class="stats-grid">
    <div class="card">
      <h3>${I('spark')} Cómo se eligen</h3>
      <p class="sub">El mejor modelo gratuito para un sorteo de bolas: bayesiano, validado y sin promesas falsas.</p>
      <ol class="pasos">
        <li><b>Modelo bayesiano Dirichlet–multinomial</b> con las ${m.total.toLocaleString('es-CR')} bolas de ${T.sorteos.length} sorteos (Lotto y Revancha, 2025–2026). Los datos deciden cuánto pesa la historia:
          ${m.uniforme ? '<span class="badge ok">0%</span> ninguna bola muestra ventaja, así que las trata a todas por igual (es lo correcto con una tómbola justa).'
            : `<span class="badge gold">${pct(m.peso, 0)}</span> de peso a la historia; el resto es azar puro.`}</li>
        <li><b>1 500 candidatas</b> sorteadas con ese modelo. Solo pasan las que tienen la forma de un sorteo real: suma entre ${Lt.RANGO_SUMA[0]} y ${Lt.RANGO_SUMA[1]}, de 1 a 4 pares y de 1 a 4 bajos, máximo una pareja de números seguidos, máximo 3 de la misma decena y máximo 1 repetido del último sorteo
          (en 2026 el <b>${pct(per.perfil.obs / per.perfil.n, 0)}</b> de los sorteos tuvo esta forma).</li>
        <li><b>Menos populares:</b> se descartan las que parecen fechas (todo del 00 al 31), los patrones del boleto y las progresiones. No cambian la probabilidad de pegar, pero sí con cuánta gente se compartiría el premio.</li>
        <li><b>Cobertura:</b> las 3 no repiten ningún número, así cubren 15 de las 41 bolas.</li>
        <li><b>Sin trampa:</b> se congelan en el servidor antes de cada sorteo y se calculan solo con los sorteos anteriores. Todos en el grupo ven las mismas.</li>
      </ol>
    </div>

    <div class="card">
      <h3>${I('trophy')} Probabilidad de cada jugada</h3>
      <p class="sub">Para cualquier combinación de 5 números (hipergeométrica exacta). Premios del último sorteo.</p>
      <table class="tabla-modelo">
        <thead><tr><th>Aciertos</th><th>Probabilidad</th><th>Lotto</th><th>Revancha</th></tr></thead>
        <tbody>${[5, 4, 3, 2].map((k) => `<tr><td><b>${k}</b></td><td>${unoEn(Lt.probAciertos(k))}</td><td>${premio(k, false)}</td><td>${premio(k, true)}</td></tr>`).join('')}</tbody>
      </table>
      <p class="nota">Con 5 aciertos se gana el acumulado. En promedio una jugada acierta ${dec2(Lt.ESPERADO_ACIERTOS)} números por sorteo.</p>
    </div>

    <div class="card">
      <h3>${I('chart')} ¿Cómo le ha ido al modelo?</h3>
      <p class="sub">Simulación de 2026: en cada sorteo, las 3 secuencias que habría dado con los datos de ese momento (${bt.jugadas} jugadas desde el #${bt.desde?.sorteo}).</p>
      <table class="tabla-modelo">
        <thead><tr><th>Aciertos</th><th>Lotto</th><th>Revancha</th><th>Azar</th></tr></thead>
        <tbody>${[0, 1, 2, 3, 4, 5].map((k) => `<tr><td>${k}</td><td><b>${bt.dist.lotto[k]}</b></td><td><b>${bt.dist.revancha[k]}</b></td><td>${dec1(bt.jugadas * Lt.probAciertos(k))}</td></tr>`).join('')}</tbody>
      </table>
      <div class="veredicto ok" style="margin-top:12px">${I('check')}<p><b>Con premio: ${conPremio(bt.dist.lotto)} en el Lotto y ${conPremio(bt.dist.revancha)} en la Revancha (${pct((conPremio(bt.dist.lotto) + conPremio(bt.dist.revancha)) / (2 * bt.jugadas), 1)} de las jugadas).</b>
        El azar da ${pct(pAzar, 1)}. Rinde igual que el azar, que es justo lo que dice la estadística: nadie puede adivinar una tómbola justa.</p></div>
    </div>

  </div>`;
}

/** Columnas con una marca de lo esperado por azar en cada una. */
function columnasEsp(valores, esperados, etiquetas, unidad, rotulo, col = 'var(--gold)') {
  const max = Math.max(1, ...valores, ...esperados) * 1.15;
  return `<div class="cols cols-esp" style="--n:${valores.length};--cb:${col}" role="img" aria-label="${esc(rotulo)}">
    ${valores.map((v, i) => `<div class="col" data-tip="<b>${esc(etiquetas[i])}</b><br>${v} ${unidad} · el azar daría ${dec1(esperados[i])}">
      <span class="col-v">${v}</span><div class="col-bar" style="height:${(v / max) * 100}%"></div>
      <i class="col-esp" style="bottom:${(esperados[i] / max) * 100}%"></i><span class="col-l">${esc(etiquetas[i])}</span></div>`).join('')}
  </div>
  <div class="legend"><span><i class="ref-sw"></i>Lo que daría el azar</span></div>`;
}

function renderLottoStats() {
  const T = state.lotto, per = lottoPeriodo();
  const a = lottoCache(`a|${T.tombola}|${T.periodo}`, () => Lt.analizarLotto(per.sorteos, { tombola: T.tombola, previos: per.previos }));
  const m = lottoModelo();
  const col = T.tombola === 'revancha' ? REV_COL : LOTTO_COL;
  const seg = (act, val, ops) => `<div class="seg seg-sm" role="group">${ops.map(([v, t]) => `<button class="${val === v ? 'on' : ''}" data-act="${act}" data-v="${v}">${t}</button>`).join('')}</div>`;
  const tools = `<div class="reg-tools"><p class="muted">${per.rotulo} · ${a.sorteos} sorteos${T.tombola === 'ambas' ? ` · ${a.n} extracciones` : ''}</p>
    <div class="lotto-segs">${seg('lottoTombola', T.tombola, [['lotto', 'Lotto'], ['revancha', 'Revancha'], ['ambas', 'Ambas']])}
    ${seg('lottoPeriodo', T.periodo, [['30', '30 sorteos'], ['2026', '2026'], ['todo', '2025–2026']])}</div></div>`;
  if (!a.n) return tools + `<div class="empty">${I('chart')}<strong>Sin sorteos en este periodo</strong></div>`;
  const vez = (c) => `${c} ${c === 1 ? 'vez' : 'veces'}`;
  const unidad = T.tombola === 'ambas' ? 'extracciones' : 'sorteos';
  const max = Math.max(1, ...a.freq), top = a.top.slice(0, 10), frios = a.frios.slice(0, 8);
  const pruebas = [['Frecuencia de cada número', a.tFreq], ['Suma de los 5 números', a.suma.test], ['Pares e impares', a.pares.test], ['Bajos y altos', a.bajos.test], ['Decenas', a.decenas.test]];
  const umbral = 0.05 / pruebas.length; // Bonferroni
  const raras = pruebas.filter(([, t]) => t.p < umbral);
  const ps = a.persistencia, tp = a.parejas.top[0];
  const fmtP = (x) => (x < 0.001 ? '< 0,001' : x.toFixed(3).replace('.', ','));

  return `${tools}
  <div class="kpis">
    <div class="kpi"><span>${T.tombola === 'ambas' ? 'Extracciones' : 'Sorteos'} analizados</span><strong>${a.n}</strong><small>el azar espera ${dec1(a.esperado)} salidas por número</small></div>
    <div class="kpi accent"><span>El que más sale</span><strong class="kpi-ball">${ball(LN(top[0].n), 'sm', 'gold')} ${vez(top[0].c)}</strong><small>le sigue el ${LN(top[1].n)} (${vez(top[1].c)})</small></div>
    <div class="kpi"><span>El más atrasado</span><strong class="kpi-ball">${ball(LN(frios[0].n), 'sm', '', '--c:#38bdf8')} ${frios[0].a ?? '—'}</strong><small>${unidad} sin salir · lo normal es cada ${dec1(a.gapEsperado)}</small></div>
    <div class="kpi"><span>Suma promedio</span><strong>${dec1(a.suma.media)}</strong><small>el azar da ${a.suma.mediaTeorica} ± ${dec1(a.suma.de)}</small></div>
  </div>
  <div class="stats-grid">
    <div class="card">
      <h3>${I('flame')} Los que más salen</h3>
      <p class="sub">Top 10 del periodo. La línea marca lo que daría el azar (${dec1(a.esperado)}).</p>
      <div class="bars top-bars" style="--ref:${(a.esperado / max) * 100}%">${top.map((x, i) => `
        <div class="bar-row" style="--c:${col}" data-tip="<b>${LN(x.n)}</b> · salió ${vez(x.c)}<br>${x.a === 0 ? 'Salió en la última' : `Hace ${x.a} ${unidad}`}">
          <span class="lbl"><span class="pos">${i + 1}</span>${ball(LN(x.n), 'xs', 'gold')}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${((x.c / max) * 100).toFixed(1)}%"></div><i class="bar-ref"></i></div>
          <span class="val"><b>${x.c}</b></span>
        </div>`).join('')}
      </div>
    </div>
    <div class="card">
      <h3>Todos los números</h3>
      <p class="sub">Veces que salió cada número del 00 al 40 en el periodo.</p>
      <div class="heat">${a.freq.map((c, i) => {
        const pz = c ? Math.round(18 + (c / max) * 82) : 0;
        return `<span class="heat-cell ${pz > 55 ? 'dark' : ''}" style="--p:${pz}%" data-tip="<b>${LN(i)}</b> · salió ${vez(c)}<br>${a.atraso[i] === null ? 'No ha salido' : a.atraso[i] === 0 ? 'Salió en la última' : `Hace ${a.atraso[i]} ${unidad}`}">${LN(i)}</span>`;
      }).join('')}</div>
      <div class="heat-scale"><span>0</span><span class="grad"></span><span>${vez(max)}</span></div>
    </div>
    <div class="card">
      <h3>Calientes y fríos</h3>
      <p class="sub">Los que más salen y los que llevan más ${unidad} sin salir.</p>
      <div class="two-col">
        <div><span class="eyebrow" style="display:flex;gap:6px;align-items:center;margin-bottom:6px;color:var(--gold-2)">${I('flame')} Calientes</span>
          <div class="rank-list">${top.slice(0, 8).map((x, i) => `<div class="rank-item"><span class="pos">${i + 1}</span>${ball(LN(x.n), 'sm', 'gold')}<span class="info"><b>${x.c}</b> ${x.c === 1 ? 'vez' : 'veces'}</span></div>`).join('')}</div></div>
        <div><span class="eyebrow" style="display:flex;gap:6px;align-items:center;margin-bottom:6px;color:#7dd3fc">${I('snow')} Fríos</span>
          <div class="rank-list">${frios.map((x, i) => `<div class="rank-item"><span class="pos">${i + 1}</span>${ball(LN(x.n), 'sm', '', '--c:#38bdf8')}<span class="info">${x.a === null ? '<b>Nunca</b>' : `<b>${x.a}</b> ${unidad}`}</span></div>`).join('')}</div></div>
      </div>
    </div>
    <div class="card">
      <h3>¿Hay algún patrón?</h3>
      <p class="sub">Pruebas chi-cuadrado contra el azar puro. Como son ${pruebas.length} pruebas a la vez, se usa el umbral corregido de Bonferroni (p &lt; ${dec2(umbral)}).</p>
      <div class="veredicto ${raras.length ? 'warn' : 'ok'}">${I(raras.length ? 'alert' : 'check')}<p><b>${raras.length ? `Desviación en: ${raras.map(([t]) => t.toLowerCase()).join(', ')}.` : 'Se comporta como azar puro.'}</b>
        ${raras.length ? 'Vale la pena vigilarla, pero una sola prueba no demuestra un truco.' : 'Ninguna prueba encuentra algo que el azar no explique.'}</p></div>
      <table class="tabla-modelo"><thead><tr><th>Prueba</th><th>χ²</th><th>p</th></tr></thead>
        <tbody>${pruebas.map(([t, x]) => `<tr><td>${t}</td><td>${dec1(x.chi2)} <small class="faint">(${x.gl} gl)</small></td><td><b>${fmtP(x.p)}</b></td></tr>`).join('')}</tbody></table>
      <p class="nota"><b>¿Los calientes siguen calientes?</b> Los 10 que más salieron en la primera mitad del periodo salieron en promedio ${dec1(ps.top1en2)} veces en la segunda (el azar: ${dec1(ps.esperado2)}).
        Correlación entre mitades r = ${dec2(ps.r)} (p = ${fmtP(ps.p)}): ${ps.p < 0.05 ? 'hay algo de memoria, conviene vigilarlo.' : 'lo que salió mucho antes no predice lo que sale después.'}
        El modelo bayesiano, con los ${T.sorteos.length} sorteos, le da a la historia un peso de <b>${pct(m.peso, 0)}</b>.</p>
    </div>
    <div class="card"><h3>Suma de los 5 números</h3><p class="sub">Cuántos ${unidad} sumaron cada rango (de 20 en 20), contra la distribución exacta del azar.</p>
      ${columnasEsp(a.suma.obs, a.suma.esp, a.suma.bins.map((b) => `${b.desde}`), unidad, 'Suma', col)}</div>
    <div class="card"><h3>Pares e impares</h3><p class="sub">Cuántos pares trae cada ${T.tombola === 'ambas' ? 'extracción' : 'sorteo'} (del 00 al 40 hay 21 pares y 20 impares).</p>
      ${columnasEsp(a.pares.obs, a.pares.esp, [0, 1, 2, 3, 4, 5].map((k) => `${k}`), unidad, 'Pares', col)}</div>
    <div class="card"><h3>Bajos y altos</h3><p class="sub">Cuántos bajos (00–20) trae cada ${T.tombola === 'ambas' ? 'extracción' : 'sorteo'}; el resto son altos (21–40).</p>
      ${columnasEsp(a.bajos.obs, a.bajos.esp, [0, 1, 2, 3, 4, 5].map((k) => `${k}`), unidad, 'Bajos', col)}</div>
    <div class="card"><h3>Decenas</h3><p class="sub">Bolas que salieron de cada grupo (el último tiene 11 números).</p>
      ${columnasEsp(a.decenas.obs, a.decenas.esp, a.decenas.rotulos, 'bolas', 'Decenas', col)}</div>
    <div class="card">
      <h3>Parejas que más salen juntas</h3>
      <p class="sub">Por azar, cada una de las 820 parejas sale junta unas ${dec1(a.parejas.esperadoPorPareja)} veces en el periodo.</p>
      <div class="rank-list">${a.parejas.top.slice(0, 6).map((x) => `<div class="rank-item">${ball(LN(x.a), 'sm', '', `--c:${col}`)}${ball(LN(x.b), 'sm', '', `--c:${col}`)}
        <span class="info"><b>${vez(x.c)}</b>${per.previos.length ? `<br>antes del periodo: ${vez(x.antes)}` : ''}</span></div>`).join('')}</div>
      ${tp ? `<p class="nota">${a.parejas.espConTop < 0.05
        ? `Que una pareja llegue a ${tp.c} es raro: el azar lo daría en menos de 1 de cada 20 periodos.`
        : `Que la más repetida llegue a ${tp.c} es normal con tantas parejas.`}
        ${per.previos.length ? ` <b>Prueba fuera de muestra:</b> antes de este periodo el ${LN(tp.a)}-${LN(tp.b)} salió junto ${vez(tp.antes)} (lo normal: ${dec1(a.parejas.esperadoAntes)}), así que ${tp.antes <= a.parejas.esperadoAntes * 1.5 + 1 ? 'no se repite: fue casualidad.' : 'también salió seguido antes: vale la pena vigilarla.'}` : ''}</p>` : ''}
    </div>
    <div class="card">
      <h3>Otros patrones</h3>
      <p class="sub">Comparados con lo que da el azar exacto.</p>
      <table class="tabla-modelo"><thead><tr><th>Patrón</th><th>Real</th><th>Azar</th></tr></thead><tbody>
        <tr><td>Con dos números seguidos</td><td><b>${pct(a.consecutivos.obs / a.n, 0)}</b></td><td>${pct(Lt.P_CONSECUTIVOS, 0)}</td></tr>
        <tr><td>Repetidos del sorteo anterior (promedio)</td><td><b>${dec2(a.repetidos.media)}</b></td><td>${dec2(Lt.ESPERADO_ACIERTOS)}</td></tr>
        <tr><td>Con 3 o más repetidos del anterior</td><td><b>${a.repetidos.obs.slice(3).reduce((x, y) => x + y, 0)}</b></td><td>${dec1(a.repetidos.esp.slice(3).reduce((x, y) => x + y, 0))}</td></tr>
        <tr><td>Con la "forma típica" de las sugerencias</td><td><b>${pct(a.perfil.obs / a.n, 0)}</b></td><td>—</td></tr>
      </tbody></table>
    </div>
  </div>
  <div class="card metodo">
    <h3>${I('info')} De dónde salen los datos</h3>
    <ul>
      <li><b>Resultados:</b> API oficial de la JPS, comparados uno por uno con Lotería y Pirámides: los ${T.sorteos.length} sorteos de 2025 y 2026 coinciden en los 10 números y en su orden.</li>
      <li><b>Carga automática:</b> cada 10 minutos después de cada sorteo. Si las dos fuentes coinciden se guarda al momento; con una sola se espera 20 minutos.</li>
      <li><b>Pruebas:</b> chi-cuadrado con corrección por extracción sin reemplazo, distribución exacta de la suma y prueba fuera de muestra para las parejas.</li>
    </ul>
  </div>`;
}

function renderLottoRevisar() {
  const T = state.lotto, j = T.jugada, g = lottoSugerencias();
  const sel = ordenados(j);
  const izq = `<div class="card">
    <h3>${I('target')} Tu jugada</h3>
    <p class="sub">Toca 5 números del 00 al 40 o usa una sugerencia.</p>
    <div class="pick-sel">${Array.from({ length: 5 }, (_, i) => (sel[i] !== undefined ? ball(LN(sel[i]), 'md', 'gold') : ballVacia('md'))).join('')}</div>
    <div class="pick-grid">${Array.from({ length: 41 }, (_, n) => `<button class="pick${j.includes(n) ? ' on' : ''}" data-act="lottoPick" data-n="${n}" aria-pressed="${j.includes(n)}" ${!j.includes(n) && j.length >= 5 ? 'disabled' : ''}>${LN(n)}</button>`).join('')}</div>
    <div class="pick-tools">${g.secuencias.map((q, i) => `<button class="btn btn-sm" data-act="lottoUsar" data-i="${i}">Jugada ${i + 1}</button>`).join('')}
      <button class="btn btn-sm btn-ghost" data-act="lottoAzar">${I('refresh')} Al azar</button>
      ${j.length ? `<button class="btn btn-sm btn-ghost" data-act="lottoLimpiar">${I('x')} Limpiar</button>` : ''}</div>
  </div>`;
  if (j.length < 5) {
    return `<div class="stats-grid">${izq}<div class="card"><div class="empty">${I('target')}<strong>Elige ${5 - j.length} número${5 - j.length === 1 ? '' : 's'} más</strong>
      <p>Verás cómo le habría ido contra todos los sorteos, si tiene la forma de un sorteo real y si es una jugada popular.</p></div></div></div>`;
  }
  const r = Lt.revisarJugada(j, T.sorteos), ult = T.sorteos.at(-1), p = ult.premios || {};
  const aL = aciertos(j, ult.numeros), aR = ult.revancha ? aciertos(j, ult.revancha) : 0;
  const gana = (k, rev) => (k >= 2 ? ` · ganaría ${k === 5 ? 'el premio mayor' : colones(p[PREMIO_K[k] + (rev ? 'Revancha' : '')] || 0)}` : '');
  const fila = (nums, col) => nums.map((n) => bolaL(n, 'sm', j.includes(n) ? 'hit' : '', col)).join('');
  const rs = r.rasgos;
  return `<div class="stats-grid">${izq}
    <div class="card">
      <h3>Contra el último sorteo · #${ult.sorteo}</h3>
      <p class="sub">${L.fmtFecha(ult.fecha, true)}</p>
      <div class="rev-ult"><span class="lr-tag">Lotto</span><div class="lh-balls">${fila(ult.numeros, LOTTO_COL)}</div><b>${aL} acierto${aL === 1 ? '' : 's'}${gana(aL, false)}</b></div>
      ${ult.revancha ? `<div class="rev-ult"><span class="lr-tag">Revancha</span><div class="lh-balls">${fila(ult.revancha, REV_COL)}</div><b>${aR} acierto${aR === 1 ? '' : 's'}${gana(aR, true)}</b></div>` : ''}
      <h3 style="margin-top:18px">En ${T.sorteos.length} sorteos (2025–2026)</h3>
      <table class="tabla-modelo"><thead><tr><th>Aciertos</th><th>Lotto</th><th>Revancha</th><th>Azar</th></tr></thead>
        <tbody>${r.tabla.slice().reverse().map((x) => `<tr><td>${x.k}</td><td><b>${x.lotto}</b></td><td><b>${x.revancha}</b></td><td>${dec1(x.esperado)}</td></tr>`).join('')}</tbody></table>
      ${r.mejores.length ? `<p class="nota">Mejores: ${r.mejores.slice(0, 3).map((f) => `#${f.s.sorteo} (${L.fmtFecha(f.s.fecha)}): ${f.lotto >= (f.revancha ?? 0) ? `${f.lotto} en Lotto` : `${f.revancha} en Revancha`}`).join(' · ')}.</p>` : ''}
    </div>
    <div class="card">
      <h3>Forma de la jugada</h3>
      <p class="sub">No cambia la probabilidad (toda jugada tiene 1 en 749 398), pero dice si se parece a un sorteo real y si mucha gente la juega.</p>
      <div class="sug-meta big"><span>Suma <b>${rs.suma}</b> <small>(percentil ${Math.round(r.percentil * 100)})</small></span><span><b>${rs.pares}</b> pares</span><span><b>${rs.bajos}</b> bajos</span><span><b>${rs.consec}</b> seguidos</span></div>
      ${r.avisos.length ? `<div class="veredicto warn">${I('alert')}<p><b>Para tomar en cuenta</b>${r.avisos.map((t) => esc(t)).join('<br>')}</p></div>`
        : `<div class="veredicto ok">${I('check')}<p><b>Buena jugada para no compartir el premio.</b>Tiene la forma típica de un sorteo y no sigue los patrones que más juega la gente.</p></div>`}
    </div>
  </div>`;
}

function renderLottoResultados() {
  const T = state.lotto, lista = T.sorteos.slice().reverse().slice(0, T.ver);
  const reg = new Map(lottoRegistro().map((r) => [r.s.sorteo, r]));
  const jug = T.jugada.length === 5 ? T.jugada : [];
  const cayo = (pr, rev) => pr && pr[rev ? 'acumuladoRevancha' : 'acumulado'] < pr[rev ? 'cincoAciertosRevancha' : 'cincoAciertos'];
  return `
  <div class="reg-tools"><p class="muted">${T.sorteos.length} sorteos desde el ${L.fmtFecha(T.sorteos[0].fecha)}${jug.length ? ' · resaltando tu jugada' : ''}</p>
    <button class="btn btn-sm btn-ghost" data-act="lottoManual">${I('edit')} Registrar a mano</button></div>
  <div class="card lr-card"><div class="lr-row lr-head"><span>Sorteo</span><span>Lotto</span><span>Revancha</span><span>Sugerencias</span></div>${lista.map((x) => {
    const s = reg.get(x.sorteo);
    const mejor = s ? Math.max(...s.lotto, ...s.revancha) : null;
    return `<div class="lr-row">
      <div class="lr-id"><b>#${x.sorteo}</b><small>${L.fmtFecha(x.fecha)}</small></div>
      <div class="lr-nums"><span class="lr-tag">Lotto</span><div class="lh-balls">${ordenados(x.numeros).map((n) => bolaL(n, 'sm', jug.includes(n) ? 'hit' : '', LOTTO_COL)).join('')}</div>${cayo(x.premios, false) ? `<span class="lr-win" data-tip="Alguien pegó los 5: el acumulado volvió a empezar">${I('trophy')}</span>` : ''}</div>
      ${x.revancha ? `<div class="lr-nums"><span class="lr-tag">Revancha</span><div class="lh-balls">${ordenados(x.revancha).map((n) => bolaL(n, 'sm', jug.includes(n) ? 'hit' : '', REV_COL)).join('')}</div>${cayo(x.premios, true) ? `<span class="lr-win" data-tip="Alguien pegó los 5 en la Revancha">${I('trophy')}</span>` : ''}</div>` : ''}
      <div class="lr-sug">${s ? `<span class="badge ${mejor >= 2 ? 'ok' : ''}" data-tip="Aciertos de las 3 jugadas sugeridas<br>Lotto: ${s.lotto.join(' · ')} · Revancha: ${s.revancha.join(' · ')}">${mejor} acierto${mejor === 1 ? '' : 's'}</span>` : ''}</div>
    </div>`;
  }).join('')}
  ${T.sorteos.length > T.ver ? `<button class="btn btn-ghost btn-block" data-act="lottoMas">Ver más sorteos</button>` : ''}</div>
  <div class="legend"><span>${I('trophy')} alguien pegó los 5</span><span>Sugerencias: aciertos de la mejor de las 3 jugadas (desde el #2951)</span>${jug.length ? '<span><i class="hit"></i> número de tu jugada</span>' : ''}</div>`;
}

async function sincronizarLotto({ silencioso = false } = {}) {
  const T = state.lotto;
  if (T.sincronizando || store?.modo !== 'supabase') return;
  T.sincronizando = true;
  if (state.view === 'lotto') render();
  try {
    const r = await store.sincronizarLotto();
    const n = r.insertados ?? 0;
    if (!silencioso) {
      if (r.reciente) toast('Se acaba de revisar; intenta de nuevo en un minuto', 'info');
      else if (r.pendientes === 0) toast('Todo al día: no falta ningún sorteo', 'ok');
      else if (n) toast('Se cargó el sorteo del Lotto', 'ok');
      else toast('La JPS todavía no publica el resultado', 'info');
    }
    await recargar();
  } catch (e) { if (!silencioso) toast(e.message, 'error'); }
  T.sincronizando = false;
  if (state.view === 'lotto') render();
}
// Respaldo del cron: si el sorteo debió salir hace 15+ min y no está, pedir revisión (máx. cada 5 min)
let ultimoAutoLotto = 0;
function autoSincronizarLotto() {
  const T = state.lotto;
  if (store?.modo !== 'supabase' || !T.sorteos?.length || Date.now() - ultimoAutoLotto < 5 * 60000) return;
  const desde = Date.now() - msSorteoLotto(lottoProx().fecha);
  if (desde < 15 * 60000 || desde > 6 * 3600000) return;
  ultimoAutoLotto = Date.now();
  sincronizarLotto({ silencioso: true });
}

function modalLotto() {
  const prox = lottoProx();
  const m = modal(`<form class="modal-form">
    <h3>Registrar sorteo del Lotto</h3>
    <p class="muted" style="font-size:13px">Solo si la carga automática falla. Escribe los números en el orden en que salieron, separados por espacios.</p>
    <div class="grid2">
      <label class="field">Sorteo #<input class="input" id="lSorteo" inputmode="numeric" required value="${prox.sorteo}"></label>
      <label class="field">Fecha<input class="input" id="lFecha" type="date" required value="${prox.fecha}"></label>
    </div>
    <label class="field">Lotto (5 números del 00 al 40)<input class="input" id="lNums" required placeholder="01 15 34 24 39" autocomplete="off"></label>
    <label class="field">Revancha<input class="input" id="lRev" required placeholder="08 05 22 21 13" autocomplete="off"></label>
    <p class="form-error" id="lErr"></p>
    <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary">Guardar</button></div>
  </form>`);
  const leer = (id) => $(id, m.el).value.trim().split(/[\s,;-]+/).filter(Boolean).map(Number);
  $('form', m.el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const numeros = leer('#lNums'), revancha = leer('#lRev'), err = $('#lErr', m.el);
    const ok = (a) => a.length === 5 && new Set(a).size === 5 && a.every((v) => Number.isInteger(v) && v >= 0 && v <= 40);
    if (!ok(numeros) || !ok(revancha)) { err.textContent = 'Cada uno debe tener 5 números distintos del 00 al 40.'; return; }
    try {
      const r = await conPin((pin) => store.guardarResultadoLotto(pin, { sorteo: +$('#lSorteo', m.el).value, fecha: $('#lFecha', m.el).value, numeros, revancha }));
      if (r === CANCEL) return;
      m.cerrar(); toast('Sorteo guardado', 'ok'); await recargar();
    } catch (x) { err.textContent = x.message; }
  });
}

// ================================================================ Vista: 3 MONAZOS (JPS)
const MZ_COL = '#a3e635';
const bolasMz = (n, size = 'sm', extra = '') => [...n].map((d) => ball(d, size, extra, `--c:${MZ_COL}`)).join('');
const claveMz = (s) => `${s.fecha}|${s.hora}`;
const cuandoMz = (s) => `${L.relDia(s.fecha) || L.fmtFecha(s.fecha)} · ${L.fmtHora(s.hora)}`;
const mzProx = () => Mz.proximoSorteo(Date.now(), juegaJPS);
const veces = (n) => `${n} ${n === 1 ? 'vez' : 'veces'}`;
/** Prueba hecha una vez con todo 2026: 3 jugadas por sorteo calculadas solo con los sorteos anteriores. `vuelve` = por cada ₡100. */
const MZ_PRUEBA = {
  sorteos: 1064, jugadas: 3192, hasta: '28 de diciembre de 2026',
  modos: { final: { premios: 37, azar: 31.9, vuelve: 48 }, orden: { premios: 2, azar: 3.2, vuelve: 41 }, combo: { premios: 23, azar: 19.2, vuelve: 48 }, desorden: { premios: 23, azar: 19.2, vuelve: 72 } },
};

function mzCache(k, fn) { const c = state.monazos.cache; if (!(k in c)) c[k] = fn(); return c[k]; }
/** Sugerencias guardadas en el servidor antes de cada sorteo, junto con lo que salió (de la más nueva a la más vieja). */
const mzRegistro = () => mzCache('reg', () => {
  const T = state.monazos, idx = new Map(T.sorteos.map((s) => [claveMz(s), s]));
  return T.sugerencias.filter((g) => idx.has(claveMz(g))).map((g) => ({ g, s: idx.get(claveMz(g)) })).reverse();
});
function guardarJugadaMz(n) {
  state.monazos.jugada = n; pref.set('mzJugada', n);
  const campo = $('#mzNum'); if (campo) campo.value = n; // render() conserva lo escrito si el campo está activo
}
function htmlCuentaMz() { const p = mzProx(); return cajasCuenta(Date.parse(`${p.fecha}T${p.hora}:00-06:00`) - Date.now()); }

function renderMonazos() {
  const T = state.monazos;
  const head = `<div class="page-head"><div><h1>3 Monazos</h1>
    <p>JPS · todos los días a las 12:55, 4:30 y 7:30 p. m. · 3 números del 0 al 9.</p></div></div>`;
  if (T.soloNube) return head + `<div class="empty">${I('info')}<strong>Disponible solo en modo nube</strong><p>Los resultados de 3 Monazos se cargan desde el servidor.</p></div>`;
  if (!T.sorteos?.length) {
    return head + (T.err ? `<div class="empty">${I('alert')}<strong>No se pudieron cargar los sorteos</strong><p>${esc(T.err)}</p><button class="btn btn-primary" data-act="reintentar">Reintentar</button></div>`
      : `<div class="empty">${I('ticket')}<strong>Todavía no hay sorteos</strong></div>`);
  }
  const prox = mzProx(), u = T.sync;
  const subs = [['jugadas', 'Jugadas', 'spark'], ['armar', 'Arma la tuya', 'target'], ['estadisticas', 'Estadísticas', 'chart'], ['resultados', 'Resultados', 'cal']];
  const body = { jugadas: renderMzJugadas, armar: renderMzArmar, estadisticas: renderMzStats, resultados: renderMzResultados }[T.sub]();
  return `${head}
  <section class="lotto-hero mz-hero">
    <div class="lh-info">
      <span class="eyebrow" style="color:${MZ_COL}">${I('ticket')} Próximo sorteo</span>
      <h2>${L.fmtHora(prox.hora)} <span>· ${L.relDia(prox.fecha) || L.fmtFecha(prox.fecha, true)}</span></h2>
      <div class="countdown" id="mzCuenta" data-k="${claveMz(prox)}" aria-live="off">${htmlCuentaMz()}</div>
      <small class="faint">La venta cierra al menos 15 minutos antes del sorteo.</small>
    </div>
    <div class="lh-ult">
      <span class="eyebrow">Últimos resultados</span>
      ${T.sorteos.slice(-3).reverse().map((s) => `<div class="lh-fila"><span class="lh-tit">${L.fmtHora(s.hora)}<small>${L.relDia(s.fecha) || L.fmtFecha(s.fecha)}</small></span><div class="lh-balls">${bolasMz(s.numero, 'md')}</div></div>`).join('')}
    </div>
  </section>
  <div class="reg-bar lotto-bar" style="--c:${MZ_COL}">
    <div class="seg" role="group" aria-label="Sección">${subs.map(([v, t, ic]) => `<button class="${T.sub === v ? 'on' : ''}" data-act="mzSub" data-v="${v}">${I(ic)}<span>${t}</span></button>`).join('')}</div>
    <span class="reg-sync"><span class="pulse-dot"></span><span>${u ? `Revisado ${haceCuanto(u.created_at)}` : 'Carga automática'}</span>
      <button class="icon-btn icon-btn-sm" data-act="mzSync" aria-label="Buscar resultados ahora" data-tip="Buscar resultados ahora" ${T.sincronizando ? 'disabled' : ''}>${I('refresh', T.sincronizando ? 'spin' : '')}</button></span>
  </div>
  ${body}`;
}

/** Selector de modalidad: cómo se gana, cuánto paga y qué tan seguido. */
function renderMzModos() {
  const T = state.monazos;
  return `<div class="mz-modos" role="radiogroup" aria-label="Modalidad">${Object.values(Mz.MODOS).map((m) => {
    const on = T.modo === m.id, v = Mz.valor(m.id, '012');
    return `<button class="mz-modo${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-act="mzModo" data-v="${m.id}">
      <span class="mz-m-tit"><b>${m.corto}</b>${m.id === 'final' ? '<span class="badge gold">Gana más seguido</span>' : ''}</span>
      <small>${m.como}</small>
      <span class="mz-m-num"><span>Paga <b>${m.exacto}×</b>${m.parcial && m.parcial !== m.exacto ? ` o <b>${m.parcial}×</b>` : ''}</span><span>Gana <b>${unoEn(v.alguna)}</b></span></span>
    </button>`;
  }).join('')}</div>`;
}
/** Con qué gana una jugada en la modalidad elegida. */
function pagosMz(modo, n) {
  const m = Mz.MODOS[modo];
  if (modo === 'desorden') return `<span>En cualquier orden: <b>${m.exacto}×</b></span>`;
  return `<span>En orden: <b>${m.exacto}×</b></span>${modo === 'final' ? `<span>Termina en <b>${n.slice(1)}</b>: <b>${m.parcial}×</b></span>` : modo === 'combo' ? `<span>En otro orden: <b>${m.parcial}×</b></span>` : ''}`;
}
/** Botones para copiar y mandar por WhatsApp una o varias jugadas. */
function botonesMz(jugadas) {
  const p = mzProx(), texto = W.textoMonazos({ ...p, modo: Mz.MODOS[state.monazos.modo].corto, jugadas });
  return `<div class="row mz-envio"><button class="btn btn-sm" data-act="lottoCopiar" data-texto="${esc(texto)}">${I('copy')} Copiar</button>
    <a class="btn btn-sm btn-wa" href="${esc(W.urlWhatsApp(texto, esMovil()))}" target="_blank" rel="noopener">${I('share')} WhatsApp</a></div>`;
}

function renderMzJugadas() {
  const T = state.monazos, modo = T.modo, prox = mzProx();
  const g = T.sugerencias.find((s) => claveMz(s) === claveMz(prox)), m = T.modelo;
  const c = Mz.cuentas({ modo, jugadas: 3 });
  const reg = mzRegistro(), b = Mz.balance(reg.map(({ g: x, s }) => ({ modo, jugadas: x.jugadas[modo].map((j) => j.n), salio: s.numero })));
  const ventaja = m && m.capital >= Mz.UMBRAL;
  return `
  <h3 class="mz-paso">Elige la modalidad</h3>
  ${renderMzModos()}
  ${g ? `<div class="sug-head">
    <div><h3>3 jugadas para las ${L.fmtHora(prox.hora)}</h3><p class="muted">${L.relDia(prox.fecha) || L.fmtFecha(prox.fecha, true)} · ${Mz.MODOS[modo].nombre}</p></div>
    ${botonesMz(g.jugadas[modo].map((j) => j.n))}
  </div>
  <div class="sug-grid">${g.jugadas[modo].map((j, i) => `
    <div class="sug-card">
      <div class="sug-top"><span class="sug-n">${i + 1}</span><b>Jugada ${i + 1}</b>
        <button class="btn btn-sm btn-ghost" data-act="mzUsar" data-n="${j.n}" data-tip="Ver costo, premio e historial">${I('target')} Revisar</button></div>
      <div class="sug-balls mz-grandes">${bolasMz(j.n, 'lg', 'gold')}</div>
      <div class="sug-meta">${pagosMz(modo, j.n)}</div>
    </div>`).join('')}
  </div>` : `<div class="card"><div class="empty">${I('clock')}<strong>Falta poco para las jugadas de las ${L.fmtHora(prox.hora)}</strong>
    <p>Se calculan cuando la JPS publica el resultado anterior, para tomarlo en cuenta. Mientras tanto puedes armar la tuya.</p>
    <button class="btn btn-primary" data-act="mzSub" data-v="armar">Arma la tuya</button></div></div>`}

  <div class="gordo-honest">${I(ventaja ? 'alert' : 'info')}<p>${ventaja
    ? `<b>El algoritmo le está ganando al azar.</b> Por pura suerte eso pasa menos de 1 vez en 20: vale la pena vigilarlo, pero no es una garantía.`
    : `<b>Siendo honestos:</b> ${m ? `el algoritmo revisó <b>${m.sorteos.toLocaleString('es-CR')} sorteos</b> con ${m.total} estrategias y ninguna le gana al azar. ` : ''}Son las mejor puntuadas, pero tienen casi la misma probabilidad que cualquier otra.`}
    Entre las 3, la probabilidad de que alguna gane es <b>${pct(3 * c.alguna, 1)}</b>. Con ₡100 cada una cuestan ${colones(c.gasto)} y en promedio devuelven ${colones(Math.round(c.vuelve))}.</p></div>

  <div class="card">
    <h3>${I('lock')} Cómo les fue a las jugadas anteriores</h3>
    <p class="sub">Lo que sugirió la app antes de cada sorteo, en la modalidad ${Mz.MODOS[modo].corto}, y lo que salió de verdad.</p>
    ${reg.length ? `<div class="mz-reg">${reg.slice(0, T.verReg).map(({ g: x, s }) => `<div class="mz-reg-fila">
        <span class="mz-cuando"><b>${L.fmtHora(s.hora)}</b><small>${L.relDia(s.fecha) || L.fmtFecha(s.fecha)}</small></span>
        <span class="lh-balls">${bolasMz(s.numero, 'xs')}</span>
        <span class="mz-chips">${x.jugadas[modo].map((j) => { const p = Mz.premio(modo, j.n, s.numero); return `<span class="mz-num${p ? ' ok' : ''}">${j.n}${p ? ` · ${p}×` : ''}</span>`; }).join('')}</span></div>`).join('')}</div>
      <p class="nota"><b>${b.premios}</b> premio${b.premios === 1 ? '' : 's'} en ${b.compradas} jugadas (el azar daría ${dec1(b.esperados)}). Por cada ₡100 jugados volvieron <b>₡${Math.round((b.veces / b.compradas) * 100)}</b>.</p>
      ${reg.length > T.verReg ? '<button class="btn btn-ghost btn-block" data-act="mzMasReg">Ver más sorteos</button>' : ''}`
    : `<div class="empty">${I('clock')}<strong>Empieza con el próximo sorteo</strong><p>Después de cada uno verás aquí si alguna jugada ganó.</p></div>`}
  </div>

  <button class="btn btn-block lotto-mas" data-act="mzDetalle" aria-expanded="${T.detalle}">${I('chart')} ${T.detalle ? 'Ocultar' : 'Ver'} cómo funciona el algoritmo</button>
  ${T.detalle ? htmlMzDetalle(m) : ''}`;
}

/** Parte técnica (se abre con un botón). */
function htmlMzDetalle(m) {
  const ini = m ? 0.5 / m.total : 0;
  return `<div class="stats-grid">
    <div class="card">
      <h3>${I('spark')} El comité de estrategias</h3>
      <p class="sub">Un algoritmo hecho para este juego, que tiene que demostrar que sirve.</p>
      <ol class="pasos">
        <li><b>${m ? m.total : 'Varias'} estrategias compiten:</b> números calientes, fríos y atrasados, por posición y por horario; los 2 últimos que más y menos salen; lo que suele seguir al sorteo anterior; repetir o no repetir, vecinos, la suma, y las jaladeras del grupo.</li>
        <li><b>Cada una apuesta en cada sorteo</b> usando solo los anteriores. La que acierta más que el azar gana peso y la que acierta menos lo pierde.</li>
        <li><b>El azar puro también compite,</b> con la mitad del peso al inicio. Si ninguna estrategia sirve, el azar termina mandando.</li>
        <li><b>La señal de alerta es ${Mz.UMBRAL}:</b> cuántas veces multiplicaría el comité lo apostado en un juego justo. Por suerte llega a ${Mz.UMBRAL} menos de 1 vez en 20.${m ? ` Hoy va en <b>${dec2(m.capital)}</b> y su máximo fue ${dec2(m.capitalMax)}.` : ''}</li>
        <li><b>Las 3 jugadas</b> son las de mayor probabilidad según el comité que no comparten número en la misma posición.</li>
      </ol>
    </div>
    ${m ? `<div class="card">
      <h3>${I('trophy')} Quién manda en el comité</h3>
      <p class="sub">Peso después de ${m.sorteos.toLocaleString('es-CR')} sorteos (desde octubre de 2019). Cada estrategia empezó con ${pct(ini, 1)}.</p>
      <table class="tabla-modelo"><thead><tr><th>Estrategia</th><th>Peso</th></tr></thead><tbody>
        <tr><td><b>Azar puro</b></td><td><b>${pct(m.pesoAzar, 1)}</b></td></tr>
        ${m.estrategias.map((e) => `<tr><td>${esc(e.nombre)}</td><td>${pct(e.peso, 1)}</td></tr>`).join('')}</tbody></table>
    </div>` : ''}
    <div class="card">
      <h3>${I('chart')} ¿Y si lo hubiéramos usado en 2026?</h3>
      <p class="sub">3 jugadas en cada uno de los ${MZ_PRUEBA.sorteos.toLocaleString('es-CR')} sorteos, calculadas solo con lo que se sabía antes (${MZ_PRUEBA.jugadas.toLocaleString('es-CR')} jugadas por modalidad, hasta el ${MZ_PRUEBA.hasta}).</p>
      <table class="tabla-modelo"><thead><tr><th>Modalidad</th><th>Premios</th><th>Azar</th><th>Vuelve de ₡100</th></tr></thead><tbody>
        ${Object.values(Mz.MODOS).map((x) => { const r = MZ_PRUEBA.modos[x.id]; return `<tr><td>${x.corto}</td><td><b>${r.premios}</b></td><td>${dec1(r.azar)}</td><td>₡${r.vuelve}</td></tr>`; }).join('')}</tbody></table>
      <div class="veredicto ok" style="margin-top:12px">${I('check')}<p><b>Rinde igual que el azar.</b>Las diferencias son normales por suerte. En ninguna modalidad se habría recuperado lo jugado.</p></div>
    </div>
  </div>`;
}

const MZ_MONTOS = [100, 200, 500, 1000, 2000], MZ_CANT = [[1, '1 sorteo'], [3, '1 día'], [21, '1 semana'], [90, '1 mes']];
function renderMzArmar() {
  const T = state.monazos, m = Mz.MODOS[T.modo], j = T.jugada, ok = !!j && Mz.jugadaValida(T.modo, j);
  const seg = (act, val, ops, rot) => `<div class="mz-op"><span>${rot}</span><div class="seg seg-sm" role="group" aria-label="${rot}">${ops.map(([v, t]) => `<button class="${val === v ? 'on' : ''}" aria-pressed="${val === v}" data-act="${act}" data-v="${v}">${t}</button>`).join('')}</div></div>`;
  const pos = ['primer', 'segundo', 'tercer'];
  const gira = T.gira ? ' gira' : ''; T.gira = false;
  const izq = `<div class="card">
    <h3>${I('target')} Tu jugada</h3>
    <p class="sub">Genera números al azar y escoge una, o cámbiala con las flechas.</p>
    <div class="mz-slots">${pos.map((p, i) => `<div class="mz-slot">
      <button class="icon-btn" data-act="mzGira" data-i="${i}" data-d="1" aria-label="Subir el ${p} número">${I('up')}</button>
      ${j ? ball(j[i], 'lg', `gold${gira}`, `--i:${i}`) : ballVacia('lg')}
      <button class="icon-btn" data-act="mzGira" data-i="${i}" data-d="-1" aria-label="Bajar el ${p} número">${I('down')}</button></div>`).join('')}</div>
    <div class="mz-tools"><button class="btn btn-primary" data-act="mzAzar">${I('refresh')} Generar al azar</button>
      <label class="mz-escribe">O escríbela <input class="input" id="mzNum" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="000" value="${j}"></label></div>
    ${T.lote.length ? `<p class="sub mz-lote-tit">Toca la que más te guste:</p>
    <div class="mz-chips">${T.lote.map((n) => `<button class="mz-num${n === j ? ' on' : ''}" data-act="mzElegir" data-n="${n}" aria-pressed="${n === j}">${n}</button>`).join('')}</div>` : ''}
    ${j && !ok ? `<div class="veredicto warn" style="margin:14px 0 0">${I('alert')}<p><b>En ${m.nombre} los 3 números deben ser distintos.</b>Cambia el repetido o elige otra modalidad.</p></div>` : ''}
  </div>`;
  const armado = `<h3 class="mz-paso">Elige la modalidad</h3>${renderMzModos()}`;
  if (!ok) return `${armado}<div class="stats-grid">${izq}<div class="card"><div class="empty">${I('target')}<strong>${j ? 'Cambia tu jugada' : 'Escoge tu jugada'}</strong><p>Verás cuánto cuesta, cuánto paga y cómo le ha ido este año.</p></div></div></div>`;

  const c = Mz.cuentas({ modo: T.modo, sorteos: T.cant, monto: T.monto }), n = T.sorteos.length;
  const h = Mz.historia(j, T.sorteos), formas = [1, 3, 6][new Set(j).size - 1];
  const fila = (t, x, azar) => `<tr><td>${t}</td><td><b>${x.veces}</b></td><td>${dec1(azar)}</td><td class="nw">${x.ultima ? L.fmtFecha(x.ultima.fecha) : '—'}</td></tr>`;
  const parcial = { final: `Si solo aciertas el ${j.slice(1)} del final`, combo: 'Si salen en otro orden' }[T.modo];
  return `${armado}<div class="stats-grid">${izq}
    <div class="card">
      <h3>${I('ticket')} Cuánto cuesta y cuánto paga</h3>
      <p class="sub">${m.como}</p>
      ${seg('mzMonto', T.monto, MZ_MONTOS.map((v) => [v, `₡${v.toLocaleString('es-CR')}`]), 'Apuesta')}
      ${seg('mzCant', T.cant, MZ_CANT, 'Jugarla')}
      <table class="tabla-modelo mz-cuentas"><tbody>
        <tr><td>Te cuesta</td><td><b>${colones(c.gasto)}</b></td></tr>
        <tr><td>${T.modo === 'desorden' ? 'Si salen tus 3 números' : 'Si pegas los 3 en orden'} <small class="faint">${unoEn(T.modo === 'desorden' ? c.alguna : c.exacta)}</small></td><td><b class="oro">${colones(T.monto * m.exacto)}</b></td></tr>
        ${parcial ? `<tr><td>${parcial} <small class="faint">${unoEn(c.alguna - c.exacta)}</small></td><td><b class="oro">${colones(T.monto * m.parcial)}</b></td></tr>` : ''}
        <tr><td>Probabilidad de ganar algo${T.cant > 1 ? ' al menos una vez' : ''}</td><td><b>${pct(c.algunPremio, 1)}</b></td></tr>
        <tr><td>Lo que devuelve en promedio</td><td><b>${colones(Math.round(c.vuelve))}</b></td></tr></tbody></table>
      <p class="nota">De cada ₡100 apostados vuelven en promedio ₡${dec1(c.retorno * 100).replace(',0', '')}, con cualquier número que juegues. Los premios se pueden cobrar hasta 60 días después.</p>
      ${botonesMz([j])}
    </div>
    <div class="card">
      <h3>${I('cal')} Cómo le ha ido al ${j}</h3>
      <p class="sub">En los ${n.toLocaleString('es-CR')} sorteos desde enero de 2026.</p>
      <table class="tabla-modelo"><thead><tr><th>Salió</th><th>Veces</th><th>Azar</th><th>Última</th></tr></thead><tbody>
        ${fila(`<b>${j}</b> en orden`, h.orden, n / 1000)}
        ${formas > 1 ? fila('Los mismos 3, en cualquier orden', h.desorden, (n * formas) / 1000) : ''}
        ${fila(`Terminado en <b>${j.slice(1)}</b>`, h.finales, n / 100)}</tbody></table>
      <p class="nota">Que haya salido mucho o poco no cambia lo que sigue: cada sorteo empieza de cero.</p>
    </div></div>`;
}

function renderMzStats() {
  const T = state.monazos, hoy = L.hoyISO(), desde = T.rango ? L.addDias(hoy, -(T.rango - 1)) : '0000-00-00';
  const a = mzCache(`a|${T.rango}|${T.hora}|${hoy}`, () => Mz.analizar(T.sorteos.filter((s) => s.fecha >= desde && (!T.hora || s.hora === T.hora))));
  const seg = (act, val, ops, rot) => `<div class="seg seg-sm" role="group" aria-label="${rot}">${ops.map(([v, t]) => `<button class="${val === v ? 'on' : ''}" data-act="${act}" data-v="${v}">${t}</button>`).join('')}</div>`;
  const tools = `<div class="reg-tools"><p class="muted">${T.rango ? `Últimos ${T.rango} días` : 'Desde enero de 2026'} · ${a.n.toLocaleString('es-CR')} sorteos</p>
    <div class="lotto-segs">${seg('mzHora', T.hora, [['', 'Todos'], ...Mz.MZ.HORAS.map((h) => [h, L.fmtHora(h)])], 'Horario')}
    ${seg('mzRango', T.rango, [[30, '30 días'], [90, '90 días'], [0, 'Todo']], 'Periodo')}</div></div>`;
  if (!a.n) return tools + `<div class="empty">${I('chart')}<strong>Sin sorteos en este periodo</strong></div>`;
  const top = [...a.finales].sort((x, y) => y.veces - x.veces || x.atraso - y.atraso), frios = [...a.finales].sort((x, y) => y.atraso - x.atraso);
  const maxF = Math.max(1, top[0].veces), maxP = Math.max(1, ...a.pos.flat().map((x) => x.veces));
  const rep = (a.tipos.trio + a.tipos.pareja) / a.n;
  const chi = (obs, esp) => obs.reduce((s, o, i) => s + (o - esp[i]) ** 2 / esp[i], 0);
  const tipos = [a.tipos.distintos, a.tipos.pareja, a.tipos.trio], eTipos = [a.esperadosTipos.distintos, a.esperadosTipos.pareja, a.esperadosTipos.trio];
  // Con menos de 5 esperados por casilla la prueba chi-cuadrado no sirve
  const pruebas = [['Primer número', a.chi[0], 9, a.n / 10], ['Segundo número', a.chi[1], 9, a.n / 10], ['Tercer número', a.chi[2], 9, a.n / 10],
    ['Los 2 últimos', chi(a.finales.map((x) => x.veces), Array(100).fill(a.n / 100)), 99, a.n / 100], ['Distintos, pareja o triple', chi(tipos, eTipos), 2, eTipos[2]]]
    .filter(([, , , e]) => e >= 5).map(([t, x, gl]) => ({ t, x, gl, p: Lt.pChi2(x, gl) }));
  const umbral = 0.05 / Math.max(1, pruebas.length), raras = pruebas.filter((x) => x.p < umbral);
  const fmtP = (x) => (x < 0.001 ? '< 0,001' : x.toFixed(3).replace('.', ','));
  const atraso = (x) => (x.atraso >= a.n ? 'no ha salido' : x.atraso === 0 ? 'salió en el último' : `hace ${x.atraso} sorteo${x.atraso === 1 ? '' : 's'}`);
  return `${tools}
  <div class="kpis">
    <div class="kpi"><span>Sorteos analizados</span><strong>${a.n.toLocaleString('es-CR')}</strong><small>cada pareja final saldría ${dec1(a.n / 100)} veces por azar</small></div>
    <div class="kpi accent"><span>2 últimos que más salen</span><strong class="kpi-ball">${ball(top[0].n, 'sm', 'gold')} ${veces(top[0].veces)}</strong><small>le sigue el ${top[1].n} (${veces(top[1].veces)})</small></div>
    <div class="kpi"><span>2 últimos más atrasados</span><strong class="kpi-ball">${ball(frios[0].n, 'sm', '', '--c:#38bdf8')} ${frios[0].atraso >= a.n ? '—' : frios[0].atraso}</strong><small>${frios[0].atraso >= a.n ? 'no ha salido en el periodo' : 'sorteos sin salir · lo normal es cada 100'}</small></div>
    <div class="kpi"><span>Con números repetidos</span><strong>${pct(rep, 0)}</strong><small>parejas y triples · el azar da 28%</small></div>
  </div>
  <div class="stats-grid mz-dos">
    <div class="card mz-ancha">
      <h3>Cada número según su posición</h3>
      <p class="sub">Veces que salió cada número de primero, segundo y tercero. El azar daría ${dec1(a.n / 10)} en cada casilla.</p>
      <div class="mz-mapa"><span></span>${Array.from({ length: 10 }, (_, d) => `<b>${d}</b>`).join('')}
        ${a.pos.map((f, i) => `<span class="mz-pos">${['1.º', '2.º', '3.º'][i]}</span>${f.map((x) => { const pz = Math.round(18 + (x.veces / maxP) * 82); return `<span class="heat-cell ${pz > 55 ? 'dark' : ''}" style="--p:${x.veces ? pz : 0}%" data-tip="<b>${x.d}</b> de ${['primero', 'segundo', 'tercero'][i]}<br>${veces(x.veces)} · ${atraso(x)}">${x.veces}</span>`; }).join('')}`).join('')}</div>
    </div>
    <div class="card">
      <h3>${I('flame')} Los 2 últimos que más salen</h3>
      <p class="sub">Con estos se gana en "Orden + 2 últimos". La línea marca el azar (${dec1(a.n / 100)}).</p>
      <div class="bars top-bars" style="--ref:${(a.n / 100 / maxF) * 100}%">${top.slice(0, 10).map((x, i) => `
        <div class="bar-row" style="--c:${MZ_COL}" data-tip="<b>${x.n}</b> · ${veces(x.veces)}<br>${atraso(x)}">
          <span class="lbl"><span class="pos">${i + 1}</span>${ball(x.n, 'xs', 'gold')}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${((x.veces / maxF) * 100).toFixed(1)}%"></div><i class="bar-ref"></i></div>
          <span class="val"><b>${x.veces}</b></span></div>`).join('')}</div>
    </div>
    <div class="card">
      <h3>${I('snow')} Atrasados y repetidos</h3>
      <p class="sub">Los 2 últimos con más sorteos sin salir, y los números de 3 que ya se repitieron.</p>
      <div class="two-col">
        <div><span class="eyebrow mz-eye" style="color:#7dd3fc">${I('snow')} Atrasados</span>
          <div class="rank-list">${frios.slice(0, 8).map((x, i) => `<div class="rank-item"><span class="pos">${i + 1}</span>${ball(x.n, 'sm', '', '--c:#38bdf8')}<span class="info">${x.atraso >= a.n ? '<b>Sin salir</b>' : `<b>${x.atraso}</b> sorteos`}</span></div>`).join('')}</div></div>
        <div><span class="eyebrow mz-eye" style="color:var(--gold-2)">${I('refresh')} Repetidos</span>
          <div class="rank-list">${a.repetidos.length ? a.repetidos.slice(0, 8).map((x, i) => `<div class="rank-item"><span class="pos">${i + 1}</span><span class="mz-num">${x.n}</span><span class="info"><b>${veces(x.veces)}</b></span></div>`).join('') : '<p class="muted">Ninguno todavía.</p>'}</div></div>
      </div>
    </div>
    <div class="card"><h3>Distintos, parejas y triples</h3><p class="sub">Si te gusta jugar repetidos: solo se puede en Orden y en Orden + 2 últimos.</p>
      ${columnasEsp(tipos, eTipos, ['3 distintos', 'Una pareja', 'Triple'], 'sorteos', 'Tipo de número', MZ_COL)}</div>
    <div class="card">
      <h3>¿Hay algún patrón?</h3>
      <p class="sub">Pruebas chi-cuadrado contra el azar puro${pruebas.length > 1 ? `, con el umbral corregido por hacer ${pruebas.length} a la vez (p &lt; ${dec2(umbral)})` : ''}.</p>
      ${pruebas.length ? `<div class="veredicto ${raras.length ? 'warn' : 'ok'}">${I(raras.length ? 'alert' : 'check')}<p><b>${raras.length ? `Desviación en: ${raras.map((x) => x.t.toLowerCase()).join(', ')}.` : 'Se comporta como azar puro.'}</b>
        ${raras.length ? 'Vale la pena vigilarla, pero una sola prueba no demuestra un truco.' : 'Ninguna prueba encuentra algo que el azar no explique.'}</p></div>
      <table class="tabla-modelo"><thead><tr><th>Prueba</th><th>χ²</th><th>p</th></tr></thead>
        <tbody>${pruebas.map((x) => `<tr><td>${x.t}</td><td>${dec1(x.x)} <small class="faint">(${x.gl} gl)</small></td><td><b>${fmtP(x.p)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Hacen falta más sorteos para probarlo.</p>'}
    </div>
  </div>
  <div class="card metodo">
    <h3>${I('info')} De dónde salen los datos</h3>
    <ul>
      <li><b>Resultados:</b> API oficial de la JPS. Se buscan cada 5 minutos; si la JPS no responde se usa LotteryFool, después de 20 minutos.</li>
      <li><b>Historial:</b> aquí se muestra desde enero de 2026. El algoritmo usa todos los sorteos desde el primero, el 2 de octubre de 2019.</li>
      <li><b>Premios:</b> reglamento oficial de 3 Monazos. No hay sorteo el 1 de enero, de Jueves a Domingo Santo ni el 25 de diciembre, y el 24 y el 31 no hay el de la noche.</li>
    </ul>
  </div>`;
}

function renderMzResultados() {
  const T = state.monazos, idx = new Map(T.sorteos.map((s) => [claveMz(s), s])), ahora = Date.now();
  const dias = [...new Set(T.sorteos.map((s) => s.fecha))].reverse(), j = T.jugada && Mz.jugadaValida(T.modo, T.jugada) ? T.jugada : '';
  const celda = (fecha, hora) => {
    const s = idx.get(`${fecha}|${hora}`);
    if (!s) return `<td><span class="faint" ${juegaJPS(fecha, hora) ? '' : 'data-tip="Ese día no hubo sorteo"'}>${juegaJPS(fecha, hora) && Date.parse(`${fecha}T${hora}:00-06:00`) > ahora ? 'por jugar' : '—'}</span></td>`;
    const p = j ? Mz.premio(T.modo, j, s.numero) : 0;
    return `<td><span class="mz-num${p ? ' ok' : ''}" data-tip="${s.sorteo ? `Sorteo #${s.sorteo}` : 'Registrado a mano'}${p ? `<br>El ${j} habría ganado ${p}×` : ''}">${s.numero}</span></td>`;
  };
  return `<div class="reg-tools"><p class="muted">${T.sorteos.length.toLocaleString('es-CR')} sorteos desde enero de 2026${j ? ` · resaltando dónde habría ganado tu jugada <b>${j}</b> (${Mz.MODOS[T.modo].corto})` : ''}</p>
    <button class="btn btn-sm btn-ghost" data-act="mzManual">${I('edit')} Registrar a mano</button></div>
  <div class="table-wrap"><table class="hist mz-tabla">
    <thead><tr style="--c:${MZ_COL}"><th>Fecha</th>${Mz.MZ.HORAS.map((h) => `<th>${L.fmtHora(h)}</th>`).join('')}</tr></thead>
    <tbody>${dias.slice(0, T.ver).map((f) => `<tr class="${f === L.hoyISO() ? 'today' : ''}"><th scope="row">${L.fmtFecha(f)}</th>${Mz.MZ.HORAS.map((h) => celda(f, h)).join('')}</tr>`).join('')}</tbody>
  </table></div>
  ${dias.length > T.ver ? '<button class="btn btn-ghost btn-block" data-act="mzMas">Ver más días</button>' : ''}`;
}

async function sincronizarMonazos({ silencioso = false } = {}) {
  const T = state.monazos;
  if (T.sincronizando || store?.modo !== 'supabase') return;
  T.sincronizando = true;
  if (state.view === 'monazos') render();
  try {
    const r = await store.sincronizarMonazos();
    if (!silencioso) {
      if (r.reciente) toast('Se acaba de revisar; intenta de nuevo en un minuto', 'info');
      else if (r.pendientes === 0) toast('Todo al día: no falta ningún sorteo', 'ok');
      else if (r.insertados) toast(`Se cargaron ${r.insertados} resultado${r.insertados > 1 ? 's' : ''}`, 'ok');
      else toast(r.detalle?.esperando?.length ? 'La JPS todavía no publica el resultado' : 'Todo al día', 'info');
    }
    await recargar();
  } catch (e) { if (!silencioso) toast(e.message, 'error'); }
  T.sincronizando = false;
  if (state.view === 'monazos') render();
}
// Respaldo del cron: si el último sorteo debió salir hace 15+ min y no está, pedir revisión (máx. cada 5 min)
let ultimoAutoMz = 0;
function autoSincronizarMonazos() {
  const T = state.monazos;
  if (store?.modo !== 'supabase' || !T.sorteos?.length || Date.now() - ultimoAutoMz < 5 * 60000) return;
  const ant = Mz.sorteoAnterior(mzProx(), juegaJPS), ms = Date.now() - Date.parse(`${ant.fecha}T${ant.hora}:00-06:00`);
  if (claveMz(T.sorteos.at(-1)) >= claveMz(ant) || ms < 15 * 60000 || ms > 6 * 3600000) return;
  ultimoAutoMz = Date.now();
  sincronizarMonazos({ silencioso: true });
}

function modalMonazos() {
  const ant = Mz.sorteoAnterior(mzProx(), juegaJPS);
  const m = modal(`<form class="modal-form">
    <h3>Registrar resultado de 3 Monazos</h3>
    <p class="muted" style="font-size:13px">Solo si la carga automática falla. Cuando la JPS lo publique, el dato oficial lo corrige si hace falta.</p>
    <div class="grid2">
      <label class="field">Fecha<input class="input" id="mFecha" type="date" required value="${ant.fecha}" min="2026-01-01" max="${L.hoyISO()}"></label>
      <label class="field">Horario<select class="input" id="mHora">${Mz.MZ.HORAS.map((h) => `<option value="${h}"${h === ant.hora ? ' selected' : ''}>${L.fmtHora(h)}</option>`).join('')}</select></label>
    </div>
    <label class="field">Los 3 números, en orden<input class="input" id="mNum" inputmode="numeric" maxlength="3" required placeholder="682" autocomplete="off"></label>
    <p class="form-error" id="mErr"></p>
    <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary">Guardar</button></div>
  </form>`);
  $('form', m.el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#mErr', m.el), numero = $('#mNum', m.el).value.trim(), fecha = $('#mFecha', m.el).value, hora = $('#mHora', m.el).value;
    if (!/^\d{3}$/.test(numero)) { err.textContent = 'Escribe los 3 números juntos, por ejemplo 682.'; return; }
    if (!juegaJPS(fecha, hora)) { err.textContent = 'Ese día no hubo sorteo a esa hora.'; return; }
    if (Date.parse(`${fecha}T${hora}:00-06:00`) > Date.now()) { err.textContent = 'Ese sorteo todavía no se ha jugado.'; return; }
    try {
      const r = await conPin((pin) => store.guardarResultadoMonazos(pin, { fecha, hora, numero }));
      if (r === CANCEL) return;
      m.cerrar(); toast('Resultado guardado', 'ok'); await recargar();
    } catch (x) { err.textContent = x.message; }
  });
}

// ================================================================ Vista: GORDO NAVIDEÑO
const GORDO_MS = Date.parse(`${GORDO_2026.fecha}T${GORDO_2026.hora}:00-06:00`);
const pct = (x, d = 2) => `${(x * 100).toFixed(d).replace('.', ',')}%`;
const dec2 = (x) => x.toFixed(2).replace('.', ',');

async function cargarGordo(forzar = false) {
  if (!store || state.gordoCargando || (state.gordoA && !forzar)) return;
  state.gordoCargando = true; state.gordoErr = null;
  if (state.view === 'gordo') render();
  try {
    const d = await store.cargarGordo();
    state.gordo = d;
    state.gordoA = analizarGordo(d.frec, d.hist);
  } catch (e) { state.gordoErr = e.message || 'No se pudo cargar'; }
  state.gordoCargando = false;
  if (state.view === 'gordo') render();
  if (state.gordo && !state.gordo.ia) pedirOpinion(false, true);
}

async function pedirOpinion(nueva, silencioso = false) {
  if (state.iaPensando || !state.gordo) return;
  state.iaPensando = true;
  if (state.view === 'gordo') render();
  try {
    const j = await store.opinionIA(nueva);
    if (j.opinion) state.gordo.ia = j.opinion;
    if (nueva && j.reciente) toast(`La IA opinó hace poco. Podrás pedirle otra en ${j.espera_min} min`, 'info');
    else if (j.nueva && !silencioso) toast(`La IA ahora dice ${j.opinion.numero} serie ${j.opinion.serie}`, 'ok');
  } catch (e) { if (!silencioso) toast(e.message, 'error'); }
  state.iaPensando = false;
  if (state.view === 'gordo') render();
}

function htmlCuenta() {
  const ms = GORDO_MS - Date.now();
  if (ms <= 0) return `<div class="cd-done">${I('trophy')} ¡Ya se jugó! Revisa el resultado oficial en la JPS.</div>`;
  const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4);
  const u = (v, t) => `<div class="cd-u"><b>${String(v).padStart(2, '0')}</b><span>${t}</span></div>`;
  return u(d, d === 1 ? 'día' : 'días') + u(h, 'horas') + u(m, 'min');
}

/** Columnas de 0 a 9 con la línea de lo esperado por azar. */
function columnas(valores, esperado, rotulo, unidad = 'premios') {
  const max = Math.max(...valores, esperado) * 1.15;
  return `<div class="cols" role="img" aria-label="${esc(rotulo)}">
    <div class="cols-ref" style="--f:${esperado / max}"></div>
    ${valores.map((v, d) => `<div class="col" data-tip="<b>${rotulo} ${d}</b><br>${v} ${unidad} · esperado ${dec2(esperado)}">
      <span class="col-v">${v}</span><div class="col-bar" style="height:${(v / max) * 100}%"></div><span class="col-l">${d}</span></div>`).join('')}
  </div>
  <div class="legend"><span><i class="ref-sw"></i>Esperado si fuera azar puro: ${dec2(esperado)} por dígito</span></div>`;
}

function renderGordo() {
  const head = `<div class="page-head"><div><h1>Gordo Navideño ${GORDO_2026.anio}</h1>
    <p>Predicción estadística, la opinión de una IA y la historia del premio mayor.</p></div></div>`;
  if (state.gordoErr) {
    return head + `<div class="empty">${I('alert')}<strong>No se pudo cargar el Gordo</strong><p>${esc(state.gordoErr)}</p>
      ${store?.modo === 'local' ? '' : '<button class="btn btn-primary" data-act="gordoRecargar">Reintentar</button>'}</div>`;
  }
  const a = state.gordoA;
  if (!a) return `<div class="loading"><div class="balls">${ball('3', 'md', 'gold')}${ball('0', 'md', 'gold')}${ball('?', 'md', 'gold')}</div><p>Calculando probabilidades…</p></div>`;
  const p = a.prediccion;
  const ia = state.gordo.ia;
  const anios = (n) => a.historico.filter((h) => h.numero === n).map((h) => h.anio).sort((x, y) => x - y);

  // Mapa de calor 00–99 (secuencial dorado: 0, 1, 2, 3 premios)
  const maxV = Math.max(...a.veces);
  const nivel = (c) => (c ? Math.round(22 + (c / maxV) * 78) : 0);
  const heat = a.veces.map((c, i) => {
    const n = L.pad2(i), ys = anios(n);
    const marca = n === p.numero ? ' pick' : ia && n === ia.numero ? ' pick-ia' : '';
    return `<span class="heat-cell gold-heat${nivel(c) > 55 ? ' dark' : c ? ' on' : ''}${marca}" style="--p:${nivel(c)}%"
      data-tip="<b>${n}</b> · ${c ? `${c} ${c === 1 ? 'premio' : 'premios'}` : 'nunca ha salido'}${ys.length ? `<br>Años: ${ys.join(', ')}` : c ? '<br>Año sin dato confiable' : ''}<br>Modelo: ${pct(a.pModelo[i])}">${n}</span>`;
  }).join('');

  const tTerm = a.pruebaTerm, tDec = a.pruebaDec;
  const azar = tTerm.p > 0.05 && tDec.p > 0.05;
  const filaQ = (q, etiqueta) => `<div class="rank-item">${ball(q.numero, 'sm', 'gold')}
    <span class="info"><b>${q.numero}</b> · serie <b class="mono">${q.serie}</b><br>${etiqueta}</span><span class="badge gold">${pct(q.p)}</span></div>`;

  return `
  <section class="gordo-hero">
    <div class="gh-info">
      <span class="eyebrow gold">${I('trophy')} Sorteo extraordinario · JPS</span>
      <h1>Gordo Navideño <span>${GORDO_2026.anio}</span></h1>
      <p class="gh-fecha">${I('cal')} Domingo 20 de diciembre · 7:30 p. m.</p>
      <div class="countdown" id="gordoCuenta" aria-live="off">${htmlCuenta()}</div>
      <p class="gh-nota">${a.N} premios mayores analizados (${a.desde}–${a.hasta}).</p>
    </div>
    <div class="gh-pick">
      <span class="eyebrow">Pick del estadístico</span>
      ${ball(p.numero, 'xl', 'gold')}
      <div class="serie-tag">Serie <b>${p.serie}</b></div>
      <p>${a.eb.num.peso > 0 ? `El modelo le da <b>${pct(p.pModelo)}</b> contra <b>1%</b> del azar puro.`
        : `Todos tienen <b>1%</b>: el modelo no encuentra favoritos. Va el que más ha ganado (${p.veces} veces).`}</p>
    </div>
  </section>

  <div class="gordo-honest">${I('info')}<p><b>Siendo honestos:</b> cada número tiene <b>1 en 100</b> de salir y con la serie exacta <b>1 en 100 000</b>.
    Los datos históricos no muestran ningún patrón (lo explicamos abajo). Esto es para jugar en grupo y divertirse; jueguen con medida.</p></div>

  <div class="stats-grid">
    <div class="card ia-card">
      <div class="card-top"><h3>${I('spark')} La IA opina</h3>
        <button class="btn btn-sm" data-act="gordoIA" ${state.iaPensando ? 'disabled' : ''}>${I('refresh', state.iaPensando ? 'spin' : '')} Nueva opinión</button></div>
      <p class="sub">Una IA gratuita recibe las mismas estadísticas y razona su propio número.</p>
      ${ia ? `<div class="ia-pick">${ball(ia.numero, 'lg', '', '--c:var(--violet)')}
          <div><span class="eyebrow">Su número</span><strong>${esc(ia.numero)}</strong><div class="serie-tag violet">Serie <b>${esc(ia.serie)}</b></div></div></div>
        <blockquote class="ia-texto${state.iaPensando ? ' dim' : ''}">${esc(ia.texto)}</blockquote>
        <small class="faint">${esc(ia.proveedor)} · ${esc(ia.modelo)} · ${haceCuanto(ia.created_at)}</small>`
      : state.iaPensando ? `<div class="empty">${I('spark', 'spin')}<strong>La IA está pensando…</strong><p>Puede tardar unos segundos.</p></div>`
      : `<div class="empty">${I('spark')}<strong>Aún no hay opinión</strong><button class="btn btn-primary" data-act="gordoIA">Preguntarle a la IA</button></div>`}
    </div>

    <div class="card">
      <h3>Quiniela del grupo</h3>
      <p class="sub">Seis combinaciones para repartir: el pick y cinco sorteadas con el modelo (siempre las mismas este año).</p>
      <div class="rank-list hit-list">
        ${filaQ({ numero: p.numero, serie: p.serie, p: p.pModelo }, 'Pick del estadístico')}
        ${a.quiniela.map((q, i) => filaQ(q, `Combinación ${i + 2}`)).join('')}
      </div>
    </div>

    <div class="card">
      <h3>Premios mayores por número</h3>
      <p class="sub">Cuántas veces ganó cada número del 00 al 99 (${a.desde}–${a.hasta}). Toca o pasa el mouse para ver los años.</p>
      <div class="heat">${heat}</div>
      <div class="legend heat-legend">${[0, 1, 2, 3].filter((k) => k <= maxV).map((k) =>
        `<span><i style="--p:${nivel(k)}%"></i>${k === 0 ? 'Nunca' : `${k} ${k === 1 ? 'vez' : 'veces'}`} <b>${a.veces.filter((c) => c === k).length}</b></span>`).join('')}
        <span><i class="m-pick"></i>Pick</span>${ia ? '<span><i class="m-ia"></i>IA</span>' : ''}</div>
    </div>

    <div class="card">
      <h3>¿Hay algún patrón?</h3>
      <p class="sub">Pruebas estadísticas contra el azar puro (si p &gt; 0,05 no hay evidencia de favoritos).</p>
      <div class="veredicto ${azar ? 'ok' : 'warn'}">${I(azar ? 'check' : 'alert')}<p><b>${azar ? 'Se comporta como azar puro.' : 'Hay una desviación, pero con pocos datos.'}</b>
        Terminaciones: χ² = ${dec2(tTerm.chi2)}, p = ${dec2(tTerm.p)}. Decenas: χ² = ${dec2(tDec.chi2)}, p = ${dec2(tDec.p)}.</p></div>
      <table class="tabla-poisson">
        <thead><tr><th>Premios por número</th><th>Números (real)</th><th>Esperado por azar</th></tr></thead>
        <tbody>${a.dispersion.map((x) => `<tr><td>${x.veces === 0 ? 'Nunca' : x.veces}</td><td><b>${x.observado}</b></td><td>${x.esperado.toFixed(1).replace('.', ',')}</td></tr>`).join('')}</tbody>
      </table>
      <p class="nota">Que ${a.calientes.join(', ')} hayan ganado ${maxV} veces es normal: con ${a.N} sorteos el azar ya espera unos
        ${a.dispersion[maxV].esperado.toFixed(1).replace('.', ',')} números así. Pares ${a.pares} · impares ${a.N - a.pares} · bajos (00–49) ${a.bajos} · altos ${a.N - a.bajos}.</p>
    </div>

    <div class="card">
      <h3>Terminaciones</h3>
      <p class="sub">Premios según el último dígito del número.</p>
      ${columnas(a.term, tTerm.esperado, 'Terminación')}
    </div>
    <div class="card">
      <h3>Decenas</h3>
      <p class="sub">Premios según el primer dígito (0 = del 00 al 09).</p>
      ${columnas(a.dec, tDec.esperado, 'Decena')}
    </div>

    <div class="card">
      <h3>Series ganadoras</h3>
      <p class="sub">Dígito por posición en las ${a.series.length} series conocidas. La serie del pick toma el más frecuente de cada posición.</p>
      <div class="serie-grid">${a.posiciones.map((c, pos) => {
        const mx = Math.max(...c);
        return `<div class="serie-row"><span class="lbl">${['Centena', 'Decena', 'Unidad'][pos]}</span>${c.map((v, d) =>
          `<span class="heat-cell gold-heat${v === mx ? ' dark' : v ? ' on' : ''}" style="--p:${v ? Math.round(22 + (v / mx) * 78) : 0}%" data-tip="<b>${d}</b> en ${['centenas', 'decenas', 'unidades'][pos]}: ${v} ${v === 1 ? 'vez' : 'veces'}">${d}</span>`).join('')}</div>`;
      }).join('')}</div>
    </div>

    <div class="card">
      <h3>Historial del premio mayor</h3>
      <p class="sub">Años con dato confirmado en dos o más fuentes. Otros años cuentan en las frecuencias.</p>
      <div class="gordo-hist">${a.historico.map((h) => `<div class="gh-row"><span class="y">${h.anio}</span>${ball(h.numero, 'xs', 'gold')}<span class="s">${h.serie ? `serie <b>${h.serie}</b>` : '<i>—</i>'}</span></div>`).join('')}</div>
    </div>
  </div>

  <div class="card metodo">
    <h3>${I('info')} Cómo se calculó</h3>
    <ul>
      <li><b>Datos:</b> los ${a.N} premios mayores desde ${a.desde} (frecuencias publicadas por la prensa con datos de la JPS) y ${a.series.length} series confirmadas.</li>
      <li><b>Modelo bayesiano empírico (Dirichlet–multinomial):</b> el mismo del Lotto. Los propios datos deciden cuánto pesa la historia: solo se le cree si explica los premios mejor que el azar puro.
        Con los ${a.N} sorteos, la historia pesa <b>${pct(a.eb.num.peso, 0)}</b> en los números, <b>${pct(a.eb.term.peso, 0)}</b> en las terminaciones y <b>${pct(a.eb.dec.peso, 0)}</b> en las decenas${a.eb.num.peso || a.eb.term.peso || a.eb.dec.peso ? '' : ': ningún número tiene ventaja real, así que todos quedan en 1%'}.</li>
      <li><b>Pick:</b> ${a.eb.num.peso > 0 ? `el número con mayor probabilidad del modelo (${p.numero}).` : `como todos empatan, se escoge el que más veces ha ganado (${p.numero}, ${p.veces} veces). No tiene más probabilidad: es la elección para divertirse.`}
        La serie toma el dígito más frecuente de cada posición. La quiniela se sortea con el modelo, con una semilla fija por año.</li>
      <li><b>Pruebas:</b> chi-cuadrado para terminaciones y decenas, y una comparación con la distribución de Poisson: si el sorteo es justo, así deberían verse los números.</li>
      <li><b>IA:</b> modelo de lenguaje gratuito (Pollinations). Recibe solo estas estadísticas; no tiene información secreta.</li>
    </ul>
    <p class="faint">Fuentes: JPS, La Nación, Teletica, Telediario, El Observador, Diario Extra y La Teja.</p>
  </div>`;
}

function renderCardModelo(m = modeloPara(L.addDias(L.hoyISO(), 1))) {
  const fila = (nombre, x) => `<tr><td>${esc(nombre)}</td><td><b>${x.salidas}</b></td><td>${x.esperadas.toFixed(1).replace('.', ',')}</td>
    <td><span class="ef ${x.efecto > 1.02 ? 'up' : x.efecto < 0.98 ? 'down' : ''}">${fmtEf(x.efecto)}</span></td></tr>`;
  const rango = (k) => (k === 'fuera' ? 99 : +k[0] * 3 + ['arriba', 'medio', 'abajo'].indexOf(k.split('|')[1] || ''));
  const orden = (t) => Object.entries(t).filter(([, x]) => x.esperadas >= 0.5).sort((a, b) => rango(a[0]) - rango(b[0]) || a[0].localeCompare(b[0]));
  const jal = orden(m.jal).filter(([k]) => k !== 'fuera');
  return `<div class="card">
    <h3>Lo que dicen los datos del grupo</h3>
    <p class="sub">Cuántas veces salieron los números según su situación, contra lo que daría el azar. Esto es lo que usa el pronóstico para escoger "el más probable".</p>
    <table class="tabla-modelo">
      <thead><tr><th>Situación del número</th><th>Salieron</th><th>Azar</th><th>Efecto</th></tr></thead>
      <tbody>
        ${jal.length ? jal.map(([k, x]) => fila(L.nombreCeldaJal(k), x)).join('') + (m.jal.fuera ? fila(L.nombreCeldaJal('fuera'), m.jal.fuera) : '')
          : `<tr><td colspan="4" class="muted">Importa las jaladeras para medir cuánto aciertan.</td></tr>`}
        ${orden(m.rec).map(([k, x]) => fila(L.nombreCeldaRec(k), x)).join('')}
      </tbody>
    </table>
    <p class="nota">Efecto ×1,30 = sale 30% más de lo esperado. Se calcula con ${m.nJal} sorteos con jaladera y ${m.nRec} con historial de 30 días, y se acerca a ×1 cuando hay pocos datos.</p>
  </div>`;
}

// ================================================================ Vista: JALADERAS
/** Elegir, crear, renombrar y eliminar jaladeras. */
function renderGestionJal() {
  const act = listaPorId(state.jalId);
  return `<section class="jal-gest">
    ${renderInterruptor()}
    <div class="jg-acc">
      <button class="btn btn-sm btn-primary" data-act="nuevaJal">${I('plus')} Agregar jaladera</button>
      ${act ? `<button class="btn btn-sm" data-act="renombrarJal">${I('edit')} Cambiar alias de «${esc(act.nombre)}»</button>` : ''}
      ${state.listas.length > 1 ? `<button class="btn btn-sm btn-ghost danger" data-act="borrarJal">${I('trash')} Eliminar «${esc(act.nombre)}»</button>` : ''}
    </div>
    <p class="hint">Cada quien elige su jaladera en su teléfono o computadora: cambiarla no se la cambia a los demás.</p>
  </section>`;
}

function renderJaladeras() {
  const claves = Object.keys(state.jal).filter((n) => state.jal[n].length);
  if (!claves.length && !state.jalLlenar) {
    return `<div class="page-head"><div><h1>Jaladeras</h1><p>La lista de números que "jala" cada número.</p></div></div>
      ${renderGestionJal()}
      <div class="empty" style="padding:36px 20px">${I('upload')}<strong>Esta jaladera todavía está vacía</strong>
        <p>Sube tu archivo de Excel (.xlsx, .xls o .csv) con la jaladera de cada número, o llénala a mano.</p>
        <div class="row" style="justify-content:center;gap:8px"><button class="btn btn-primary" data-act="importar">${I('upload')} Importar Excel</button>
        <button class="btn" data-act="llenarJal">${I('edit')} Llenar a mano</button></div>
        ${formatosAyuda()}
      </div>`;
  }
  const q = L.normNum(state.jalBuscar);
  const qRaw = state.jalBuscar.trim();
  const cards = [];
  for (let i = 0; i < 100; i++) {
    const n = L.pad2(i);
    const lista = state.jal[n] || [];
    if (qRaw && !(n === q || lista.includes(q))) continue;
    cards.push(`<button class="jcard ${lista.length ? '' : 'vacia'}" data-act="editJal" data-n="${n}">
      <div class="jcard-head">${ball(n, 'sm', n === q ? 'gold' : '')}<span>${lista.length ? `${lista.length} números` : 'Sin lista'}</span>${I('edit')}</div>
      ${lista.length ? `<div class="chips chips-sm">${lista.map((x) => `<span class="chip ${q && x === q ? 'hl' : ''}">${x}</span>`).join('')}</div>` : ''}
    </button>`);
  }
  return `
    <div class="page-head">
      <div><h1>Jaladeras</h1><p>${state.listas.length > 1 ? `${esc(listaPorId(state.jalId).nombre)}: ` : ''}${claves.length} números con lista. Toca una tarjeta para editarla.</p></div>
      <div class="toolbar">
        <label class="search">${I('search')}<input class="input" id="jalBuscar" inputmode="numeric" maxlength="2" placeholder="Buscar número" value="${esc(state.jalBuscar)}" autocomplete="off"></label>
        <button class="btn" data-act="importar">${I('upload')} Importar Excel</button>
      </div>
    </div>
    ${renderGestionJal()}
    ${qRaw ? `<p class="muted" style="margin:-6px 0 14px">Mostrando el ${esc(q || qRaw)} y las listas donde aparece (${cards.length}).</p>` : ''}
    <div class="jgrid">${cards.join('') || '<div class="empty">Sin coincidencias.</div>'}</div>`;
}

function formatosAyuda() {
  return `<div class="formats">
    <div class="format"><b>Por filas (recomendado)</b>El número en la primera columna y su jaladera a la derecha.
      <table class="mini-table"><tr><td>43</td><td>12</td><td>34</td><td>56</td><td>…</td></tr><tr><td>44</td><td>07</td><td>19</td><td>88</td><td>…</td></tr></table></div>
    <div class="format"><b>Lista en una celda</b>Los números separados por guion, coma o espacio.
      <table class="mini-table"><tr><td>43</td><td>12-34-56-78</td></tr><tr><td>44</td><td>07, 19, 88</td></tr></table></div>
    <div class="format"><b>Por columnas</b>Encabezados 00 a 99 y la lista de cada número hacia abajo.
      <table class="mini-table"><tr><td>00</td><td>01</td><td>02</td><td>…</td></tr><tr><td style="background:none;font-weight:400">15</td><td style="background:none;font-weight:400">22</td><td style="background:none;font-weight:400">40</td><td style="background:none;font-weight:400">…</td></tr></table></div>
  </div>`;
}

// ================================================================ Vista: AJUSTES
function renderAjustes() {
  const paises = [...new Set(state.sorteos.map((s) => s.pais))];
  return `
    <div class="page-head"><div><h1>Ajustes</h1><p>Sorteos, carga automática y el PIN del grupo.</p></div></div>
    <div class="settings">
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:4px"><h3>Sorteos</h3>
          <button class="btn btn-sm btn-primary" data-act="nuevoSorteo">${I('plus')} Agregar sorteo</button></div>
        <p class="sub">El pronóstico usa los sorteos anteriores del mismo país. El primero del día usa los del día anterior.</p>
        ${paises.map((p) => {
          const lista = state.sorteos.filter((s) => s.pais === p).sort((a, b) => a.hora.localeCompare(b.hora));
          return `<div class="sgroup" style="--c:${lista[0].color}"><h4><i></i>${esc(p)}</h4>
            ${lista.map((s) => `<div class="srow ${s.activo ? '' : 'off'}">
              <span class="sdot" style="--c:${s.color}">${I('clock')}</span>
              <div class="info"><b>${L.fmtHora(s.hora)}${s.nombre ? ` · ${esc(s.nombre)}` : ''}</b>
                <small>${s.activo ? 'Activo' : 'Pausado (no aparece en Hoy)'}</small></div>
              <button class="icon-btn" data-act="editarSorteo" data-id="${s.id}" aria-label="Editar">${I('edit')}</button>
              <button class="icon-btn" data-act="borrarSorteo" data-id="${s.id}" aria-label="Borrar" style="color:var(--red)">${I('trash')}</button>
            </div>`).join('')}
          </div>`;
        }).join('') || '<div class="empty">No hay sorteos.</div>'}
      </div>
      <div style="display:grid;gap:14px">
        <div class="card">
          <h3>PIN del grupo</h3>
          <p class="sub">Cualquiera con el enlace puede ver. Para registrar o cambiar datos se pide el PIN.</p>
          <div class="row">
            <button class="btn" data-act="cambiarPin">${I('lock')} ${state.tienePin === false ? 'Crear PIN' : 'Cambiar PIN'}</button>
            ${pref.get('pin') ? `<button class="btn btn-ghost" data-act="olvidarPin">Olvidar PIN en este equipo</button>` : ''}
          </div>
        </div>
        ${store.modo === 'supabase' ? renderCardSync() : ''}
        <div class="card">
          <h3>Datos</h3>
          <div class="info-list">
            <span>Almacenamiento: <b>${store.modo === 'supabase' ? 'En la nube, compartido y en vivo' : 'Local (solo este navegador)'}</b></span>
            <span>Resultados guardados: <b>${state.resultados.length}</b></span>
            <span>Jaladeras: <b>${state.listas.map((l) => esc(l.nombre)).join(' · ')}</b></span>
          </div>
          <div class="row" style="margin-top:14px"><button class="btn" data-act="importar">${I('upload')} Importar Excel de jaladeras</button></div>
        </div>
      </div>
    </div>`;
}

// ---- Carga automática
const esPaisAuto = (p) => ['costa rica', 'nicaragua'].includes(p.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase());
function haceCuanto(iso) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h ${min % 60 ? `${min % 60} min` : ''}`.trim();
  return `el ${L.fmtFecha(iso.slice(0, 10))}`;
}
const refSorteo = (x) => `${esc(x.pais)} ${L.fmtHora(x.hora)} · ${L.fmtFecha(x.fecha)}`;

function renderCardSync() {
  const u = state.sync;
  const d = u?.detalle || {};
  const fuentes = Object.entries(d.fuentes || {});
  const avisos = [
    ...(d.diferencias || []).map((x) => `${refSorteo(x)}: registrado <b>${esc(x.registrado)}</b>, la página dice <b>${esc(x.fuente)}</b>`),
    ...(d.conflictos || []).map((x) => `${refSorteo(x)}: las páginas no coinciden (${Object.entries(x.votos || {}).map(([f, n]) => `${esc(f)} ${esc(n)}`).join(', ')}). Regístralo a mano.`),
    ...(u?.errores || []).map((e) => esc(e)),
  ];
  return `<div class="card">
    <div class="row" style="justify-content:space-between;margin-bottom:4px">
      <h3><span class="pulse-dot"></span>Carga automática</h3>
      <button class="btn btn-sm" data-act="sincronizar" ${state.sincronizando ? 'disabled' : ''}>${I('refresh', state.sincronizando ? 'spin' : '')} ${state.sincronizando ? 'Buscando…' : 'Buscar ahora'}</button>
    </div>
    <p class="sub">Cada 5 minutos (de 11 AM a 11 PM) se buscan los resultados de Nicaragua y Costa Rica y se guardan solos. Nunca reemplaza lo que alguien registró a mano.</p>
    <div class="info-list">
      ${u ? `<span>Última revisión: <b>${haceCuanto(u.created_at)}</b></span>
        ${d.insertados?.length ? `<span>Encontró: <b>${d.insertados.map((x) => `${esc(x.pais)} ${L.fmtHora(x.hora)} → ${esc(x.numero)}`).join(' · ')}</b></span>` : ''}
        ${d.esperando?.length ? `<span>Esperando publicación: <b>${d.esperando.length}</b> sorteo${d.esperando.length > 1 ? 's' : ''}</span>` : ''}
        ${fuentes.length ? `<span class="src-list">${fuentes.map(([f, e]) => `<i class="${e.startsWith('ok') ? 'ok' : 'off'}" data-tip="${esc(e.startsWith('ok') ? 'Respondió' : 'No respondió: ' + e)}">${esc(f)}</i>`).join('')}</span>` : ''}`
      : '<span>Aún no hay revisiones.</span>'}
    </div>
    ${avisos.length ? `<div class="sync-warn">${I('alert')}<div>${avisos.map((a) => `<p>${a}</p>`).join('')}</div></div>` : ''}
  </div>`;
}

async function sincronizar({ silencioso = false } = {}) {
  if (state.sincronizando || store?.modo !== 'supabase') return;
  state.sincronizando = true;
  if (!silencioso && state.view === 'ajustes') render();
  try {
    const r = await store.sincronizar();
    const n = r.insertados ?? r.ultima?.insertados ?? 0;
    if (!silencioso) {
      if (r.reciente) toast('Se acaba de revisar; intenta de nuevo en un minuto', 'info');
      else if (r.pendientes === 0) toast('Todo al día: no falta ningún resultado', 'ok');
      else if (n) toast(`Se cargaron ${n} resultado${n > 1 ? 's' : ''}`, 'ok');
      else toast('Todavía no publican los resultados pendientes', 'info');
    }
    await recargar();
  } catch (e) { if (!silencioso) toast(e.message, 'error'); }
  state.sincronizando = false;
  if (state.view === 'ajustes') render();
}

// Respaldo del cron: si un sorteo ya debió salir hace 15+ min y no está, pedir una revisión (máx. cada 5 min)
let ultimoAuto = 0;
function autoSincronizar() {
  if (store?.modo !== 'supabase' || Date.now() - ultimoAuto < 5 * 60000) return;
  const hoy = L.hoyISO();
  const falta = activos().some((s) => esPaisAuto(s.pais) && !resDe(hoy, s.id)
    && L.minutosPara(hoy, s.hora) <= -15 && L.minutosPara(hoy, s.hora) > -180);
  if (!falta) return;
  ultimoAuto = Date.now();
  sincronizar({ silencioso: true });
}

// ================================================================ Modales
function modal(html, { onClose, wide } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  $('#modalRoot').appendChild(wrap);
  let cerrado = false;
  const cerrar = () => {
    if (cerrado) return; cerrado = true;
    document.removeEventListener('keydown', onKey);
    wrap.classList.add('closing');
    setTimeout(() => wrap.remove(), 140);
    onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') cerrar(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) cerrar(); });
  $$('[data-close]', wrap).forEach((b) => b.addEventListener('click', cerrar));
  setTimeout(() => $('input:not([type=checkbox]):not([type=hidden]), textarea, .btn-primary', wrap)?.focus(), 40);
  return { el: wrap, cerrar };
}
const modalAbierto = () => !!$('#modalRoot').children.length;

function confirmar({ titulo, texto, boton = 'Borrar', peligro = true }) {
  return new Promise((res) => {
    let ok = false;
    const m = modal(`<div class="modal-form">
      <div class="modal-icon ${peligro ? 'red' : ''}">${I(peligro ? 'trash' : 'info')}</div>
      <h3>${titulo}</h3><p class="muted">${texto}</p>
      <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button>
        <button class="btn ${peligro ? 'btn-danger' : 'btn-primary'}" id="okBtn">${boton}</button></div></div>`,
    { onClose: () => res(ok) });
    $('#okBtn', m.el).addEventListener('click', () => { ok = true; m.cerrar(); });
  });
}

function modalPedirPin() {
  return new Promise((res) => {
    let pin = null;
    const m = modal(`<form class="modal-form">
      <div class="modal-icon">${I('lock')}</div>
      <h3>PIN del grupo</h3>
      <p class="muted">Para guardar o cambiar datos escribe el PIN que comparten en el grupo.</p>
      <input type="password" id="pinIn" class="input input-lg" autocomplete="current-password" placeholder="••••" required>
      <label class="check"><input type="checkbox" id="pinRec" checked> Recordar en este equipo</label>
      <p class="form-error" id="pinErr"></p>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cancelar</button>
        <button class="btn btn-primary" id="pinOk">Continuar</button></div>
    </form>`, { onClose: () => res(pin) });
    $('form', m.el).addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = $('#pinIn', m.el).value;
      const btn = $('#pinOk', m.el);
      btn.disabled = true; btn.textContent = 'Verificando…';
      let ok = false, msg = 'PIN incorrecto. Inténtalo de nuevo.';
      try { ok = await store.verificarPin(v); } catch (ex) { msg = ex.code === 'BLOQUEADO' ? ex.message : 'No se pudo verificar. Revisa tu conexión.'; }
      if (ok) {
        pref.del('pin'); pref.set('pin', v, $('#pinRec', m.el).checked);
        pin = v; m.cerrar();
      } else {
        $('#pinErr', m.el).textContent = msg;
        btn.disabled = false; btn.textContent = 'Continuar';
        $('#pinIn', m.el).select();
      }
    });
  });
}

function modalPin(cambiar) {
  return new Promise((res) => {
    let ok = false;
    const m = modal(`<form class="modal-form">
      <div class="modal-icon">${I('lock')}</div>
      <h3>${cambiar ? 'Cambiar PIN del grupo' : 'Crea el PIN del grupo'}</h3>
      <p class="muted">${cambiar ? 'Escribe el PIN actual y el nuevo.' : 'Es la primera vez que se guardan datos. Inventa un PIN y compártelo solo con tus compañeros: se pedirá para registrar resultados.'}</p>
      ${cambiar ? '<label class="field">PIN actual<input type="password" id="pinA" class="input" autocomplete="current-password" required></label>' : ''}
      <div class="grid2">
        <label class="field">PIN nuevo<input type="password" id="pinN" class="input" minlength="4" maxlength="64" autocomplete="new-password" required></label>
        <label class="field">Repetir<input type="password" id="pinR" class="input" minlength="4" maxlength="64" autocomplete="new-password" required></label>
      </div>
      <p class="form-error" id="pinErr"></p>
      <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cancelar</button>
        <button class="btn btn-primary" id="pinOk">${cambiar ? 'Cambiar PIN' : 'Crear PIN'}</button></div>
    </form>`, { onClose: () => res(ok) });
    $('form', m.el).addEventListener('submit', async (e) => {
      e.preventDefault();
      const n = $('#pinN', m.el).value, r = $('#pinR', m.el).value;
      const err = $('#pinErr', m.el);
      if (n.length < 4) { err.textContent = 'Usa al menos 4 caracteres.'; return; }
      if (n !== r) { err.textContent = 'Los PIN no coinciden.'; return; }
      const btn = $('#pinOk', m.el); btn.disabled = true;
      try {
        await store.establecerPin(cambiar ? $('#pinA', m.el).value : '', n);
        pref.del('pin'); pref.set('pin', n, true);
        state.tienePin = true; ok = true; m.cerrar();
        toast(cambiar ? 'PIN cambiado' : 'PIN creado. ¡Compártelo con el grupo!', 'ok');
      } catch (ex) {
        err.textContent = ex instanceof PinError && ex.code === 'PIN' ? 'El PIN actual no es correcto.' : ex.message;
        btn.disabled = false;
      }
    });
  });
}

/** Ejecuta fn(pin) pidiendo el PIN si hace falta. Devuelve CANCEL si el usuario cancela. */
async function conPin(fn) {
  if (state.tienePin !== true) {
    state.tienePin = await store.tienePin();
    if (!state.tienePin) { if (!(await modalPin(false))) return CANCEL; }
  }
  let pin = pref.get('pin');
  for (let i = 0; i < 3; i++) {
    if (!pin) { pin = await modalPedirPin(); if (!pin) return CANCEL; }
    try { return await fn(pin); } catch (e) {
      if (e instanceof PinError && e.code === 'PIN') { pref.del('pin'); pin = null; toast('El PIN cambió o es incorrecto', 'error'); continue; }
      if (e instanceof PinError && e.code === 'SIN_PIN') { state.tienePin = false; return conPin(fn); }
      throw e;
    }
  }
  return CANCEL;
}

const COLORES = ['#38bdf8', '#f43f5e', '#34d399', '#a78bfa', '#fb923c', '#facc15', '#f472b6', '#2dd4bf'];
function modalSorteo(s) {
  const nuevo = !s;
  s = s || { pais: '', hora: '', nombre: '', color: COLORES[2], activo: true };
  const paises = [...new Set(state.sorteos.map((x) => x.pais))];
  const m = modal(`<form class="modal-form">
    <h3>${nuevo ? 'Agregar sorteo' : 'Editar sorteo'}</h3>
    <div class="grid2">
      <label class="field">País o lotería<input class="input" id="sPais" list="paisesDL" required maxlength="40" value="${esc(s.pais)}" placeholder="Ej. Honduras"></label>
      <label class="field">Hora<input class="input" id="sHora" type="time" required value="${esc(s.hora)}"></label>
    </div>
    <datalist id="paisesDL">${paises.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
    <label class="field">Nombre (opcional)<input class="input" id="sNombre" maxlength="40" value="${esc(s.nombre)}" placeholder="Ej. Diaria, Tica, Juega 3…"></label>
    <div class="field">Color
      <div class="swatches">${COLORES.map((c) => `<button type="button" class="swatch ${c === s.color ? 'on' : ''}" style="--sw:${c}" data-c="${c}" aria-label="Color ${c}"></button>`).join('')}
        <input type="color" id="sColor" value="${esc(s.color)}" aria-label="Otro color"></div>
    </div>
    <label class="check"><input type="checkbox" id="sActivo" ${s.activo ? 'checked' : ''}> Activo (aparece en Hoy y en el pronóstico)</label>
    <p class="muted" style="font-size:13px">Los sorteos del mismo país forman una cadena: cada uno se pronostica con los anteriores del día.</p>
    <p class="form-error" id="sErr"></p>
    <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="sOk">Guardar</button></div>
  </form>`);
  const el = m.el;
  const setColor = (c) => { $('#sColor', el).value = c; $$('.swatch', el).forEach((b) => b.classList.toggle('on', b.dataset.c === c)); };
  $$('.swatch', el).forEach((b) => b.addEventListener('click', () => setColor(b.dataset.c)));
  $('#sColor', el).addEventListener('input', (e) => setColor(e.target.value));
  $('#sPais', el).addEventListener('change', (e) => {
    const ex = state.sorteos.find((x) => x.pais.toLowerCase() === e.target.value.trim().toLowerCase());
    if (ex && nuevo) { e.target.value = ex.pais; setColor(ex.color); }
  });
  $('form', el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const datos = { id: s.id, pais: $('#sPais', el).value.trim(), hora: $('#sHora', el).value, nombre: $('#sNombre', el).value.trim(), color: $('#sColor', el).value, activo: $('#sActivo', el).checked };
    if (!datos.pais || !datos.hora) { $('#sErr', el).textContent = 'País y hora son obligatorios.'; return; }
    $('#sOk', el).disabled = true;
    try {
      const r = await conPin((pin) => store.guardarSorteo(pin, datos));
      if (r === CANCEL) { $('#sOk', el).disabled = false; return; }
      m.cerrar(); toast(nuevo ? 'Sorteo agregado' : 'Sorteo actualizado', 'ok'); await recargar();
    } catch (ex) { $('#sErr', el).textContent = ex.message; $('#sOk', el).disabled = false; }
  });
}

function modalJaladera(n) {
  const lista = state.jal[n] || [], idLista = state.jalId;
  const m = modal(`<form class="modal-form">
    <div class="row" style="gap:12px">${ball(n, 'md', 'gold')}<div><h3 style="margin:0">Jaladera del ${n}</h3><p class="muted">${esc(listaPorId(idLista)?.nombre ?? '')} · ${lista.length} números</p></div></div>
    <label class="field">Números (separados por espacio, coma o guion)
      <textarea class="input" id="jTxt" rows="5">${lista.join(' ')}</textarea></label>
    <p class="form-error" id="jErr"></p>
    <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="jOk">Guardar</button></div>
  </form>`);
  $('form', m.el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const partes = $('#jTxt', m.el).value.split(/[^\d]+/).filter(Boolean);
    const malos = partes.filter((p) => !L.normNum(p));
    if (malos.length) { $('#jErr', m.el).textContent = `No son números válidos (00-99): ${malos.slice(0, 5).join(', ')}`; return; }
    const nueva = [...new Set(partes.map(L.normNum))];
    try {
      const r = await conPin((pin) => store.guardarNumeroLista(pin, idLista, n, nueva));
      if (r === CANCEL) return;
      m.cerrar(); toast(`Jaladera del ${n} guardada`, 'ok'); await recargar();
    } catch (ex) { $('#jErr', m.el).textContent = ex.message; }
  });
}

/** Primer nombre libre: "Jaladera 3", "Jaladera 4"… */
function nombreLibre() {
  let i = state.listas.length + 1;
  while (state.listas.some((l) => l.nombre === `Jaladera ${i}`)) i++;
  return `Jaladera ${i}`;
}
/** Campo del alias; vacío al agregar = "Jaladera N". */
const campoAlias = (id, valor = '', opcional = true) => `Alias${opcional ? ' (opcional)' : ''}<input class="input" id="${id}" maxlength="30" autocomplete="off" ${opcional ? '' : 'required'} value="${esc(valor)}" placeholder="Ej. Quirós, Viejito…">
      <small class="muted">${opcional ? `Con ese nombre la van a ver todos. Si lo dejas vacío se llamará «${esc(nombreLibre())}».` : 'Con ese nombre la van a ver todos en el grupo.'}</small>`;
const errorNombre = (nombre, id = null) => (!nombre ? 'Ponle un alias.'
  : state.listas.some((l) => l.id !== id && l.nombre.toLowerCase() === nombre.toLowerCase()) ? 'Ya hay una jaladera con ese alias.' : '');
/** Deja en uso una jaladera recién guardada y recarga. */
async function estrenarJaladera(id) {
  state.jalId = id; pref.set('jaladera', String(id)); state.jalBuscar = '';
  await recargar();
}

/** Lee una tabla pegada: una línea por número, primero el número y luego su jaladera. */
function leerTexto(txt) {
  const datos = {};
  const lineas = txt.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const [i, l] of lineas.entries()) {
    const partes = l.split(/[^\d]+/).filter(Boolean);
    if (/[a-záéíóúñ]/i.test(l) || partes.length < 2 || partes.some((p) => !L.normNum(p))) throw new Error(`Revisa la línea ${i + 1}: «${l.slice(0, 40)}». Va el número y después su jaladera, del 00 al 99.`);
    const [n, ...lista] = partes.map(L.normNum);
    if (datos[n]) throw new Error(`El ${n} está dos veces (línea ${i + 1}).`);
    datos[n] = [...new Set(lista)];
  }
  return datos;
}

function modalNuevaJaladera() {
  const m = modal(`<form class="modal-form">
    <h3>Agregar jaladera</h3>
    <p class="muted">Se guarda aparte de las que ya hay y la app calcula de una vez los aciertos que habría tenido.</p>
    <label class="field">${campoAlias('nNom')}</label>
    <label class="field">Pega la tabla, una línea por número (opcional)
      <textarea class="input" id="nTxt" rows="6" placeholder="00: 55 05 50&#10;01: 56 06 51&#10;02: 57 07 52"></textarea></label>
    <p class="muted" style="font-size:13px">Si la dejas vacía, después la llenas a mano o desde Excel.</p>
    <p class="form-error" id="nErr"></p>
    <div class="modal-actions"><button type="button" class="btn btn-ghost" id="nXls">${I('upload')} Usar un Excel</button><button class="btn btn-primary" id="nOk">Guardar</button></div>
  </form>`);
  const err = $('#nErr', m.el);
  $('#nXls', m.el).addEventListener('click', () => { const nombre = $('#nNom', m.el).value.trim(); m.cerrar(); ACCIONES.importar(); state.destinoImportar = { nueva: true, nombre }; });
  $('form', m.el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = $('#nNom', m.el).value.trim() || nombreLibre();
    let datos;
    try { datos = leerTexto($('#nTxt', m.el).value); } catch (ex) { err.textContent = ex.message; return; }
    err.textContent = errorNombre(nombre);
    if (err.textContent) return;
    $('#nOk', m.el).disabled = true;
    try {
      const id = await conPin((pin) => store.guardarLista(pin, { nombre, datos }));
      if (id === CANCEL) { $('#nOk', m.el).disabled = false; return; }
      m.cerrar(); toast(`«${nombre}» agregada`, 'ok'); await estrenarJaladera(id);
    } catch (ex) { err.textContent = ex.message; $('#nOk', m.el).disabled = false; }
  });
}

function modalRenombrar() {
  const l = listaPorId(state.jalId);
  const m = modal(`<form class="modal-form"><h3>Alias de la jaladera</h3>
    <label class="field">${campoAlias('nNom', l.nombre, false)}</label>
    <p class="form-error" id="nErr"></p>
    <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary">Guardar</button></div></form>`);
  $('form', m.el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = $('#nNom', m.el).value.trim(), err = $('#nErr', m.el);
    err.textContent = errorNombre(nombre, l.id);
    if (err.textContent) return;
    try {
      if ((await conPin((pin) => store.guardarLista(pin, { id: l.id, nombre }))) === CANCEL) return;
      m.cerrar(); toast(`Ahora se llama «${nombre}»`, 'ok'); await recargar();
    } catch (ex) { err.textContent = ex.message; }
  });
}

async function importarArchivo(file) {
  const destino = state.destinoImportar; state.destinoImportar = null;
  let info;
  try {
    toast('Leyendo archivo…');
    info = await leerArchivoJaladeras(file);
  } catch (e) { toast(e.message, 'error'); return; }
  const act = listaPorId(state.jalId);
  const vacia = act && !Object.values(act.datos).some((x) => x.length);
  const enNueva = destino?.nueva || !act || !vacia; // por defecto no se pisa nada
  const m = modal(`<div class="modal-form">
    <div class="modal-icon">${I('upload')}</div>
    <h3>Revisar importación</h3>
    <p class="muted">${esc(file.name)} · ${info.unidas > 1 ? `${info.unidas} hojas unidas en una sola lista («${esc(info.hoja)}»)` : `hoja «${esc(info.hoja)}»`} · formato por ${info.modo}</p>
    ${info.unidas > 1 ? `<p class="muted" style="font-size:13px">Cada número queda con una sola jaladera: primero los que se repiten en más hojas.</p>` : ''}
    <div class="pv-stats">
      <div><strong>${info.total}</strong><span>números con lista</span></div>
      <div><strong>${info.promedio.toFixed(1)}</strong><span>por lista (promedio)</span></div>
      <div><strong>${info.min}–${info.max}</strong><span>mín – máx</span></div>
    </div>
    ${info.faltan.length ? `<p class="warn">${I('alert')} Faltan ${info.faltan.length}: ${info.faltan.slice(0, 24).join(', ')}${info.faltan.length > 24 ? '…' : ''}</p>` : ''}
    <div class="preview">${info.claves.slice(0, 12).map((k) => `<div class="preview-row">${ball(k, 'sm', 'gold')}<div class="chips chips-sm">${info.datos[k].map((x) => `<span class="chip">${x}</span>`).join('')}</div></div>`).join('')}
      ${info.claves.length > 12 ? `<p class="muted" style="text-align:center;font-size:13px">y ${info.claves.length - 12} más…</p>` : ''}</div>
    <label class="field">Guardar en<select class="input" id="iDest">
      <option value="" ${enNueva ? 'selected' : ''}>Una jaladera nueva</option>
      ${state.listas.map((l) => `<option value="${l.id}" ${!enNueva && l.id === act.id ? 'selected' : ''}>Reemplazar «${esc(l.nombre)}» (${Object.keys(l.datos).length} números)</option>`).join('')}</select></label>
    <label class="field" id="iNomBox" ${enNueva ? '' : 'hidden'}>${campoAlias('iNom', destino?.nombre)}</label>
    <p class="form-error" id="iErr"></p>
    <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="iOk">Importar ${info.total} números</button></div>
  </div>`, { wide: true });
  $('#iDest', m.el).addEventListener('change', (e) => { $('#iNomBox', m.el).hidden = !!e.target.value; });
  $('#iOk', m.el).addEventListener('click', async () => {
    const id = Number($('#iDest', m.el).value) || null;
    const nombre = id ? undefined : $('#iNom', m.el).value.trim() || nombreLibre();
    $('#iErr', m.el).textContent = id ? '' : errorNombre(nombre);
    if ($('#iErr', m.el).textContent) return;
    $('#iOk', m.el).disabled = true;
    try {
      const r = await conPin((pin) => store.guardarLista(pin, { id, nombre, datos: info.datos }));
      if (r === CANCEL) { $('#iOk', m.el).disabled = false; return; }
      m.cerrar(); toast(`¡Listo! ${info.total} números importados`, 'ok'); await estrenarJaladera(r);
    } catch (ex) { $('#iErr', m.el).textContent = ex.message; $('#iOk', m.el).disabled = false; }
  });
}

// ================================================================ Feedback
function toast(msg, tipo = 'info') {
  const icon = { ok: 'check', error: 'alert', win: 'trophy', info: 'info' }[tipo];
  const el = document.createElement('div');
  el.className = `toast toast-${tipo}`;
  el.innerHTML = `${I(icon)}<span>${esc(msg)}</span>`;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, tipo === 'win' ? 5000 : 3500);
}

async function celebrar() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    const { default: confetti } = await import('https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/+esm');
    const colors = ['#ffc23d', '#ff9a1f', '#34d399', '#38bdf8', '#f43f5e', '#ffffff'];
    confetti({ particleCount: 140, spread: 80, origin: { y: 0.65 }, colors });
    setTimeout(() => confetti({ particleCount: 80, angle: 60, spread: 60, origin: { x: 0 }, colors }), 220);
    setTimeout(() => confetti({ particleCount: 80, angle: 120, spread: 60, origin: { x: 1 }, colors }), 380);
  } catch { /* sin confeti */ }
}

// ================================================================ Acciones
/** Después de guardar, pasa al siguiente sorteo de la cadena de Hoy. */
function siguienteHoy(id) {
  const cad = cadenaHoy();
  const i = cad.findIndex((x) => x.id === id);
  if (i >= 0 && i < cad.length - 1) { state.selId = cad[i + 1].id; render(); }
}
async function guardarResultado(form) {
  const sorteoId = form.dataset.id;
  const s = sorteoPorId(sorteoId);
  const numero = L.normNum($('#numInput', form).value);
  if (!numero) { toast('Escribe un número del 00 al 99', 'error'); $('#numInput', form).focus(); return; }
  const btn = $('button[type=submit]', form); btn.disabled = true;
  try {
    const r = await conPin((pin) => store.guardarResultado(pin, { sorteo_id: sorteoId, fecha: state.fecha, numero, autor: null }));
    if (r === CANCEL) { btn.disabled = false; return; }
    state.editando = false;
    await recargar();
    const res = resDe(state.fecha, sorteoId);
    const ev = res && state.ev.get(res.id);
    if (ev?.acierto) {
      celebrar();
      toast(`¡Pegó! El ${numero} estaba en la lista${ev.count >= 2 ? ` (en ${ev.count} jaladeras)` : ''}`, 'win');
    } else {
      toast(`Guardado: ${s.pais} ${L.fmtHora(s.hora)} → ${numero}`, 'ok');
    }
    siguienteHoy(s.id);
  } catch (e) { toast(e.message, 'error'); btn.disabled = false; }
}

function resaltar(n) {
  state.hl = state.hl === n ? null : n;
  $$('.chip[data-n]').forEach((c) => c.classList.toggle('hl', c.dataset.n === state.hl));
}

function irVista(v) {
  if (!VISTAS.includes(v)) return;
  state.view = v;
  if (v === 'gordo') cargarGordo();
  if (v === 'region') autoSincronizarRegion();
  if (v === 'lotto') autoSincronizarLotto();
  if (location.hash.slice(1) !== v) history.replaceState(null, '', '#' + v);
  render();
  scrollTo({ top: 0 });
}

const ACCIONES = {
  reintentar: () => { state.cargando = true; render(); recargar(); },
  sel: (b) => { state.selId = b.dataset.id; state.editando = false; state.hl = null; render(); },
  dia: (b) => { state.fecha = L.addDias(state.fecha, +b.dataset.d); limpiarSeleccion(); state.editando = false; state.hl = null; render(); },
  irHoy: () => { state.fecha = L.hoyISO(); limpiarSeleccion(); state.editando = false; render(); },
  calendario: () => { const i = $('#fechaInput'); try { i.showPicker(); } catch { i.focus(); i.click(); } },
  hl: (b) => resaltar(b.dataset.n),
  editarRes: () => { state.editando = true; render(); setTimeout(() => $('#numInput')?.select(), 0); },
  cancelarEdicion: () => { state.editando = false; render(); },
  borrarRes: async (b) => {
    const r = state.resultados.find((x) => x.id === b.dataset.id);
    if (!r) return;
    const s = sorteoPorId(r.sorteo_id);
    if (!(await confirmar({ titulo: `¿Borrar el ${r.numero}?`, texto: `Se borra el resultado de ${esc(s.pais)} ${L.fmtHora(s.hora)} del ${L.fmtFecha(r.fecha)}.` }))) return;
    try { if ((await conPin((pin) => store.borrarResultado(pin, r.id))) !== CANCEL) { toast('Resultado borrado', 'ok'); await recargar(); } }
    catch (e) { toast(e.message, 'error'); }
  },
  irA: (b) => { state.fecha = b.dataset.f; state.selId = b.dataset.id; state.editando = false; irVista('hoy'); },
  mes: (b) => {
    const [y, m] = state.histMes.split('-').map(Number);
    const d = new Date(y, m - 1 + +b.dataset.d, 1);
    state.histMes = `${d.getFullYear()}-${L.pad2(d.getMonth() + 1)}`; render();
  },
  rango: (b) => { state.statsRango = +b.dataset.v; render(); },
  verJal: (b) => { state.jalBuscar = b.dataset.n; irVista('jaladeras'); },
  importar: () => { state.destinoImportar = null; const f = $('#fileIn'); f.value = ''; f.click(); },
  usarJal: (b) => {
    const id = Number(b.dataset.id);
    if (id === state.jalId) return;
    ponerJaladera(id); pref.set('jaladera', String(state.jalId)); state.hl = null; state.jalLlenar = false; render();
  },
  nuevaJal: () => modalNuevaJaladera(),
  renombrarJal: () => modalRenombrar(),
  llenarJal: () => { state.jalLlenar = true; render(); },
  borrarJal: async () => {
    const l = listaPorId(state.jalId);
    if (!(await confirmar({ titulo: `¿Eliminar «${esc(l.nombre)}»?`, texto: `Se borra para todo el grupo, con sus <b>${Object.keys(l.datos).length}</b> números. No se puede deshacer.` }))) return;
    try { if ((await conPin((pin) => store.borrarLista(pin, l.id))) !== CANCEL) { pref.del('jaladera'); toast(`«${l.nombre}» eliminada`, 'ok'); await recargar(); } }
    catch (e) { toast(e.message, 'error'); }
  },
  editJal: (b) => modalJaladera(b.dataset.n),
  nuevoSorteo: () => modalSorteo(null),
  editarSorteo: (b) => modalSorteo(sorteoPorId(b.dataset.id)),
  borrarSorteo: async (b) => {
    const s = sorteoPorId(b.dataset.id);
    const n = state.resultados.filter((r) => r.sorteo_id === s.id).length;
    if (!(await confirmar({ titulo: `¿Borrar ${esc(s.pais)} ${L.fmtHora(s.hora)}?`,
      texto: `${n ? `También se borran sus <b>${n}</b> resultados registrados. ` : ''}No se puede deshacer. Si solo quieres ocultarlo, edítalo y desmarca "Activo".` }))) return;
    try { if ((await conPin((pin) => store.borrarSorteo(pin, s.id))) !== CANCEL) { toast('Sorteo borrado', 'ok'); await recargar(); } }
    catch (e) { toast(e.message, 'error'); }
  },
  cambiarPin: async () => {
    state.tienePin = await store.tienePin().catch(() => state.tienePin);
    await modalPin(state.tienePin === true);
    render();
  },
  olvidarPin: () => { pref.del('pin'); toast('PIN olvidado en este equipo', 'ok'); render(); },
  sincronizar: () => sincronizar(),
  gordoIA: () => pedirOpinion(true),
  gordoRecargar: () => cargarGordo(true),
  // Honduras y El Salvador
  regPais: (b) => { state.region.cod = b.dataset.v; pref.set('region', b.dataset.v); state.editando = false; state.hl = null; render(); },
  verRegion: (b) => { state.region.cod = b.dataset.v; pref.set('region', b.dataset.v); state.region.sub = 'pronostico'; state.region.sel[b.dataset.v] = b.dataset.id; state.editando = false; state.hl = null; irVista('region'); },
  regSub: (b) => { state.region.sub = b.dataset.v; state.editando = false; render(); },
  regSel: (b) => { state.region.sel[state.region.cod] = b.dataset.id; state.editando = false; state.hl = null; render(); },
  regRango: (b) => { state.region.rango = +b.dataset.v; render(); },
  regMas: () => { state.region.verDias += 14; render(); },
  regIr: (b) => {
    state.fecha = b.dataset.f; state.region.sel[state.region.cod] = b.dataset.id;
    state.region.sub = 'pronostico'; state.editando = false; render(); scrollTo({ top: 0 });
  },
  regSync: () => sincronizarRegion(),
  // Lotto
  lottoSub: (b) => { state.lotto.sub = b.dataset.v; render(); },
  lottoTombola: (b) => { state.lotto.tombola = b.dataset.v; render(); },
  lottoPeriodo: (b) => { state.lotto.periodo = b.dataset.v; render(); },
  lottoMas: () => { state.lotto.ver += 30; render(); },
  lottoDetalle: () => { state.lotto.detalle = !state.lotto.detalle; render(); },
  lottoMasReg: () => { state.lotto.verReg += 5; render(); },
  lottoSync: () => sincronizarLotto(),
  lottoManual: () => modalLotto(),
  mzSub: (b) => { state.monazos.sub = b.dataset.v; render(); },
  mzModo: (b) => { state.monazos.modo = b.dataset.v; state.monazos.lote = []; pref.set('mzModo', b.dataset.v); render(); },
  mzAzar: () => {
    const T = state.monazos, lote = new Set();
    while (lote.size < 6) lote.add(Mz.alAzar(T.modo));
    T.lote = [...lote]; T.gira = true; guardarJugadaMz(T.lote[0]); render();
  },
  mzElegir: (b) => { guardarJugadaMz(b.dataset.n); render(); },
  mzUsar: (b) => { guardarJugadaMz(b.dataset.n); state.monazos.sub = 'armar'; state.monazos.lote = []; render(); },
  mzGira: (b) => {
    const d = [...(state.monazos.jugada || '000')], i = +b.dataset.i;
    if (state.monazos.jugada) d[i] = (+d[i] + +b.dataset.d + 10) % 10;
    guardarJugadaMz(d.join('')); render();
    $(`[data-act="mzGira"][data-i="${i}"][data-d="${b.dataset.d}"]`)?.focus();
  },
  mzMonto: (b) => { state.monazos.monto = +b.dataset.v; render(); },
  mzCant: (b) => { state.monazos.cant = +b.dataset.v; render(); },
  mzRango: (b) => { state.monazos.rango = +b.dataset.v; render(); },
  mzHora: (b) => { state.monazos.hora = b.dataset.v; render(); },
  mzMas: () => { state.monazos.ver += 30; render(); },
  mzMasReg: () => { state.monazos.verReg += 9; render(); },
  mzDetalle: () => { state.monazos.detalle = !state.monazos.detalle; render(); },
  mzSync: () => sincronizarMonazos(),
  mzManual: () => modalMonazos(),
  lottoUsar: (b) => {
    const q = lottoSugerencias().secuencias[+b.dataset.i];
    if (!q) return;
    guardarJugada([...q.nums]); state.lotto.sub = 'revisar'; render(); scrollTo({ top: 0 });
  },
  lottoPick: (b) => {
    const n = +b.dataset.n, j = state.lotto.jugada;
    guardarJugada(j.includes(n) ? j.filter((x) => x !== n) : j.length < 5 ? [...j, n] : j); render();
  },
  lottoAzar: () => {
    const s = new Set();
    while (s.size < 5) s.add(Math.floor(Math.random() * 41));
    guardarJugada([...s]); render();
  },
  lottoLimpiar: () => { guardarJugada([]); render(); },
  compartir: (b) => modalCompartir(b.dataset.v),
  pendientes: () => modalPendientes(),
  lottoCopiar: async (b) => {
    try { await navigator.clipboard.writeText(b.dataset.texto); toast('Copiadas: pégalas en el chat del grupo', 'ok'); }
    catch { toast('No se pudo copiar', 'error'); }
  },
  borrarResRegion: async (b) => {
    const r = state.region.filas?.find((x) => x.id === b.dataset.id);
    if (!r) return;
    if (!(await confirmar({ titulo: `¿Borrar el ${r.numero}?`, texto: `Se borra el resultado de ${esc(L.REGION[r.pais].nombre)} ${L.fmtHora(r.hora)} del ${L.fmtFecha(r.fecha)}. La carga automática lo volverá a buscar.` }))) return;
    try { if ((await conPin((pin) => store.borrarResultadoRegion(pin, r.id))) !== CANCEL) { toast('Resultado borrado', 'ok'); await recargar(); } }
    catch (e) { toast(e.message, 'error'); }
  },
};

function guardarJugada(j) { state.lotto.jugada = j; pref.set('lottoJugada', JSON.stringify(j)); }

const FORMS = {
  resultado: guardarResultado,
  resultadoRegion: guardarResultadoRegion,
};

// ================================================================ Eventos
document.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { e.preventDefault(); irVista(nav.dataset.nav); return; }
  const a = e.target.closest('[data-act]');
  if (a && ACCIONES[a.dataset.act]) { e.preventDefault(); ACCIONES[a.dataset.act](a, e); }
});
document.addEventListener('keydown', (e) => {
  const a = e.target.closest?.('[data-act][role=button]');
  if (a && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ACCIONES[a.dataset.act]?.(a, e); }
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('[data-form]');
  if (f && FORMS[f.dataset.form]) { e.preventDefault(); FORMS[f.dataset.form](f); }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'fechaInput' && e.target.value) {
    state.fecha = e.target.value; limpiarSeleccion(); state.editando = false; render();
  }
  if (e.target.id === 'fileIn' && e.target.files[0]) importarArchivo(e.target.files[0]);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'numInput') e.target.value = e.target.value.replace(/\D/g, '').slice(0, 2);
  if (e.target.id === 'mzNum') {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 3);
    if (e.target.value.length === 3) { guardarJugadaMz(e.target.value); render(); }
  }
  if (e.target.id === 'jalBuscar') { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 2); state.jalBuscar = e.target.value; render(); }
});
// Resaltado al pasar el mouse por los números
document.addEventListener('mouseover', (e) => {
  const c = e.target.closest('.detail .chip[data-n]');
  $$('.chip.hv').forEach((x) => { if (!c || x.dataset.n !== c.dataset.n) x.classList.remove('hv'); });
  if (c) $$(`.detail .chip[data-n="${c.dataset.n}"]`).forEach((x) => x.classList.add('hv'));
});
// Tooltip
const tip = $('#tip');
document.addEventListener('mousemove', (e) => {
  const t = e.target.closest('[data-tip]');
  if (!t) { tip.hidden = true; return; }
  tip.innerHTML = t.dataset.tip;
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = e.clientX + 14, y = e.clientY + 16;
  if (x + w > innerWidth - 8) x = e.clientX - w - 12;
  if (y + h > innerHeight - 8) y = e.clientY - h - 12;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
});
addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
addEventListener('hashchange', () => irVista(vistaHash()));
addEventListener('drop', (e) => { if (e.dataTransfer?.files?.[0] && state.view === 'jaladeras') { e.preventDefault(); importarArchivo(e.dataTransfer.files[0]); } });
addEventListener('dragover', (e) => { if (state.view === 'jaladeras') e.preventDefault(); });

// Refrescar cuenta regresiva y cambio de día
let diaActual = L.hoyISO();
setInterval(() => {
  const hoy = L.hoyISO();
  if (hoy !== diaActual) { if (state.fecha === diaActual) { state.fecha = hoy; limpiarSeleccion(); } diaActual = hoy; }
  const ae = document.activeElement;
  const escribiendo = ae && /INPUT|TEXTAREA/.test(ae.tagName) && view.contains(ae);
  if (['hoy', 'ajustes', 'region'].includes(state.view) && !modalAbierto() && !escribiendo) render();
  const cd = $('#gordoCuenta'); if (cd) cd.innerHTML = htmlCuenta();
  const cl = $('#lottoCuenta'); if (cl && state.lotto.sorteos?.length) cl.innerHTML = htmlCuentaLotto();
  const cm = $('#mzCuenta');
  if (cm && cm.dataset.k !== claveMz(mzProx())) { if (!modalAbierto() && !escribiendo) render(); } else if (cm) cm.innerHTML = htmlCuentaMz();
  autoSincronizar();
  autoSincronizarRegion();
  autoSincronizarLotto();
  autoSincronizarMonazos();
}, 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && store) recargar(); });

// ================================================================ Inicio
(async function iniciar() {
  pref.del('nombre'); // ya no se usa
  render();
  try {
    store = await crearStore();
  } catch (e) {
    state.cargando = false; state.error = 'No se pudo cargar la conexión a la base de datos. Revisa tu internet.';
    render(); return;
  }
  const live = $('#liveBadge');
  live.hidden = false;
  live.className = 'live' + (store.modo === 'local' ? ' local' : '');
  live.textContent = store.modo === 'local' ? 'Modo local' : 'En vivo';
  store.tienePin().then((v) => { state.tienePin = v; }).catch(() => {});
  await recargar();
  store.suscribir(recargar);
  if (state.view === 'gordo') cargarGordo();
  autoSincronizar();
  autoSincronizarRegion();
  autoSincronizarLotto();
  autoSincronizarMonazos();
})();
