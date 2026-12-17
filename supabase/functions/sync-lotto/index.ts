// Sincroniza el Lotto de la JPS (lunes, miércoles y sábado, 7:30 p. m. hora de Costa Rica) y congela
// las 3 secuencias sugeridas del siguiente sorteo (tabla lotto_sugerencias) para medir al modelo sin trampa.
//  · Fuentes: API oficial de la JPS + Lotería y Pirámides.
// Regla: si las 2 fuentes coinciden (Lotto y Revancha, en orden) se guarda al momento; con una sola fuente
// se espera ESPERA_FUENTE_UNICA_MIN minutos; si no coinciden, no se guarda y se anota el conflicto.
// Nunca sobrescribe un sorteo ya registrado. Máximo una revisión real por minuto.
import { createClient } from 'npm:@supabase/supabase-js@2.117.3';
import { parseJPS, parseLyP } from './parsers.js';
import { generarSugerencias, LOTTO, proximoSorteo } from './lotto.js';

type Fila = { sorteo: number; fecha: string | null; numeros: number[]; revancha: number[] | null; premios: unknown };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const OFFSET_MIN = -6 * 60; // Costa Rica: UTC-6
const ESPERA_FUENTE_UNICA_MIN = 20;
const MARGEN_MIN = 5;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });
const minutosDesde = (fecha: string) =>
  Math.floor((Date.now() - (Date.parse(`${fecha}T${LOTTO.HORA}:00Z`) - OFFSET_MIN * 60000)) / 60000);

async function bajar(url: string) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'es' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.text();
}
const JPS = 'https://integration.jps.go.cr/api/App/lotto';
const FUENTES: { nombre: string; leer: (pendientes: number[]) => Promise<Fila[]> }[] = [
  {
    nombre: 'JPS',
    leer: async (pend) => {
      const extra = pend.filter((n) => n !== pend.at(-1)).slice(-6);
      const textos = await Promise.all([bajar(`${JPS}/last`), ...extra.map((n) => bajar(`${JPS}/${n}`).catch(() => '[]'))]);
      return textos.flatMap((t) => parseJPS(t));
    },
  },
  { nombre: 'LyP', leer: async () => parseLyP(await bajar('https://loteriaypiramides.com/costa-rica/lotto')) },
];
const igual = (a: Fila, b: Fila) =>
  a.numeros.join() === b.numeros.join() && (a.revancha ?? []).join() === (b.revancha ?? []).join();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  const verificar = url.searchParams.get('verificar') === '1';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, key!, { auth: { persistSession: false } });

  /** Congela las sugerencias del siguiente sorteo si todavía no existen. */
  async function asegurarSugerencias() {
    const todos: { sorteo: number; fecha: string; numeros: number[]; revancha: number[] | null }[] = [];
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await sb.from('lotto_resultados').select('sorteo,fecha,numeros,revancha')
        .order('sorteo').range(desde, desde + 999);
      if (error) throw error;
      todos.push(...data!);
      if (data!.length < 1000) break;
    }
    if (!todos.length) return null;
    const prox = proximoSorteo(todos.at(-1)!);
    const { data: ya } = await sb.from('lotto_sugerencias').select('sorteo').eq('sorteo', prox.sorteo).maybeSingle();
    if (ya) return { sorteo: prox.sorteo, nueva: false };
    const g = generarSugerencias(todos, { numero: prox.sorteo });
    const { error } = await sb.from('lotto_sugerencias')
      .upsert({ sorteo: prox.sorteo, fecha: prox.fecha, secuencias: g.secuencias, modelo: g.modelo }, { onConflict: 'sorteo', ignoreDuplicates: true });
    if (error) throw error;
    return { sorteo: prox.sorteo, nueva: true };
  }

  try {
    const { data: ult } = await sb.from('lotto_sync_log').select('*').order('created_at', { ascending: false }).limit(1);
    if (!verificar && ult?.[0] && Date.now() - Date.parse(ult[0].created_at) < 60000) {
      return json({ ok: true, reciente: true, ultima: ult[0] });
    }

    const { data: ultimo, error } = await sb.from('lotto_resultados').select('sorteo,fecha,numeros,revancha')
      .order('sorteo', { ascending: false }).limit(8);
    if (error) throw error;
    if (!ultimo?.length) throw new Error('No hay historial del Lotto');

    // Sorteos que ya debieron jugarse y no están
    const pendientes: { sorteo: number; fecha: string }[] = [];
    let p = proximoSorteo(ultimo[0]);
    while (minutosDesde(p.fecha) >= MARGEN_MIN && pendientes.length < 10) { pendientes.push(p); p = proximoSorteo(p); }

    if (!pendientes.length && !verificar) {
      const sug = await asegurarSugerencias();
      const { data: log } = await sb.from('lotto_sync_log')
        .insert({ insertados: 0, detalle: { pendientes: 0, sugerencias: sug, fuentes: {} }, errores: [] }).select().single();
      return json({ ok: true, pendientes: 0, ...log });
    }

    const estadoFuentes: Record<string, string> = {};
    const datos: { nombre: string; mapa: Map<number, Fila> }[] = [];
    await Promise.all(FUENTES.map(async (f) => {
      try {
        const filas = await f.leer(pendientes.map((x) => x.sorteo));
        estadoFuentes[f.nombre] = `ok (${filas.length})`;
        datos.push({ nombre: f.nombre, mapa: new Map(filas.map((r) => [r.sorteo, r])) });
      } catch (e) { estadoFuentes[f.nombre] = (e as Error).message; }
    }));
    const errores = datos.length ? [] : ['Ninguna fuente del Lotto respondió'];

    const filas: Record<string, unknown>[] = [];
    const esperando: unknown[] = [], conflictos: unknown[] = [];
    for (const pend of pendientes) {
      const votos = datos.map((d) => ({ f: d.nombre, r: d.mapa.get(pend.sorteo) })).filter((v) => v.r) as { f: string; r: Fila }[];
      if (!votos.length) { esperando.push(pend); continue; }
      const a = votos[0].r;
      if (votos.some((v) => !igual(v.r, a))) {
        conflictos.push({ ...pend, votos: Object.fromEntries(votos.map((v) => [v.f, { numeros: v.r.numeros, revancha: v.r.revancha }])) });
        continue;
      }
      if (votos.length < 2 && minutosDesde(pend.fecha) < ESPERA_FUENTE_UNICA_MIN) { esperando.push(pend); continue; }
      const jps = votos.find((v) => v.f === 'JPS')?.r;
      filas.push({
        // la fecha oficial manda si la JPS movió el sorteo
        sorteo: pend.sorteo, fecha: jps?.fecha ?? pend.fecha, numeros: a.numeros, revancha: a.revancha,
        premios: jps?.premios ?? null, autor: `Auto · ${votos.map((v) => v.f).join('+')}`,
      });
    }
    // Solo se insertan en orden: un hueco detiene los siguientes (para que la fecha calculada sea correcta)
    const consecutivas: Record<string, unknown>[] = [];
    for (const f of filas) {
      if (f.sorteo !== (consecutivas.length ? (consecutivas.at(-1)!.sorteo as number) + 1 : ultimo[0].sorteo + 1)) break;
      consecutivas.push(f);
    }
    let insertados: unknown[] = [];
    if (consecutivas.length) {
      const { data, error } = await sb.from('lotto_resultados')
        .upsert(consecutivas, { onConflict: 'sorteo', ignoreDuplicates: true }).select('sorteo,fecha,numeros,revancha');
      if (error) throw error;
      insertados = data ?? [];
    }
    // Revisión de los ya registrados (solo informativa)
    const diferencias: unknown[] = [];
    for (const r of ultimo) {
      for (const d of datos) {
        const x = d.mapa.get(r.sorteo);
        if (x && !igual(x, r as Fila)) diferencias.push({ sorteo: r.sorteo, fuente: d.nombre, registrado: r.numeros, fuenteDice: x.numeros });
      }
    }
    const sug = await asegurarSugerencias();
    const detalle = { insertados, esperando, conflictos, diferencias, sugerencias: sug, fuentes: estadoFuentes };
    const { data: log } = await sb.from('lotto_sync_log').insert({ insertados: insertados.length, detalle, errores }).select().single();
    await sb.from('lotto_sync_log').delete().lt('created_at', new Date(Date.now() - 30 * 86400000).toISOString());
    return json({ ok: true, ...log });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: (e as Error).message ?? String(e) }, 500);
  }
});
