// Sincroniza 3 Monazos de la JPS (12:55 PM, 4:30 PM y 7:30 PM) y congela las jugadas sugeridas del siguiente
// sorteo (tabla monazos_sugerencias) para medir al algoritmo sin trampa.
//  · Fuentes: API oficial de la JPS + LotteryFool.
// Regla: el dato oficial se guarda al momento y corrige lo registrado a mano; con solo LotteryFool se espera
// ESPERA_FUENTE_UNICA_MIN minutos y no se toca lo que ya exista.
// Los huecos del historial se recuperan solos, HUECOS_POR_VEZ sorteos por revisión.
// Se llama desde pg_cron cada 5 min y desde la app (máximo una revisión real por minuto).
import { createClient } from 'npm:@supabase/supabase-js@2.117.3';
import { juegaJPS } from './calendario.js';
import { MZ, proximoSorteo, sorteoAnterior, sugerir } from './monazos.js';
import { parseApiMonazos, parseLotteryFool } from './parsers.js';

type Fila = { sorteo: number | null; fecha: string; hora: string; numero: string };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const JPS = 'https://integration.jps.go.cr/api/App/tresmonazos';
const NO_EXISTEN = [125, 202, 1645]; // la JPS se saltó estos números de sorteo
const ESPERA_FUENTE_UNICA_MIN = 20;
const MARGEN_MIN = 3;
const HUECOS_POR_VEZ = 500;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });
const minutosDesde = (s: { fecha: string; hora: string }) => Math.floor((Date.now() - Date.parse(`${s.fecha}T${s.hora}:00-06:00`)) / 60000);
const clave = (s: { fecha: string; hora: string }) => `${s.fecha}|${s.hora}`;
const ref = (r: Fila) => ({ fecha: r.fecha, hora: r.hora, numero: r.numero });

async function bajar(url: string) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'es' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.text();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const verificar = new URL(req.url).searchParams.get('verificar') === '1';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, key!, { auth: { persistSession: false } });

  /** Todas las filas de una columna o varias, de 1000 en 1000. */
  async function todas(columnas: string) {
    const out: Fila[] = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await sb.from('monazos_resultados').select(columnas).order('fecha').order('hora').range(i, i + 999);
      if (error) throw error;
      out.push(...(data as unknown as Fila[]));
      if (data!.length < 1000) return out;
    }
  }

  /** Congela las jugadas del siguiente sorteo si no existen, cuando ya entró el resultado anterior (o tras 1 h de espera). */
  async function asegurarSugerencias() {
    const prox = proximoSorteo(Date.now(), juegaJPS);
    if (!prox) return null;
    const { data: ya } = await sb.from('monazos_sugerencias').select('hora').eq('fecha', prox.fecha).eq('hora', prox.hora).maybeSingle();
    if (ya) return { ...prox, nueva: false };
    const ant = sorteoAnterior(prox, juegaJPS);
    if (ant && minutosDesde(ant) < 60) {
      const { data } = await sb.from('monazos_resultados').select('hora').eq('fecha', ant.fecha).eq('hora', ant.hora).maybeSingle();
      if (!data) return { ...prox, nueva: false, espera: ant };
    }
    const [sorteos, { data: listas, error: e1 }] = await Promise.all([todas('fecha,hora,numero'), sb.from('jaladera_listas').select('nombre,datos').order('id')]);
    if (e1) throw e1;
    if (sorteos.length < 1000) return { ...prox, nueva: false, faltaHistorial: sorteos.length };
    const g = sugerir(sorteos, listas ?? [], prox);
    const { error } = await sb.from('monazos_sugerencias').upsert({ ...prox, ...g }, { onConflict: 'fecha,hora', ignoreDuplicates: true });
    if (error) throw error;
    return { ...prox, nueva: true };
  }

  try {
    const { data: ult } = await sb.from('monazos_sync_log').select('*').order('created_at', { ascending: false }).limit(1);
    if (!verificar && ult?.[0] && Date.now() - Date.parse(ult[0].created_at) < 60000) return json({ ok: true, reciente: true, ultima: ult[0] });

    // Sorteos de los últimos 3 días que ya debieron jugarse y no están
    const hoy = Date.now() - 6 * 3600000;
    const dias = [0, 1, 2].map((d) => new Date(hoy - d * 86400000).toISOString().slice(0, 10));
    const { data: existentes, error: e0 } = await sb.from('monazos_resultados').select('sorteo,fecha,hora,numero').gte('fecha', dias[2]);
    if (e0) throw e0;
    const yaHay = new Map((existentes as Fila[]).map((r) => [clave(r), r]));
    const jugados = dias.flatMap((fecha) => MZ.HORAS.map((hora) => ({ fecha, hora }))).filter((s) => juegaJPS(s.fecha, s.hora) && minutosDesde(s) >= MARGEN_MIN);
    const pendientes = jugados.filter((s) => !yaHay.has(clave(s)));
    const sinOficial = jugados.some((s) => yaHay.has(clave(s)) && !yaHay.get(clave(s))!.sorteo);

    // ¿Hay huecos en la numeración?
    const [{ data: mayor }, { count }] = await Promise.all([
      sb.from('monazos_resultados').select('sorteo').not('sorteo', 'is', null).order('sorteo', { ascending: false }).limit(1),
      sb.from('monazos_resultados').select('sorteo', { count: 'exact', head: true }).not('sorteo', 'is', null),
    ]);
    const maximo = mayor?.[0]?.sorteo ?? 0;
    const hayHuecos = !maximo || maximo - NO_EXISTEN.filter((n) => n < maximo).length > (count ?? 0);

    if (!pendientes.length && !sinOficial && !hayHuecos && !verificar) {
      const sug = await asegurarSugerencias();
      const { data: log } = await sb.from('monazos_sync_log').insert({ insertados: 0, detalle: { pendientes: 0, sugerencias: sug, fuentes: {} } }).select().single();
      return json({ ok: true, pendientes: 0, ...log });
    }

    const fuentes: Record<string, string> = {};
    const leer = async (nombre: string, url: string, parse: (t: string) => Fila[]) => {
      try { const l = parse(await bajar(url)); fuentes[nombre] = `ok (${l.length})`; return l; } catch (e) { fuentes[nombre] = (e as Error).message; return null; }
    };
    const [oficial, copia] = await Promise.all([
      leer('JPS', `${JPS}/page`, parseApiMonazos),
      leer('LotteryFool', 'https://www.lotteryfool.com/result/jps-tres-monazos', parseLotteryFool),
    ]);

    // Oficial: lo que falta y lo que se registró a mano (todavía sin número de sorteo)
    const nuevas = (oficial ?? []).filter((r) => { const x = yaHay.get(clave(r)); return r.fecha >= dias[2] && (!x || !x.sorteo); });
    const corregidos = nuevas.filter((r) => yaHay.has(clave(r)) && yaHay.get(clave(r))!.numero !== r.numero).map(ref);
    if (nuevas.length) {
      const { error } = await sb.from('monazos_resultados').upsert(nuevas.map((r) => ({ ...r, autor: 'Auto · JPS' })), { onConflict: 'fecha,hora' });
      if (error) throw error;
    }
    const cargados = new Set(nuevas.map(clave));
    // Respaldo: LotteryFool, solo para lo que la JPS no ha dado
    const mapa = new Map((copia ?? []).map((r) => [clave(r), r]));
    const respaldo = pendientes.filter((s) => !cargados.has(clave(s)) && mapa.has(clave(s)) && minutosDesde(s) >= ESPERA_FUENTE_UNICA_MIN).map((s) => mapa.get(clave(s))!);
    if (respaldo.length) {
      const { error } = await sb.from('monazos_resultados')
        .upsert(respaldo.map((r) => ({ ...r, autor: 'Auto · LotteryFool' })), { onConflict: 'fecha,hora', ignoreDuplicates: true });
      if (error) throw error;
      respaldo.forEach((r) => cargados.add(clave(r)));
    }

    // Huecos: se piden al detalle de cada sorteo (trae los 3 del día, así que basta uno de cada dos)
    let recuperados = 0;
    const tope = Math.max(maximo, ...(oficial ?? []).map((r) => r.sorteo ?? 0));
    if (hayHuecos && tope) {
      const hay = new Set((await todas('sorteo,fecha,hora')).map((r) => r.sorteo));
      const faltan: number[] = [];
      for (let n = tope; n >= 1 && faltan.length < HUECOS_POR_VEZ; n--) if (!hay.has(n) && !NO_EXISTEN.includes(n)) faltan.push(n);
      const cola = faltan.filter((n, i) => i % 2 === 0 || faltan[i - 1] !== n + 1), filas = new Map<string, Fila>();
      await Promise.all(Array.from({ length: 8 }, async () => {
        for (let n = cola.shift(); n; n = cola.shift()) {
          try { for (const r of parseApiMonazos(await bajar(`${JPS}/${n}`))) if (r.sorteo && !hay.has(r.sorteo)) filas.set(clave(r), r); } catch { /* se reintenta en la próxima revisión */ }
        }
      }));
      if (filas.size) {
        const { error } = await sb.from('monazos_resultados').upsert([...filas.values()].map((r) => ({ ...r, autor: 'Carga histórica' })), { onConflict: 'fecha,hora' });
        if (error) throw error;
        recuperados = filas.size;
      }
    }

    // Lo ya registrado contra las dos fuentes (solo aviso)
    const diferencias: unknown[] = [];
    for (const r of existentes as Fila[]) {
      for (const [f, l] of [['JPS', oficial], ['LotteryFool', copia]] as [string, Fila[] | null][]) {
        const x = l?.find((y) => clave(y) === clave(r));
        if (x && x.numero !== r.numero) diferencias.push({ ...ref(r), fuente: f, dice: x.numero });
      }
    }
    const sug = await asegurarSugerencias();
    const insertados = [...nuevas.filter((r) => !yaHay.has(clave(r))), ...respaldo].map(ref);
    const detalle = { insertados, corregidos, recuperados, esperando: pendientes.filter((s) => !cargados.has(clave(s))), diferencias, sugerencias: sug, fuentes };
    const errores = oficial || copia ? [] : ['Ninguna fuente de 3 Monazos respondió'];
    const { data: log } = await sb.from('monazos_sync_log').insert({ insertados: insertados.length, detalle, errores }).select().single();
    await sb.from('monazos_sync_log').delete().lt('created_at', new Date(Date.now() - 14 * 86400000).toISOString());
    return json({ ok: true, ...log });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: (e as Error).message ?? String(e) }, 500);
  }
});
