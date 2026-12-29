// Capa de datos: Supabase (compartido) o localStorage (modo local / demo).
import { CONFIG } from './config.js?v=20261228a';
import { normHora } from './logic.js?v=20261228a';

const SUPABASE_ESM = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3/+esm';

export class PinError extends Error {
  constructor(msg = 'PIN incorrecto', code = 'PIN') { super(msg); this.code = code; }
}

/** Mensaje cuando la base bloquea por demasiados intentos con PIN incorrecto. */
export function textoBloqueo(min) {
  const t = min >= 120 ? `${Math.round(min / 60)} horas` : min >= 60 ? '1 hora' : `${min} min`;
  return `Demasiados intentos con PIN incorrecto. Espera ${t} y vuelve a intentar.`;
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));

const normSorteo = (s) => ({ ...s, hora: normHora(s.hora), nombre: s.nombre || '' });

export const SORTEOS_INICIALES = [
  { pais: 'Nicaragua', hora: '11:00', color: '#38bdf8' },
  { pais: 'Nicaragua', hora: '15:00', color: '#38bdf8' },
  { pais: 'Nicaragua', hora: '21:00', color: '#38bdf8' },
  { pais: 'Costa Rica', hora: '12:55', color: '#f43f5e' },
  { pais: 'Costa Rica', hora: '16:30', color: '#f43f5e' },
  { pais: 'Costa Rica', hora: '19:30', color: '#f43f5e' },
];

// ---------------------------------------------------------------- Supabase
class SupaStore {
  constructor(sb) { this.sb = sb; this.modo = 'supabase'; }

  _err(error) {
    const m = error?.message || String(error);
    const bloq = m.match(/BLOQUEADO:(\d+)/);
    if (bloq) return new PinError(textoBloqueo(+bloq[1]), 'BLOQUEADO');
    if (m.includes('PIN_INCORRECTO')) return new PinError('PIN incorrecto', 'PIN');
    if (m.includes('SIN_PIN')) return new PinError('Primero configura el PIN del grupo', 'SIN_PIN');
    if (m.includes('PIN_INVALIDO')) return new Error('El PIN debe tener al menos 4 caracteres');
    return new Error(m);
  }
  async _rpc(fn, args) {
    const { data, error } = await this.sb.rpc(fn, args);
    if (error) throw this._err(error);
    // Las funciones de escritura responden {ok, data} o {error}: el intento fallido queda registrado
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      if (data.error) throw this._err({ message: data.error });
      if ('ok' in data) return data.data ?? null;
    }
    return data;
  }

  async cargarTodo() {
    const [s, j] = await Promise.all([
      this.sb.from('sorteos').select('*').order('hora'),
      this.sb.from('jaladera_listas').select('id,nombre,datos').order('id'),
    ]);
    if (s.error) throw this._err(s.error);
    if (j.error) throw this._err(j.error);
    const resultados = [];
    const paso = 1000;
    for (let desde = 0; ; desde += paso) {
      const { data, error } = await this.sb.from('resultados').select('*')
        .order('fecha').order('id').range(desde, desde + paso - 1);
      if (error) throw this._err(error);
      resultados.push(...data);
      if (data.length < paso) break;
    }
    return { sorteos: s.data.map(normSorteo), resultados, listas: j.data };
  }

  tienePin() { return this._rpc('tiene_pin'); }
  verificarPin(pin) { return this._rpc('verificar_pin', { p_pin: pin }); }
  establecerPin(actual, nuevo) { return this._rpc('establecer_pin', { p_actual: actual || '', p_nuevo: nuevo }); }
  guardarResultado(pin, { sorteo_id, fecha, numero, autor }) {
    return this._rpc('guardar_resultado', { p_pin: pin, p_sorteo_id: sorteo_id, p_fecha: fecha, p_numero: numero, p_autor: autor || null });
  }
  borrarResultado(pin, id) { return this._rpc('borrar_resultado', { p_pin: pin, p_id: id }); }
  guardarSorteo(pin, s) {
    return this._rpc('guardar_sorteo', {
      p_pin: pin, p_id: s.id || null, p_nombre: s.nombre || '', p_pais: s.pais,
      p_hora: s.hora, p_color: s.color, p_activo: s.activo !== false,
    });
  }
  borrarSorteo(pin, id) { return this._rpc('borrar_sorteo', { p_pin: pin, p_id: id }); }
  /** Crea (id null) o cambia una jaladera; lo que venga undefined no se toca. Devuelve su id. */
  guardarLista(pin, { id, nombre, datos }) {
    return this._rpc('guardar_jaladera_lista', { p_pin: pin, p_id: id ?? null, p_nombre: nombre ?? null, p_datos: datos ?? null });
  }
  guardarNumeroLista(pin, id, numero, lista) {
    return this._rpc('guardar_jaladera_numero', { p_pin: pin, p_id: id, p_numero: numero, p_lista: lista });
  }
  borrarLista(pin, id) { return this._rpc('borrar_jaladera_lista', { p_pin: pin, p_id: id }); }

  /** Última revisión automática de resultados (o null). */
  async ultimaSync() {
    const { data, error } = await this.sb.from('sync_log').select('*').order('created_at', { ascending: false }).limit(1);
    if (error) throw this._err(error);
    return data[0] || null;
  }
  /** Pide al servidor buscar resultados nuevos en las páginas oficiales. */
  async sincronizar() {
    const r = await fetch(`${CONFIG.supabaseUrl}/functions/v1/sync-resultados`, {
      method: 'POST',
      headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' },
      body: '{}',
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.error || `No se pudo revisar (HTTP ${r.status})`);
    return j;
  }

  /** Datos del Gordo Navideño: frecuencias, historial y la última opinión de la IA. */
  async cargarGordo() {
    const [f, h, ia] = await Promise.all([
      this.sb.from('gordo_frecuencia').select('*').order('numero'),
      this.sb.from('gordo_historico').select('anio,fecha,numero,serie').order('anio', { ascending: false }),
      this.sb.from('gordo_ia').select('*').order('created_at', { ascending: false }).limit(1),
    ]);
    const e = f.error || h.error || ia.error;
    if (e) throw this._err(e);
    return { frec: f.data, hist: h.data, ia: ia.data[0] || null };
  }
  /** Pide a la IA (Edge Function gordo-ia) su opinión; con nueva=true pide una nueva (máx. 1 cada 10 min). */
  async opinionIA(nueva = false) {
    const r = await fetch(`${CONFIG.supabaseUrl}/functions/v1/gordo-ia${nueva ? '?nueva=1' : ''}`, {
      method: 'POST',
      headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' },
      body: '{}',
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.error || `La IA no respondió (HTTP ${r.status})`);
    return j;
  }

  /** Resultados de Papa Caliente, Honduras y El Salvador, y la última revisión automática. */
  async cargarRegion() {
    const filas = [];
    const paso = 1000;
    for (let desde = 0; ; desde += paso) {
      const { data, error } = await this.sb.from('region_resultados').select('id,pais,hora,fecha,numero,autor,created_at')
        .order('fecha').order('id').range(desde, desde + paso - 1);
      if (error) throw this._err(error);
      filas.push(...data);
      if (data.length < paso) break;
    }
    const { data: log } = await this.sb.from('region_sync_log').select('*').order('created_at', { ascending: false }).limit(1);
    return { filas, sync: log?.[0] || null };
  }
  async sincronizarRegion() {
    const r = await fetch(`${CONFIG.supabaseUrl}/functions/v1/sync-region`, {
      method: 'POST',
      headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' },
      body: '{}',
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.error || `No se pudo revisar (HTTP ${r.status})`);
    return j;
  }
  guardarResultadoRegion(pin, { pais, hora, fecha, numero }) {
    return this._rpc('guardar_resultado_region', { p_pin: pin, p_pais: pais, p_hora: hora, p_fecha: fecha, p_numero: numero });
  }
  borrarResultadoRegion(pin, id) { return this._rpc('borrar_resultado_region', { p_pin: pin, p_id: id }); }

  /** Lotto de la JPS: sorteos, sugerencias congeladas y la última revisión automática. */
  async cargarLotto() {
    const sorteos = [];
    const paso = 1000;
    for (let desde = 0; ; desde += paso) {
      const { data, error } = await this.sb.from('lotto_resultados').select('sorteo,fecha,numeros,revancha,premios,autor')
        .order('sorteo').range(desde, desde + paso - 1);
      if (error) throw this._err(error);
      sorteos.push(...data);
      if (data.length < paso) break;
    }
    const [{ data: sug, error: e2 }, { data: log }] = await Promise.all([
      this.sb.from('lotto_sugerencias').select('sorteo,fecha,secuencias,modelo,created_at').order('sorteo'),
      this.sb.from('lotto_sync_log').select('*').order('created_at', { ascending: false }).limit(1),
    ]);
    if (e2) throw this._err(e2);
    return { sorteos, sugerencias: sug, sync: log?.[0] || null };
  }
  async sincronizarLotto() {
    const r = await fetch(`${CONFIG.supabaseUrl}/functions/v1/sync-lotto`, {
      method: 'POST',
      headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' },
      body: '{}',
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.error || `No se pudo revisar (HTTP ${r.status})`);
    return j;
  }
  guardarResultadoLotto(pin, { sorteo, fecha, numeros, revancha }) {
    return this._rpc('guardar_resultado_lotto', { p_pin: pin, p_sorteo: sorteo, p_fecha: fecha, p_numeros: numeros, p_revancha: revancha });
  }
  borrarResultadoLotto(pin, sorteo) { return this._rpc('borrar_resultado_lotto', { p_pin: pin, p_sorteo: sorteo }); }

  /** 3 Monazos desde enero de 2026, las jugadas sugeridas antes de cada sorteo (últimos 100 días) y la última revisión. */
  async cargarMonazos() {
    const sorteos = [], paso = 1000;
    for (let desde = 0; ; desde += paso) {
      const { data, error } = await this.sb.from('monazos_resultados').select('sorteo,fecha,hora,numero').gte('fecha', '2026-01-01')
        .order('fecha').order('hora').range(desde, desde + paso - 1);
      if (error) throw this._err(error);
      sorteos.push(...data);
      if (data.length < paso) break;
    }
    const nuevas = (columnas, n) => this.sb.from('monazos_sugerencias').select(columnas).order('fecha', { ascending: false }).order('hora', { ascending: false }).limit(n);
    const [{ data: sug, error: e2 }, { data: mod }, { data: log }] = await Promise.all([
      nuevas('fecha,hora,jugadas', 300), nuevas('modelo', 1),
      this.sb.from('monazos_sync_log').select('*').order('created_at', { ascending: false }).limit(1),
    ]);
    if (e2) throw this._err(e2);
    return { sorteos, sugerencias: sug.reverse(), modelo: mod?.[0]?.modelo || null, sync: log?.[0] || null };
  }
  async sincronizarMonazos() {
    const r = await fetch(`${CONFIG.supabaseUrl}/functions/v1/sync-monazos`, {
      method: 'POST',
      headers: { apikey: CONFIG.supabaseKey, 'Content-Type': 'application/json' },
      body: '{}',
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.error || `No se pudo revisar (HTTP ${r.status})`);
    return j;
  }
  guardarResultadoMonazos(pin, { fecha, hora, numero }) {
    return this._rpc('guardar_resultado_monazos', { p_pin: pin, p_fecha: fecha, p_hora: hora, p_numero: numero });
  }

  suscribir(cb) {
    let t;
    const aviso = () => { clearTimeout(t); t = setTimeout(cb, 250); };
    const ch = this.sb.channel('cambios');
    for (const table of ['resultados', 'sorteos', 'jaladera_listas', 'region_resultados', 'lotto_resultados', 'lotto_sugerencias', 'monazos_resultados', 'monazos_sugerencias']) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table }, aviso);
    }
    ch.subscribe();
    return () => this.sb.removeChannel(ch);
  }
}

// ---------------------------------------------------------------- Local
const LS_KEY = 'pc_local_v1';
class LocalStore {
  constructor() {
    this.modo = 'local';
    let d = null;
    try { d = JSON.parse(localStorage.getItem(LS_KEY)); } catch { /* sin storage */ }
    this.d = d || {
      pin: null,
      sorteos: SORTEOS_INICIALES.map((s) => ({ id: uid(), nombre: '', activo: true, ...s })),
      resultados: [],
    };
    // Antes había una sola jaladera (jal): pasa a ser la primera de la lista
    if (!this.d.listas) { this.d.listas = [{ id: 1, nombre: 'Jaladera 1', datos: this.d.jal || {} }]; delete this.d.jal; }
  }
  _save() { try { localStorage.setItem(LS_KEY, JSON.stringify(this.d)); } catch { /* ignorar */ } }
  _pin(pin) {
    if (!this.d.pin) throw new PinError('Primero configura el PIN del grupo', 'SIN_PIN');
    if (pin !== this.d.pin) throw new PinError();
  }
  async cargarTodo() {
    return structuredClone({ sorteos: this.d.sorteos.map(normSorteo), resultados: this.d.resultados, listas: this.d.listas });
  }
  async tienePin() { return !!this.d.pin; }
  async verificarPin(pin) { return !!this.d.pin && pin === this.d.pin; }
  async establecerPin(actual, nuevo) {
    if (!nuevo || nuevo.length < 4) throw new Error('El PIN debe tener al menos 4 caracteres');
    if (this.d.pin) this._pin(actual);
    this.d.pin = nuevo; this._save();
  }
  async guardarResultado(pin, r) {
    this._pin(pin);
    const i = this.d.resultados.findIndex((x) => x.sorteo_id === r.sorteo_id && x.fecha === r.fecha);
    const row = { id: i >= 0 ? this.d.resultados[i].id : uid(), sorteo_id: r.sorteo_id, fecha: r.fecha,
      numero: r.numero, autor: r.autor || null, created_at: new Date().toISOString() };
    if (i >= 0) this.d.resultados[i] = row; else this.d.resultados.push(row);
    this._save(); return row;
  }
  async borrarResultado(pin, id) { this._pin(pin); this.d.resultados = this.d.resultados.filter((r) => r.id !== id); this._save(); }
  async guardarSorteo(pin, s) {
    this._pin(pin);
    const row = { id: s.id || uid(), nombre: s.nombre || '', pais: s.pais.trim(), hora: s.hora, color: s.color, activo: s.activo !== false };
    const i = this.d.sorteos.findIndex((x) => x.id === row.id);
    if (i >= 0) this.d.sorteos[i] = row; else this.d.sorteos.push(row);
    this._save(); return row;
  }
  async borrarSorteo(pin, id) {
    this._pin(pin);
    this.d.sorteos = this.d.sorteos.filter((s) => s.id !== id);
    this.d.resultados = this.d.resultados.filter((r) => r.sorteo_id !== id);
    this._save();
  }
  async guardarLista(pin, { id, nombre, datos }) {
    this._pin(pin);
    let x = this.d.listas.find((l) => l.id === id);
    if (!x) { x = { id: Math.max(0, ...this.d.listas.map((l) => l.id)) + 1, nombre: '', datos: {} }; this.d.listas.push(x); }
    if (nombre) x.nombre = nombre;
    if (datos) x.datos = datos;
    this._save(); return x.id;
  }
  async guardarNumeroLista(pin, id, numero, lista) { this._pin(pin); this.d.listas.find((l) => l.id === id).datos[numero] = lista; this._save(); }
  async borrarLista(pin, id) {
    this._pin(pin);
    if (this.d.listas.length < 2) throw new Error('Tiene que quedar al menos una jaladera');
    this.d.listas = this.d.listas.filter((l) => l.id !== id); this._save();
  }
  async ultimaSync() { return null; }
  async sincronizar() { throw new Error('La carga automática solo funciona en modo nube'); }
  async cargarGordo() { throw new Error('El Gordo Navideño solo está disponible en modo nube'); }
  async opinionIA() { throw new Error('La IA solo está disponible en modo nube'); }
  async cargarRegion() { return { filas: [], sync: null, soloNube: true }; }
  async sincronizarRegion() { throw new Error('La carga automática solo funciona en modo nube'); }
  async guardarResultadoRegion() { throw new Error('Estos sorteos solo están disponibles en modo nube'); }
  async borrarResultadoRegion() { throw new Error('Estos sorteos solo están disponibles en modo nube'); }
  async cargarLotto() { return { sorteos: [], sugerencias: [], sync: null, soloNube: true }; }
  async sincronizarLotto() { throw new Error('La carga automática solo funciona en modo nube'); }
  async guardarResultadoLotto() { throw new Error('El Lotto solo está disponible en modo nube'); }
  async borrarResultadoLotto() { throw new Error('El Lotto solo está disponible en modo nube'); }
  async cargarMonazos() { return { sorteos: [], sugerencias: [], modelo: null, sync: null, soloNube: true }; }
  async sincronizarMonazos() { throw new Error('La carga automática solo funciona en modo nube'); }
  async guardarResultadoMonazos() { throw new Error('3 Monazos solo está disponible en modo nube'); }
  suscribir(cb) {
    const h = (e) => { if (e.key === LS_KEY) { try { this.d = JSON.parse(e.newValue); } catch { /* */ } cb(); } };
    addEventListener('storage', h);
    return () => removeEventListener('storage', h);
  }
}

export async function crearStore() {
  const forzarLocal = new URLSearchParams(location.search).has('local');
  if (!forzarLocal && CONFIG.supabaseUrl && CONFIG.supabaseKey) {
    const { createClient } = await import(SUPABASE_ESM);
    return new SupaStore(createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }));
  }
  return new LocalStore();
}
