// Opinión de una IA gratuita sobre el Gordo Navideño.
// Calcula las estadísticas en el servidor (mismos cálculos que la app: gordo.js es copia de js/gordo.js),
// le pide a la IA un número + serie con su razonamiento y guarda la respuesta en gordo_ia.
//  · IA: Pollinations (gratis, sin llave). Si existe el secreto GEMINI_API_KEY se intenta Gemini primero.
//  · Máximo una opinión nueva cada 10 minutos (para todos); si no, devuelve la última.
import { createClient } from 'npm:@supabase/supabase-js@2.117.3';
import { analizarGordo, resumenParaIA } from './gordo.js';

const ESPERA_MIN = 10;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

const SISTEMA = `Eres un estadístico experto y simpático que ayuda a un grupo de compañeros de trabajo de Costa Rica
a escoger su número para el Gordo Navideño. Sabes que cada sorteo es independiente y que todos los números
tienen la misma probabilidad (1 en 100; con serie 1 en 100 000), y lo dices con honestidad, sin prometer nada.
Aun así, razona con los datos que te doy (frecuencias, terminaciones, decenas, pruebas chi-cuadrado, series)
y escoge UN número de 2 cifras y UNA serie de 3 cifras, explicando por qué de forma clara y divertida.
Ten criterio propio: el modelo de la app ya da su número; tú puedes coincidir o no, pero aporta otro ángulo
(números 'calientes' vs. 'que se deben', terminaciones, decenas, series, años recientes) y menciona un dato concreto.
Responde SOLO con JSON válido, sin texto extra: {"numero":"NN","serie":"NNN","razonamiento":"..."}.
El razonamiento va en español, máximo 110 palabras, sin markdown.`;

type Opinion = { numero: string; serie: string; razonamiento: string; proveedor: string; modelo: string };

function leerJSON(txt: string) {
  const m = txt.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('La IA no respondió en JSON');
  const o = JSON.parse(m[0]);
  const numero = String(o.numero ?? '').replace(/\D/g, '').padStart(2, '0');
  const serie = String(o.serie ?? '').replace(/\D/g, '').padStart(3, '0');
  const razonamiento = String(o.razonamiento ?? '').replace(/[*#_`]/g, '').trim().slice(0, 1200);
  if (!/^\d{2}$/.test(numero) || !/^\d{3}$/.test(serie) || razonamiento.length < 20) throw new Error('Respuesta de la IA incompleta');
  return { numero, serie, razonamiento };
}

async function pollinations(usuario: string): Promise<Opinion> {
  const r = await fetch('https://text.pollinations.ai/openai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'openai',
      messages: [{ role: 'system', content: SISTEMA }, { role: 'user', content: usuario }],
      seed: Math.floor(Math.random() * 1e9),
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) throw new Error(`Pollinations HTTP ${r.status}`);
  const j = await r.json();
  return { ...leerJSON(j.choices?.[0]?.message?.content ?? ''), proveedor: 'Pollinations', modelo: j.model ?? 'openai' };
}

async function gemini(usuario: string, key: string): Promise<Opinion> {
  const modelo = 'gemini-2.5-flash';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SISTEMA }] },
      contents: [{ role: 'user', parts: [{ text: usuario }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 1 },
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) throw new Error(`Gemini HTTP ${r.status}`);
  const j = await r.json();
  const txt = j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
  return { ...leerJSON(txt), proveedor: 'Google Gemini', modelo };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const nueva = new URL(req.url).searchParams.get('nueva') === '1';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, key!, { auth: { persistSession: false } });

  try {
    const { data: ult } = await sb.from('gordo_ia').select('*').order('created_at', { ascending: false }).limit(1);
    const ultima = ult?.[0] ?? null;
    const edad = ultima ? (Date.now() - Date.parse(ultima.created_at)) / 60000 : Infinity;
    if (ultima && (!nueva || edad < ESPERA_MIN)) {
      return json({ ok: true, reciente: nueva, espera_min: nueva ? Math.ceil(ESPERA_MIN - edad) : 0, opinion: ultima });
    }

    const [{ data: frec, error: e1 }, { data: hist, error: e2 }] = await Promise.all([
      sb.from('gordo_frecuencia').select('*'),
      sb.from('gordo_historico').select('anio,numero,serie'),
    ]);
    if (e1 || e2) throw e1 || e2;
    const resumen = resumenParaIA(analizarGordo(frec!, hist!));
    const usuario = `Datos del Gordo Navideño de Costa Rica:\n${JSON.stringify(resumen)}\n\n` +
      (ultima ? `Tu opinión anterior fue ${ultima.numero} serie ${ultima.serie}; puedes cambiarla si quieres.` : '');

    const errores: string[] = [];
    let op: Opinion | null = null;
    const gk = Deno.env.get('GEMINI_API_KEY');
    const intentos = [...(gk ? [() => gemini(usuario, gk)] : []), () => pollinations(usuario), () => pollinations(usuario)];
    for (const f of intentos) {
      try { op = await f(); break; } catch (e) { errores.push((e as Error).message); }
    }
    if (!op) return json({ ok: false, error: 'La IA no respondió, intenta en un rato', detalle: errores, opinion: ultima }, 502);

    const { data: fila, error: e3 } = await sb.from('gordo_ia')
      .insert({ proveedor: op.proveedor, modelo: op.modelo, numero: op.numero, serie: op.serie, texto: op.razonamiento })
      .select().single();
    if (e3) throw e3;
    // Conservar solo las últimas 50
    const { data: viejas } = await sb.from('gordo_ia').select('id').order('created_at', { ascending: false }).range(50, 500);
    if (viejas?.length) await sb.from('gordo_ia').delete().in('id', viejas.map((v) => v.id));
    return json({ ok: true, nueva: true, opinion: fila });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: (e as Error).message ?? String(e) }, 500);
  }
});
