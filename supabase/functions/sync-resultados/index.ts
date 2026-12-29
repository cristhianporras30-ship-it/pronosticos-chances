// Sincroniza automáticamente los resultados de los sorteos.
//  · Costa Rica (Nuevos Tiempos): API oficial de la JPS + TiemposHoy + LotteryFool + Lotería y Pirámides.
//  · Nicaragua (Loto Diaria):     LotteryFool + TiemposHoy + Lotería y Pirámides (no hay fuente oficial que responda a servidores).
// Regla: la fuente oficial se guarda al momento, igual que 2 páginas que coincidan; con una sola página se espera
// ESPERA_FUENTE_UNICA_MIN minutos; si no coinciden, no se guarda y se anota el conflicto.
// Nunca sobrescribe un resultado ya registrado: si difiere, lo anota en sync_log.
// Se llama desde pg_cron cada 5 min y desde la app (máximo una revisión real por minuto).
import { createClient } from 'npm:@supabase/supabase-js@2.117.3';
import { juegaJPS } from './calendario.js';
import { indexar, parseApiJPS, parseLotteryFool, parseLyP, parseLyPCR, parseTiemposHoy } from './parsers.js';

type Fila = { fecha: string; hora: string; numero: string };
type Fuente = { nombre: string; url: string; parser: (texto: string) => Fila[]; oficial?: boolean };
const FUENTES: Record<'cr' | 'ni', Fuente[]> = {
  cr: [
    { nombre: 'JPS', url: 'https://integration.jps.go.cr/api/App/nuevostiempos/page', parser: parseApiJPS, oficial: true },
    { nombre: 'TiemposHoy', url: 'https://tiemposhoy.com/', parser: (t) => parseTiemposHoy(t, 'cr') },
    { nombre: 'LotteryFool', url: 'https://www.lotteryfool.com/result/jps-nuevos-tiempos', parser: parseLotteryFool },
    { nombre: 'LyP', url: 'https://loteriaypiramides.com/costa-rica/nuevos-tiempos', parser: parseLyPCR },
  ],
  ni: [
    { nombre: 'LotteryFool', url: 'https://www.lotteryfool.com/result/nicaragua-loto-diaria', parser: parseLotteryFool },
    { nombre: 'TiemposHoy', url: 'https://tiemposhoy.com/', parser: (t) => parseTiemposHoy(t, 'ni') },
    { nombre: 'LyP', url: 'https://loteriaypiramides.com/nicaragua/loto-diaria', parser: parseLyP },
  ],
};
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const OFFSET_MIN = -6 * 60; // Costa Rica y Nicaragua: UTC-6 todo el año
const ESPERA_FUENTE_UNICA_MIN = 20;
const MARGEN_MIN = 3;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const tipoPais = (pais: string): 'cr' | 'ni' | null => (norm(pais) === 'costa rica' ? 'cr' : norm(pais) === 'nicaragua' ? 'ni' : null);
const isoDia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** Minutos transcurridos desde fecha+hora local (UTC-6). */
const minutosDesde = (fecha: string, hora: string) =>
  Math.floor((Date.now() - (Date.parse(`${fecha}T${hora}:00Z`) - OFFSET_MIN * 60000)) / 60000);

async function bajar(url: string) {
  const r = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept': 'application/json, text/html', 'Accept-Language': 'es' },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return new TextDecoder('latin1').decode(await r.arrayBuffer()); // los lectores solo usan ASCII
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const url = new URL(req.url);
  const dias = Math.min(7, Math.max(2, Number(url.searchParams.get('dias')) || 2));
  const verificar = url.searchParams.get('verificar') === '1';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, key!, { auth: { persistSession: false } });

  try {
    // Máximo una revisión real por minuto
    const { data: ult } = await sb.from('sync_log').select('*').order('created_at', { ascending: false }).limit(1);
    if (ult?.[0] && Date.now() - Date.parse(ult[0].created_at) < 60000) {
      return json({ ok: true, reciente: true, ultima: ult[0] });
    }

    const hoy = isoDia(Date.now() + OFFSET_MIN * 60000);
    const fechas = Array.from({ length: dias }, (_, i) => isoDia(Date.parse(hoy + 'T00:00:00Z') - i * 86400000));

    const [{ data: sorteos, error: e1 }, { data: existentes, error: e2 }] = await Promise.all([
      sb.from('sorteos').select('id,pais,hora,activo'),
      sb.from('resultados').select('id,sorteo_id,fecha,numero').gte('fecha', fechas[fechas.length - 1]),
    ]);
    if (e1 || e2) throw e1 || e2;
    const yaHay = new Map(existentes!.map((r) => [`${r.fecha}|${r.sorteo_id}`, r]));

    type Cand = { id: string; pais: string; tipo: 'cr' | 'ni'; fecha: string; hora: string };
    const candidatos: Cand[] = [];
    for (const s of sorteos!) {
      const tipo = tipoPais(s.pais);
      if (!tipo || !s.activo) continue;
      const hora = String(s.hora).slice(0, 5);
      for (const fecha of fechas) {
        if (minutosDesde(fecha, hora) >= MARGEN_MIN) candidatos.push({ id: s.id, pais: s.pais, tipo, fecha, hora });
      }
    }
    // Lo que falta de verdad: en los días sin sorteo de la JPS no se espera nada de Costa Rica
    const pendientes = candidatos.filter((c) => !yaHay.has(`${c.fecha}|${c.id}`) && (c.tipo !== 'cr' || juegaJPS(c.fecha, c.hora)));
    if (!pendientes.length && !verificar) {
      // Todo al día: se anota la revisión (sin descargar nada) para que la app muestre que está funcionando
      const { data: log } = await sb.from('sync_log')
        .insert({ insertados: 0, detalle: { pendientes: 0, esperando: [], conflictos: [], diferencias: [], fuentes: {} }, errores: [] })
        .select().single();
      return json({ ok: true, pendientes: 0, ...log });
    }

    // Descargar solo lo necesario
    const tipos = new Set<'cr' | 'ni'>(verificar ? ['cr', 'ni'] : pendientes.map((p) => p.tipo));
    const estadoFuentes: Record<string, string> = {};
    const datos: Record<'cr' | 'ni', { nombre: string; oficial?: boolean; mapa: Map<string, string> }[]> = { cr: [], ni: [] };
    const paginas = new Map<string, Promise<string>>(); // una misma página puede servir a los dos países
    const pagina = (url: string) => { if (!paginas.has(url)) paginas.set(url, bajar(url)); return paginas.get(url)!; };
    await Promise.all([...tipos].flatMap((t) => FUENTES[t].map(async (f) => {
      const id = `${t.toUpperCase()}·${f.nombre}`;
      try {
        const lista = f.parser(await pagina(f.url));
        estadoFuentes[id] = `ok (${lista.length})`;
        datos[t].push({ nombre: f.nombre, oficial: f.oficial, mapa: indexar(lista) });
      } catch (e) { estadoFuentes[id] = (e as Error).message; }
    })));
    const errores = [...tipos]
      .filter((t) => !datos[t].length)
      .map((t) => `Ninguna fuente de ${t === 'cr' ? 'Costa Rica' : 'Nicaragua'} respondió`);

    /** Decide el número de un sorteo según las fuentes. */
    const resolver = (c: Cand) => {
      const k = `${c.fecha}|${c.hora}`;
      const votos = datos[c.tipo].map((d) => ({ f: d.nombre, n: d.mapa.get(k) })).filter((v) => v.n);
      if (!votos.length) return { estado: 'esperando' as const };
      // El dato oficial manda: basta por sí solo y decide si alguna página publicó otra cosa
      const oficial = datos[c.tipo].find((d) => d.oficial)?.mapa.get(k);
      if (oficial) return { estado: 'ok' as const, numero: oficial, autor: `Auto · ${votos.filter((v) => v.n === oficial).map((v) => v.f).join('+')}` };
      const cuenta = new Map<string, string[]>();
      for (const v of votos) cuenta.set(v.n!, [...(cuenta.get(v.n!) ?? []), v.f]);
      const orden = [...cuenta.entries()].sort((a, b) => b[1].length - a[1].length);
      const [numero, fuentes] = orden[0];
      if (orden.length > 1 && orden[1][1].length >= fuentes.length) {
        return { estado: 'conflicto' as const, votos: Object.fromEntries(votos.map((v) => [v.f, v.n])) };
      }
      if (fuentes.length < 2 && minutosDesde(c.fecha, c.hora) < ESPERA_FUENTE_UNICA_MIN) return { estado: 'esperando' as const };
      return { estado: 'ok' as const, numero, autor: `Auto · ${fuentes.join('+')}` };
    };

    const filas: { sorteo_id: string; fecha: string; numero: string; autor: string }[] = [];
    const esperando: unknown[] = [], conflictos: unknown[] = [];
    for (const c of pendientes) {
      const r = resolver(c);
      const ref = { fecha: c.fecha, pais: c.pais, hora: c.hora };
      if (r.estado === 'ok') filas.push({ sorteo_id: c.id, fecha: c.fecha, numero: r.numero, autor: r.autor });
      else if (r.estado === 'conflicto') conflictos.push({ ...ref, votos: r.votos });
      else esperando.push(ref);
    }

    let insertados: { fecha: string; numero: string; sorteo_id: string }[] = [];
    if (filas.length) {
      const { data, error } = await sb.from('resultados')
        .upsert(filas, { onConflict: 'sorteo_id,fecha', ignoreDuplicates: true })
        .select('fecha,numero,sorteo_id');
      if (error) throw error;
      insertados = data ?? [];
    }

    // Registrados a mano que no coinciden con las fuentes (solo aviso)
    const diferencias: unknown[] = [];
    for (const c of candidatos) {
      const ex = yaHay.get(`${c.fecha}|${c.id}`);
      if (!ex) continue;
      const r = resolver(c);
      if (r.estado === 'ok' && r.numero !== ex.numero) {
        diferencias.push({ fecha: c.fecha, pais: c.pais, hora: c.hora, registrado: ex.numero, fuente: r.numero });
      }
    }

    const porId = new Map(sorteos!.map((s) => [s.id, s]));
    const detalle = {
      insertados: insertados.map((r) => ({
        fecha: r.fecha, pais: porId.get(r.sorteo_id)?.pais, hora: String(porId.get(r.sorteo_id)?.hora).slice(0, 5), numero: r.numero,
      })),
      esperando, conflictos, diferencias, fuentes: estadoFuentes,
    };
    const { data: log } = await sb.from('sync_log').insert({ insertados: insertados.length, detalle, errores }).select().single();
    await sb.from('sync_log').delete().lt('created_at', new Date(Date.now() - 14 * 86400000).toISOString());

    return json({ ok: true, ...log });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: (e as Error).message ?? String(e) }, 500);
  }
});
