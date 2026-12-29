// Sincroniza La Diaria de Honduras (11 AM, 3 PM, 9 PM) y El Salvador (11 AM, 6 PM, 9 PM).
//  · El Salvador: API oficial de Loto (loto.sv) + magayo.
//  · Honduras:    DataLoto (datalotohn.com) + Bolita Sabia + magayo (loto.hn bloquea a los servidores).
//  · Papa Caliente (Costa Rica, 11:30 AM y 4 PM): loteriascostarica.com + resultadosloterias.net.
// Regla: si 2 fuentes coinciden se guarda al momento; con una sola fuente se espera
// ESPERA_FUENTE_UNICA_MIN minutos; si no coinciden, no se guarda y se anota el conflicto.
// Nunca sobrescribe un resultado ya registrado.
// Se llama desde pg_cron cada 5 min y desde la app (máximo una revisión real por minuto).
import { createClient } from 'npm:@supabase/supabase-js@2.117.3';
import { CAMPOS_HN, indexar, parseBolita, parseDataLoto, parseLotoSV, parseMagayo, parsePapaLCR, parsePapaRLN } from './parsers.js';

type Pais = 'HN' | 'SV' | 'PC';
type Fila = { fecha: string; hora: string; numero: string };
const HORAS: Record<Pais, string[]> = { HN: ['11:00', '15:00', '21:00'], SV: ['11:00', '18:00', '21:00'], PC: ['11:30', '16:00'] };
const NOMBRE: Record<Pais, string> = { HN: 'Honduras', SV: 'El Salvador', PC: 'Papa Caliente' };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const OFFSET_MIN = -6 * 60; // Honduras, El Salvador y Costa Rica: UTC-6 todo el año
const ESPERA_FUENTE_UNICA_MIN = 20;
const ESPERA_VACIO_MIN = 12 * 60; // un vacío de El Salvador se toma como 00 hasta pasadas 12 horas
const MARGEN_MIN = 3;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });
const isoDia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const minutosDesde = (fecha: string, hora: string) =>
  Math.floor((Date.now() - (Date.parse(`${fecha}T${hora}:00Z`) - OFFSET_MIN * 60000)) / 60000);

const hoyCR = () => isoDia(Date.now() + OFFSET_MIN * 60000);

async function pedir(url: string, form?: Record<string, string>, cookie = '') {
  const r = await fetch(url, {
    method: form ? 'POST' : 'GET',
    headers: { 'User-Agent': UA, 'Accept-Language': 'es', ...(cookie ? { Cookie: cookie } : {}) },
    body: form && new URLSearchParams(form),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${form ? 'POST' : 'GET'}${r.headers.get('cf-mitigated') ? ' (protección anti-robots)' : ''} · ${r.headers.get('server') ?? ''}`);
  return r;
}
const bajar = async (url: string, form?: Record<string, string>) => await (await pedir(url, form)).text();

/** loteriascostarica.com: abre con los resultados de hoy; para otro día usa un formulario con token de sesión. */
async function leerPapaLCR(pedidas: string[]): Promise<Fila[]> {
  const fechas = [...pedidas].sort().reverse(); // primero hoy, que ya viene en la página inicial
  const url = 'https://loteriascostarica.com/';
  const out: Fila[] = [];
  let r = await pedir(url), html = await r.text(), cookie = '';
  for (const f of fechas) {
    if (f === hoyCR()) { out.push(...parsePapaLCR(html, f)); continue; }
    const set = r.headers.getSetCookie().map((c) => c.split(';')[0]);
    if (set.length) cookie = set.join('; ');
    const token = html.match(/name="_token" value="([^"]+)"/)?.[1];
    if (!token) throw new Error('sin formulario de fecha');
    r = await pedir(url, { _token: token, date: f }, cookie);
    html = await r.text();
    out.push(...parsePapaLCR(html, f));
  }
  return out;
}

type Fuente = { nombre: string; leer: (fechas: string[]) => Promise<Fila[]> };
/** Una consulta por fecha pendiente. */
const porFecha = (nombre: string, url: (f: string) => string, parse: (t: string, f: string) => Fila[]): Fuente => ({
  nombre,
  leer: async (fechas) => (await Promise.all(fechas.map(async (f) => parse(await bajar(url(f)), f)))).flat(),
});
/** magayo: una página por horario con los últimos ~30 días. */
const magayo = (pais: string, horas: string[]): Fuente => ({
  nombre: 'magayo',
  leer: async () => (await Promise.all(horas.map(async (h) =>
    parseMagayo(await bajar(`https://www.magayo.com/es/resultados-loteria-3d4d/${pais}/diaria-${h.replace(':', '')}/`), h)))).flat(),
});
const FUENTES: Record<Pais, Fuente[]> = {
  HN: [
    { nombre: 'DataLoto', leer: async () => parseDataLoto(await bajar(`https://datalotohn.com/master-static.json?t=${Date.now()}`), CAMPOS_HN) },
    porFecha('BolitaSabia', (f) => `https://bolitasabia.com/sorteo/${f}`, (t, f) => parseBolita(t, f, HORAS.HN)),
    magayo('honduras', HORAS.HN),
  ],
  SV: [
    {
      nombre: 'Oficial',
      // Se pide también el día siguiente: un 9 PM vacío solo se toma como 00 cuando ya salió un sorteo posterior
      leer: async (fechas) => {
        const dias = [...new Set(fechas.flatMap((f) => [f, isoDia(Date.parse(f + 'T00:00:00Z') + 86400000)]))].filter((f) => f <= hoyCR());
        return parseLotoSV(await Promise.all(dias.map(async (f) => [f, await bajar(`https://loto.sv/api/resultados_diaria_sv.php?fecha=${f}`)])), HORAS.SV,
          (f: string, h: string) => minutosDesde(f, h) >= ESPERA_VACIO_MIN);
      },
    },
    magayo('el-salvador', HORAS.SV),
  ],
  PC: [
    { nombre: 'LoteriasCR', leer: leerPapaLCR },
    {
      nombre: 'ResultadosLoterias',
      leer: async (fechas) => (await Promise.all(fechas.map(async (f) =>
        parsePapaRLN(await bajar('https://resultadosloterias.net/resultados-loteria-la-papa/', f === hoyCR() ? undefined : { lpapa_fecha: f }), f)))).flat(),
    },
  ],
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  const dias = Math.min(7, Math.max(2, Number(url.searchParams.get('dias')) || 2));
  const verificar = url.searchParams.get('verificar') === '1';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, key!, { auth: { persistSession: false } });

  try {
    const { data: ult } = await sb.from('region_sync_log').select('*').order('created_at', { ascending: false }).limit(1);
    if (!verificar && ult?.[0] && Date.now() - Date.parse(ult[0].created_at) < 60000) {
      return json({ ok: true, reciente: true, ultima: ult[0] });
    }

    const hoy = hoyCR();
    const fechas = Array.from({ length: dias }, (_, i) => isoDia(Date.parse(hoy + 'T00:00:00Z') - i * 86400000));
    const { data: existentes, error } = await sb.from('region_resultados')
      .select('id,pais,hora,fecha,numero').gte('fecha', fechas[fechas.length - 1]);
    if (error) throw error;
    const yaHay = new Map(existentes!.map((r) => [`${r.pais}|${r.fecha}|${r.hora}`, r]));

    type Cand = { pais: Pais; fecha: string; hora: string };
    const candidatos: Cand[] = [];
    for (const pais of ['HN', 'SV', 'PC'] as Pais[]) {
      for (const hora of HORAS[pais]) {
        for (const fecha of fechas) if (minutosDesde(fecha, hora) >= MARGEN_MIN) candidatos.push({ pais, fecha, hora });
      }
    }
    const pendientes = candidatos.filter((c) => !yaHay.has(`${c.pais}|${c.fecha}|${c.hora}`));
    if (!pendientes.length && !verificar) {
      const { data: log } = await sb.from('region_sync_log')
        .insert({ insertados: 0, detalle: { pendientes: 0, esperando: [], conflictos: [], diferencias: [], fuentes: {} }, errores: [] })
        .select().single();
      return json({ ok: true, pendientes: 0, ...log });
    }

    // Descargar solo los países y fechas que hacen falta
    const lista = verificar ? candidatos : pendientes;
    const paises = [...new Set(lista.map((c) => c.pais))];
    const estadoFuentes: Record<string, string> = {};
    const datos: Record<Pais, { nombre: string; mapa: Map<string, string> }[]> = { HN: [], SV: [], PC: [] };
    await Promise.all(paises.flatMap((p) => FUENTES[p].map(async (f) => {
      const id = `${p}·${f.nombre}`;
      const fs = [...new Set(lista.filter((c) => c.pais === p).map((c) => c.fecha))];
      try {
        const filas = await f.leer(fs);
        estadoFuentes[id] = `ok (${filas.length})`;
        datos[p].push({ nombre: f.nombre, mapa: indexar(filas) });
      } catch (e) { estadoFuentes[id] = (e as Error).message; }
    })));
    const errores = paises.filter((p) => !datos[p].length).map((p) => `Ninguna fuente de ${NOMBRE[p]} respondió`);

    const resolver = (c: Cand) => {
      const k = `${c.fecha}|${c.hora}`;
      const votos = datos[c.pais].map((d) => ({ f: d.nombre, n: d.mapa.get(k) })).filter((v) => v.n);
      if (!votos.length) return { estado: 'esperando' as const };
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

    const filas: { pais: Pais; hora: string; fecha: string; numero: string; autor: string }[] = [];
    const esperando: unknown[] = [], conflictos: unknown[] = [];
    for (const c of pendientes) {
      const r = resolver(c);
      if (r.estado === 'ok') filas.push({ pais: c.pais, hora: c.hora, fecha: c.fecha, numero: r.numero, autor: r.autor });
      else if (r.estado === 'conflicto') conflictos.push({ ...c, votos: r.votos });
      else esperando.push(c);
    }
    let insertados: unknown[] = [];
    if (filas.length) {
      const { data, error } = await sb.from('region_resultados')
        .upsert(filas, { onConflict: 'pais,hora,fecha', ignoreDuplicates: true })
        .select('pais,hora,fecha,numero');
      if (error) throw error;
      insertados = data ?? [];
    }
    const diferencias: unknown[] = [];
    for (const c of candidatos) {
      const ex = yaHay.get(`${c.pais}|${c.fecha}|${c.hora}`);
      if (!ex) continue;
      const r = resolver(c);
      if (r.estado === 'ok' && r.numero !== ex.numero) diferencias.push({ ...c, registrado: ex.numero, fuente: r.numero });
    }

    const detalle = { insertados, esperando, conflictos, diferencias, fuentes: estadoFuentes };
    const { data: log } = await sb.from('region_sync_log').insert({ insertados: insertados.length, detalle, errores }).select().single();
    await sb.from('region_sync_log').delete().lt('created_at', new Date(Date.now() - 14 * 86400000).toISOString());
    return json({ ok: true, ...log });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: (e as Error).message ?? String(e) }, 500);
  }
});
