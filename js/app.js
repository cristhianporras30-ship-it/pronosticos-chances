import { crearStore, PinError } from './store.js?v=20261214a';
import * as L from './logic.js?v=20261214a';
import { leerArchivoJaladeras } from './excel.js?v=20261214a';
import { analizarGordo, GORDO_2026 } from './gordo.js?v=20261214a';

// ================================================================ Utilidades
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CANCEL = Symbol('cancel');

const P = {
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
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
const VISTAS = ['hoy', 'region', 'gordo', 'historial', 'estadisticas', 'jaladeras', 'ajustes'];
const vistaHash = () => { const v = location.hash.slice(1); return VISTAS.includes(v) ? v : 'hoy'; };

const state = {
  view: vistaHash(),
  fecha: L.hoyISO(),
  selId: null,
  editando: false,
  hl: null,
  sorteos: [], resultados: [], jal: {},
  resIdx: new Map(), ev: new Map(),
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
    cod: pref.get('region') === 'SV' ? 'SV' : 'HN', sub: 'pronostico', rango: 90, verDias: 14,
    filas: null, sync: null, soloNube: false, err: null, sincronizando: false,
    datos: new Map(), sel: { HN: null, SV: null },
  },
};
let store;
const view = $('#view');

// ================================================================ Datos
async function recargar() {
  try {
    const [d, sync, reg] = await Promise.all([
      store.cargarTodo(), store.ultimaSync().catch(() => state.sync),
      store.cargarRegion().catch((e) => { state.region.err = e.message; return null; }),
    ]);
    state.sync = sync;
    state.sorteos = d.sorteos;
    state.resultados = d.resultados;
    state.jal = d.jal;
    state.resIdx = L.indexarResultados(d.resultados);
    state.ev = L.evaluarTodo(d.sorteos, d.resultados, state.resIdx, d.jal);
    state.modelos = new Map();
    if (reg) { state.region.filas = reg.filas; state.region.sync = reg.sync; state.region.soloNube = !!reg.soloNube; state.region.err = null; }
    procesarRegion();
    state.error = null;
  } catch (e) {
    console.error(e);
    state.error = e.message || 'No se pudo conectar';
  }
  state.cargando = false;
  render();
}
const activos = () => state.sorteos.filter((s) => s.activo).sort((a, b) => a.hora.localeCompare(b.hora));
/** Contexto de datos de la cadena principal (CR/Nica); la región usa ctxRegion(). */
const CTX_MAIN = {
  tipo: 'main', actSel: 'sel', form: 'resultado', actBorrar: 'borrarRes',
  get sorteos() { return state.sorteos; },
  get resIdx() { return state.resIdx; },
  get ev() { return state.ev; },
  get selId() { return state.selId; },
  modelo: (f) => modeloPara(f),
};
const resDe = (fecha, id, ctx = CTX_MAIN) => ctx.resIdx.get(L.claveRes(fecha, id)) || null;
const sorteoPorId = (id) => state.sorteos.find((s) => s.id === id);
/** De dónde salió un resultado (solo para los cargados por el sistema; no se muestran nombres). */
const origen = (r) => (/^Auto/.test(r.autor || '') ? 'Cargado automáticamente' : r.autor === 'Carga histórica' ? 'Carga histórica' : '');
const hayJaladeras = () => Object.keys(state.jal).length > 0;
/** Modelo estadístico entrenado con los resultados anteriores a `fecha` (se guarda en memoria). */
function modeloPara(fecha) {
  if (!state.modelos.has(fecha)) state.modelos.set(fecha, L.entrenarModelo(state.sorteos, state.resultados, state.resIdx, state.jal, fecha));
  return state.modelos.get(fecha);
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
  else html = { hoy: renderHoy, region: renderRegion, gordo: renderGordo, historial: renderHistorial, estadisticas: renderStats, jaladeras: renderJaladeras, ajustes: renderAjustes }[state.view]();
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

// ================================================================ Vista: HOY
function estadoSorteo(s, fecha, ctx = CTX_MAIN) {
  const r = resDe(fecha, s.id, ctx);
  if (r) return { tipo: 'hecho', r };
  const min = L.minutosPara(fecha, s.hora);
  return min > 0 ? { tipo: 'futuro', min } : { tipo: 'esperando', min };
}

function seleccionPorDefecto() {
  const act = activos();
  if (!act.length) return null;
  const f = state.fecha;
  const sinRes = act.filter((s) => !resDe(f, s.id));
  if (f === L.hoyISO()) {
    return sinRes.find((s) => L.minutosPara(f, s.hora) > -180) || sinRes[0] || act[act.length - 1];
  }
  return sinRes[0] || act[0];
}

function renderHoy() {
  const act = activos();
  if (!act.length) {
    return `<div class="empty" style="margin-top:30px">${I('info')}<strong>No hay sorteos activos</strong>
      <p>Agrega los sorteos que juegan en Ajustes.</p><button class="btn btn-primary" data-nav="ajustes">Ir a Ajustes</button></div>`;
  }
  if (!state.selId || !act.some((s) => s.id === state.selId)) state.selId = seleccionPorDefecto()?.id;
  const sel = act.find((s) => s.id === state.selId);
  const hoy = L.hoyISO();
  const prox = state.fecha === hoy ? act.find((s) => !resDe(hoy, s.id) && L.minutosPara(hoy, s.hora) > 0) : null;

  return `
    ${renderDayBar()}
    ${!hayJaladeras() ? `<div class="alert">${I('upload')}<div class="alert-text"><strong>Falta cargar la lista de jaladeras</strong>
      <span class="muted">Importa tu Excel para ver los números probables.</span></div>
      <button class="btn btn-primary" data-act="importar">${I('upload')} Importar Excel</button></div>` : ''}
    <section class="chains">${renderCadena(prox?.id)}</section>
    ${sel ? renderDetalle(sel) : ''}`;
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
const CORTOS = { 'Costa Rica': 'CR', Nicaragua: 'Nica', Honduras: 'HN', 'El Salvador': 'SV' };
const corto = (pais) => CORTOS[pais] || pais;

/** Una sola cadena con todos los sorteos del día en orden de hora. */
function renderCadena(proxId) {
  const f = state.fecha;
  const cad = L.cadenaDe(state.sorteos);
  const hechos = cad.filter((s) => resDe(f, s.id)).length;
  const paises = [...new Map(cad.map((s) => [s.pais, s.color])).entries()];
  return `<div class="chain">
    <div class="chain-head"><h3>Cadena del día</h3>
      <span class="chain-paises">${paises.map(([p, c]) => `<span><i style="background:${c}"></i>${esc(p)}</span>`).join('')}</span>
      <span class="chain-meta">${hechos} de ${cad.length} registrados</span></div>
    <div class="chain-track" style="--n:${cad.length}">${cad.map((s) => renderPill(s, s.id === proxId)).join('')}</div>
  </div>`;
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
  const grupos = L.fuentesDe(s, f, ctx.sorteos, ctx.resIdx);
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
        ${razon(L.nombreCeldaRec(L.celdaRec(top.recientes)).replace('30 días', `30 días en ${esc(p.fuentes[0].sorteo.pais)}`), top.fRec, datoRec)}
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
    <div class="page-head"><div><h1>Estadísticas</h1><p>Cómo le ha ido a la jaladera ${rango ? `en los últimos ${rango} días` : 'desde el inicio'}.</p></div>${seg}</div>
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

// ================================================================ Vista: HONDURAS Y EL SALVADOR
/** Arma los datos de cada país (al cargar o cuando cambian las jaladeras). */
function procesarRegion() {
  const R = state.region;
  R.datos = new Map();
  if (!R.filas) return;
  for (const cod of Object.keys(L.REGION)) {
    const sorteos = L.sorteosRegion(cod);
    const resultados = L.resultadosRegion(R.filas, cod);
    const resIdx = L.indexarResultados(resultados);
    R.datos.set(cod, { sorteos, resultados, resIdx, ev: L.evaluarTodo(sorteos, resultados, resIdx, state.jal), modelos: new Map() });
  }
}
/** Contexto de datos de un país de la región (misma forma que CTX_MAIN). */
function ctxRegion(cod = state.region.cod) {
  const d = state.region.datos.get(cod);
  if (!d) return null;
  return {
    tipo: 'region', cod, actSel: 'regSel', form: 'resultadoRegion', actBorrar: 'borrarResRegion',
    sorteos: d.sorteos, resultados: d.resultados, resIdx: d.resIdx, ev: d.ev, selId: state.region.sel[cod],
    modelo: (f) => {
      if (!d.modelos.has(f)) d.modelos.set(f, L.entrenarModelo(d.sorteos, d.resultados, d.resIdx, state.jal, f));
      return d.modelos.get(f);
    },
  };
}
function seleccionDe(ctx) {
  const f = state.fecha;
  const sinRes = ctx.sorteos.filter((s) => !resDe(f, s.id, ctx));
  if (f === L.hoyISO()) return sinRes.find((s) => L.minutosPara(f, s.hora) > -180) || sinRes[0] || ctx.sorteos.at(-1);
  return sinRes[0] || ctx.sorteos[0];
}
const limpiarSeleccion = () => { state.selId = null; state.region.sel = { HN: null, SV: null }; };

function renderRegion() {
  const R = state.region;
  const head = `<div class="page-head"><div><h1>Honduras y El Salvador</h1>
    <p>La Diaria: resultados automáticos, los números que más salen y el pronóstico con tu jaladera.</p></div></div>`;
  if (R.soloNube) return head + `<div class="empty">${I('info')}<strong>Disponible solo en modo nube</strong><p>Los resultados de Honduras y El Salvador se cargan desde el servidor.</p></div>`;
  if (!R.filas) {
    return head + (R.err ? `<div class="empty">${I('alert')}<strong>No se pudieron cargar los resultados</strong><p>${esc(R.err)}</p><button class="btn btn-primary" data-act="reintentar">Reintentar</button></div>`
      : `<div class="loading"><div class="balls">${ball('1', 'md')}${ball('5', 'md')}${ball('9', 'md')}</div><p>Cargando La Diaria…</p></div>`);
  }
  const ctx = ctxRegion();
  const paises = Object.values(L.REGION).map((r) => {
    const d = R.datos.get(r.cod);
    const ult = d.resultados.at(-1);
    const on = r.cod === R.cod;
    return `<button class="reg-pais${on ? ' on' : ''}" style="--c:${r.color}" data-act="regPais" data-v="${r.cod}" role="tab" aria-selected="${on}">
      <span class="rp-cod">${r.cod}</span>
      <span class="rp-txt"><b>${r.nombre}</b><small>${r.horas.map(L.fmtHora).join(' · ')}</small></span>
      ${ult ? `<span class="rp-ult" data-tip="Último: ${L.fmtHora(ult.sorteo_id.slice(3))} · ${L.fmtFecha(ult.fecha)}">${ball(ult.numero, 'sm', '', `--c:${r.color}`)}</span>` : ''}
    </button>`;
  }).join('');
  const subs = [['pronostico', 'Pronóstico', 'spark'], ['estadisticas', 'Estadísticas', 'chart'], ['resultados', 'Resultados', 'cal']];
  const u = R.sync;
  const body = { pronostico: renderRegionPronostico, estadisticas: renderRegionStats, resultados: renderRegionResultados }[R.sub](ctx);
  return `${head}
    <div class="reg-paises" role="tablist" aria-label="País">${paises}</div>
    <div class="reg-bar" style="--c:${L.REGION[R.cod].color}">
      <div class="seg" role="group" aria-label="Sección">${subs.map(([v, t, ic]) => `<button class="${R.sub === v ? 'on' : ''}" data-act="regSub" data-v="${v}">${I(ic)}<span>${t}</span></button>`).join('')}</div>
      <span class="reg-sync"><span class="pulse-dot"></span><span>${u ? `Revisado ${haceCuanto(u.created_at)}` : 'Carga automática'}</span>
        <button class="icon-btn icon-btn-sm" data-act="regSync" aria-label="Buscar resultados ahora" data-tip="Buscar resultados ahora" ${R.sincronizando ? 'disabled' : ''}>${I('refresh', R.sincronizando ? 'spin' : '')}</button></span>
    </div>
    ${body}`;
}

function renderRegionPronostico(ctx) {
  const R = state.region;
  if (!R.sel[ctx.cod] || !ctx.sorteos.some((s) => s.id === R.sel[ctx.cod])) R.sel[ctx.cod] = seleccionDe(ctx)?.id;
  ctx.selId = R.sel[ctx.cod];
  const sel = ctx.sorteos.find((s) => s.id === ctx.selId);
  const hoy = L.hoyISO();
  const prox = state.fecha === hoy ? ctx.sorteos.find((s) => !resDe(hoy, s.id, ctx) && L.minutosPara(hoy, s.hora) > 0) : null;
  const hechos = ctx.sorteos.filter((s) => resDe(state.fecha, s.id, ctx)).length;
  return `${renderDayBar()}
    ${!hayJaladeras() ? `<div class="alert">${I('upload')}<div class="alert-text"><strong>Falta cargar la lista de jaladeras</strong>
      <span class="muted">Importa tu Excel para ver los números probables.</span></div>
      <button class="btn btn-primary" data-act="importar">${I('upload')} Importar Excel</button></div>` : ''}
    <section class="chains"><div class="chain chain-reg">
      <div class="chain-head"><h3>Cadena de ${esc(L.REGION[ctx.cod].nombre)}</h3>
        <span class="chain-meta">${hechos} de ${ctx.sorteos.length} registrados</span></div>
      <div class="chain-track" style="--n:${ctx.sorteos.length}">${ctx.sorteos.map((s) => renderPill(s, s.id === prox?.id, ctx)).join('')}</div>
      <p class="chain-nota">${I('info')}<span>El primer sorteo se pronostica con los del día anterior y los demás con los anteriores del mismo día, usando la misma jaladera del grupo.</span></p>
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
        <li><b>Resultados:</b> La Diaria de Loto ${esc(nombre)}${ctx.cod === 'SV' ? ' (sorteos de 11 AM y 9 PM)' : ' (11 AM, 3 PM y 9 PM)'}. Se cargan solos cada 10 minutos cuando dos páginas coinciden
          (${ctx.cod === 'SV' ? 'la página oficial de Loto El Salvador y magayo' : 'DataLoto, Bolita Sabia y magayo'}); con una sola fuente se espera 20 minutos.</li>
        <li><b>Historial:</b> todo 2026, comparado entre dos o tres páginas antes de cargarlo; donde no coincidían se usó el dato que confirmaba una tercera${ctx.cod === 'SV' ? ' o la página oficial' : ''}.</li>
        <li><b>Pronóstico:</b> la misma jaladera y el mismo modelo del grupo, entrenados solo con los resultados de ${esc(nombre)}.</li>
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
    return c && c.sorteos.some((s) => !resDe(hoy, s.id, c) && L.minutosPara(hoy, s.hora) <= -15 && L.minutosPara(hoy, s.hora) > -180);
  });
  if (!falta) return;
  ultimoAutoRegion = Date.now();
  sincronizarRegion({ silencioso: true });
}

async function guardarResultadoRegion(form) {
  const ctx = ctxRegion();
  const s = ctx.sorteos.find((x) => x.id === form.dataset.id);
  const numero = L.normNum($('#numInput', form).value);
  if (!numero) { toast('Escribe un número del 00 al 99', 'error'); $('#numInput', form).focus(); return; }
  const btn = $('button[type=submit]', form); btn.disabled = true;
  try {
    const r = await conPin((pin) => store.guardarResultadoRegion(pin, { pais: ctx.cod, hora: s.hora, fecha: state.fecha, numero }));
    if (r === CANCEL) { btn.disabled = false; return; }
    state.editando = false;
    await recargar();
    const c2 = ctxRegion();
    const res = resDe(state.fecha, s.id, c2);
    const ev = res && c2.ev.get(res.id);
    if (ev?.acierto) { celebrar(); toast(`¡Pegó! El ${numero} estaba en la lista${ev.count >= 2 ? ` (en ${ev.count} jaladeras)` : ''}`, 'win'); }
    else toast(`Guardado: ${s.pais} ${L.fmtHora(s.hora)} → ${numero}`, 'ok');
    const i = c2.sorteos.findIndex((x) => x.id === s.id);
    if (i >= 0 && i < c2.sorteos.length - 1) { state.region.sel[c2.cod] = c2.sorteos[i + 1].id; render(); }
  } catch (e) { toast(e.message, 'error'); btn.disabled = false; }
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
      <p>El modelo le da <b>${pct(p.pModelo)}</b> contra <b>1%</b> del azar puro.</p>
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
      <li><b>Modelo bayesiano:</b> cada número parte con la misma probabilidad y se ajusta con su historia: (1 + premios) / (100 + ${a.N}). Se combina con la terminación y la decena del número.</li>
      <li><b>Pick:</b> el número con mayor probabilidad del modelo (${p.numero}). La diferencia con el 1% del azar es pequeña porque hay pocos datos.</li>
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
function renderJaladeras() {
  const claves = Object.keys(state.jal);
  if (!claves.length) {
    return `<div class="page-head"><div><h1>Jaladeras</h1><p>La lista de números que "jala" cada número.</p></div></div>
      <div class="empty" style="padding:36px 20px">${I('upload')}<strong>Todavía no hay lista cargada</strong>
        <p>Sube tu archivo de Excel (.xlsx, .xls o .csv) con la jaladera de cada número.</p>
        <button class="btn btn-primary" data-act="importar">${I('upload')} Importar Excel</button>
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
      <div><h1>Jaladeras</h1><p>${claves.length} números con lista. Toca una tarjeta para editarla.</p></div>
      <div class="toolbar">
        <label class="search">${I('search')}<input class="input" id="jalBuscar" inputmode="numeric" maxlength="2" placeholder="Buscar número" value="${esc(state.jalBuscar)}" autocomplete="off"></label>
        <button class="btn btn-primary" data-act="importar">${I('upload')} Importar Excel</button>
      </div>
    </div>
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
            <span>Números con jaladera: <b>${Object.keys(state.jal).length}</b> de 100</span>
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
    <p class="sub">Cada 10 minutos (de 11 AM a 11 PM) se buscan los resultados de Nicaragua y Costa Rica y se guardan solos. Nunca reemplaza lo que alguien registró a mano.</p>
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
  const lista = state.jal[n] || [];
  const m = modal(`<form class="modal-form">
    <div class="row" style="gap:12px">${ball(n, 'md', 'gold')}<div><h3 style="margin:0">Jaladera del ${n}</h3><p class="muted">${lista.length} números</p></div></div>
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
      const r = await conPin((pin) => store.guardarJaladera(pin, n, nueva));
      if (r === CANCEL) return;
      m.cerrar(); toast(`Jaladera del ${n} guardada`, 'ok'); await recargar();
    } catch (ex) { $('#jErr', m.el).textContent = ex.message; }
  });
}

async function importarArchivo(file) {
  let info;
  try {
    toast('Leyendo archivo…');
    info = await leerArchivoJaladeras(file);
  } catch (e) { toast(e.message, 'error'); return; }
  const actuales = Object.keys(state.jal).length;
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
    ${actuales ? `<p class="muted" style="font-size:13px">Esto reemplaza la lista actual (${actuales} números).</p>` : ''}
    <p class="form-error" id="iErr"></p>
    <div class="modal-actions"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" id="iOk">Importar ${info.total} números</button></div>
  </div>`, { wide: true });
  $('#iOk', m.el).addEventListener('click', async () => {
    $('#iOk', m.el).disabled = true;
    try {
      const r = await conPin((pin) => store.importarJaladeras(pin, info.datos));
      if (r === CANCEL) { $('#iOk', m.el).disabled = false; return; }
      m.cerrar(); toast(`¡Listo! ${info.total} jaladeras importadas`, 'ok'); await recargar();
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
    const cad = L.cadenaDe(state.sorteos);
    const i = cad.findIndex((x) => x.id === s.id);
    if (i >= 0 && i < cad.length - 1) { state.selId = cad[i + 1].id; render(); }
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
  importar: () => { const f = $('#fileIn'); f.value = ''; f.click(); },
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
  regSub: (b) => { state.region.sub = b.dataset.v; state.editando = false; render(); },
  regSel: (b) => { state.region.sel[state.region.cod] = b.dataset.id; state.editando = false; state.hl = null; render(); },
  regRango: (b) => { state.region.rango = +b.dataset.v; render(); },
  regMas: () => { state.region.verDias += 14; render(); },
  regIr: (b) => {
    state.fecha = b.dataset.f; state.region.sel[state.region.cod] = b.dataset.id;
    state.region.sub = 'pronostico'; state.editando = false; render(); scrollTo({ top: 0 });
  },
  regSync: () => sincronizarRegion(),
  borrarResRegion: async (b) => {
    const r = state.region.filas?.find((x) => x.id === b.dataset.id);
    if (!r) return;
    if (!(await confirmar({ titulo: `¿Borrar el ${r.numero}?`, texto: `Se borra el resultado de ${esc(L.REGION[r.pais].nombre)} ${L.fmtHora(r.hora)} del ${L.fmtFecha(r.fecha)}. La carga automática lo volverá a buscar.` }))) return;
    try { if ((await conPin((pin) => store.borrarResultadoRegion(pin, r.id))) !== CANCEL) { toast('Resultado borrado', 'ok'); await recargar(); } }
    catch (e) { toast(e.message, 'error'); }
  },
};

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
  autoSincronizar();
  autoSincronizarRegion();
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
})();
