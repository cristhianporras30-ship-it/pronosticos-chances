-- =====================================================================
--  Pronósticos Chances · Esquema de base de datos (Supabase / Postgres)
--  Lectura pública (anon) · Escritura solo mediante funciones con PIN
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Tablas ----------
create table if not exists public.sorteos (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null default '',
  pais       text not null check (length(trim(pais)) between 1 and 40),
  hora       time not null,
  color      text not null default '#38bdf8' check (color ~ '^#[0-9a-fA-F]{6}$'),
  activo     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.resultados (
  id         uuid primary key default gen_random_uuid(),
  sorteo_id  uuid not null references public.sorteos(id) on delete cascade,
  fecha      date not null,
  numero     text not null check (numero ~ '^[0-9]{2}$'),
  autor      text check (autor is null or length(autor) <= 40),
  created_at timestamptz not null default now(),
  unique (sorteo_id, fecha)
);
create index if not exists resultados_fecha_idx on public.resultados (fecha);

create table if not exists public.jaladeras (
  numero     text primary key check (numero ~ '^[0-9]{2}$'),
  lista      text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- Tabla privada: solo accesible por las funciones (security definer)
create table if not exists public.ajustes (
  id       int primary key default 1 check (id = 1),
  pin_hash text
);

-- ---------- Seguridad (RLS) ----------
alter table public.sorteos    enable row level security;
alter table public.resultados enable row level security;
alter table public.jaladeras  enable row level security;
alter table public.ajustes    enable row level security;

create policy "lectura publica sorteos"    on public.sorteos    for select to anon, authenticated using (true);
create policy "lectura publica resultados" on public.resultados for select to anon, authenticated using (true);
create policy "lectura publica jaladeras"  on public.jaladeras  for select to anon, authenticated using (true);
-- ajustes: sin políticas → nadie la lee desde la API
revoke all on public.ajustes from anon, authenticated;

-- ---------- Helpers privados (no expuestos por la API) ----------
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create or replace function privado.pin_ok(p_pin text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.ajustes
    where id = 1 and pin_hash is not null
      and pin_hash = extensions.crypt(coalesce(p_pin, ''), pin_hash)
  );
$$;

-- Intentos fallidos de PIN (para bloquear fuerza bruta)
create table if not exists privado.pin_fallos (
  id         bigint generated always as identity primary key,
  ip         text not null,
  created_at timestamptz not null default now()
);
create index if not exists pin_fallos_ip_idx on privado.pin_fallos (ip, created_at desc);
create index if not exists pin_fallos_created_idx on privado.pin_fallos (created_at desc);
revoke all on privado.pin_fallos from public, anon, authenticated;

-- cf-connecting-ip lo pone Cloudflare y el cliente no puede falsificarlo (x-forwarded-for sí)
create or replace function privado.ip_cliente()
returns text language sql stable set search_path = '' as $$
  select coalesce(
    nullif(trim(current_setting('request.headers', true)::json ->> 'cf-connecting-ip'), ''),
    nullif(trim(regexp_replace(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), '^.*,', '')), ''),
    'desconocida');
$$;

-- Límites: 8 fallos seguidos desde un mismo equipo → 15 min de espera;
--          60 fallos en 24 h entre todos → bloqueo general (protege contra cambiar de IP).
-- Devuelve los minutos que faltan (0 = no hay bloqueo).
create or replace function privado.pin_bloqueo(p_ip text)
returns int language plpgsql security definer set search_path = '' as $$
declare n int; t timestamptz;
begin
  select count(*), max(created_at) into n, t from privado.pin_fallos
   where ip = p_ip and created_at > now() - interval '15 minutes';
  if n >= 8 then return greatest(1, ceil(extract(epoch from (t + interval '15 minutes' - now())) / 60)::int); end if;

  select count(*), min(created_at) into n, t from privado.pin_fallos
   where created_at > now() - interval '24 hours';
  if n >= 60 then return greatest(1, ceil(extract(epoch from (t + interval '24 hours' - now())) / 60)::int); end if;
  return 0;
end;
$$;

-- Revisa el PIN sin lanzar error (así el intento fallido queda guardado).
-- Devuelve null si es correcto, o 'SIN_PIN' / 'BLOQUEADO:<min>' / 'PIN_INCORRECTO'.
create or replace function privado.revisar_pin(p_pin text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_ip text := privado.ip_cliente(); m int;
begin
  perform pg_advisory_xact_lock(hashtext('pronosticos_pin'));  -- un intento a la vez (evita probar en paralelo)
  if not exists (select 1 from public.ajustes where id = 1 and pin_hash is not null) then
    return 'SIN_PIN';
  end if;
  m := privado.pin_bloqueo(v_ip);
  if m > 0 then return 'BLOQUEADO:' || m; end if;
  if privado.pin_ok(p_pin) then
    delete from privado.pin_fallos where ip = v_ip;
    return null;
  end if;
  insert into privado.pin_fallos (ip) values (v_ip);
  delete from privado.pin_fallos where created_at < now() - interval '2 days';
  perform pg_sleep(0.6);  -- frena intentos por fuerza bruta
  return 'PIN_INCORRECTO';
end;
$$;

-- ---------- API pública (RPC) ----------
-- Las funciones de escritura devuelven {"ok": true, "data": ...} o {"error": "<código>"}.
create or replace function public.tiene_pin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ajustes where id = 1 and pin_hash is not null);
$$;

create or replace function public.verificar_pin(p_pin text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare e text := privado.revisar_pin(p_pin);
begin
  if e like 'BLOQUEADO:%' then raise exception '%', e; end if;  -- nada que guardar: se puede lanzar
  return e is null;
end;
$$;

create or replace function public.establecer_pin(p_actual text, p_nuevo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text;
begin
  if p_nuevo is null or length(p_nuevo) < 4 or length(p_nuevo) > 64 then
    return jsonb_build_object('error', 'PIN_INVALIDO');
  end if;
  if exists (select 1 from public.ajustes where id = 1 and pin_hash is not null) then
    e := privado.revisar_pin(p_actual);
    if e is not null then return jsonb_build_object('error', e); end if;
  end if;
  insert into public.ajustes (id, pin_hash)
  values (1, extensions.crypt(p_nuevo, extensions.gen_salt('bf')))
  on conflict (id) do update set pin_hash = excluded.pin_hash;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.guardar_resultado(
  p_pin text, p_sorteo_id uuid, p_fecha date, p_numero text, p_autor text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.resultados; e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  insert into public.resultados (sorteo_id, fecha, numero, autor)
  values (p_sorteo_id, p_fecha, p_numero, nullif(left(trim(coalesce(p_autor, '')), 40), ''))
  on conflict (sorteo_id, fecha) do update
    set numero = excluded.numero, autor = excluded.autor, created_at = now()
  returning * into r;
  return jsonb_build_object('ok', true, 'data', to_jsonb(r));
end;
$$;

create or replace function public.borrar_resultado(p_pin text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  delete from public.resultados where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.guardar_sorteo(
  p_pin text, p_id uuid, p_nombre text, p_pais text, p_hora time, p_color text, p_activo boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.sorteos; e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  if p_id is null then
    insert into public.sorteos (nombre, pais, hora, color, activo)
    values (coalesce(trim(p_nombre), ''), trim(p_pais), p_hora, p_color, coalesce(p_activo, true))
    returning * into s;
  else
    update public.sorteos
       set nombre = coalesce(trim(p_nombre), ''), pais = trim(p_pais), hora = p_hora,
           color = p_color, activo = coalesce(p_activo, true)
     where id = p_id
    returning * into s;
  end if;
  return jsonb_build_object('ok', true, 'data', to_jsonb(s));
end;
$$;

create or replace function public.borrar_sorteo(p_pin text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  delete from public.sorteos where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- p_datos: {"00": ["12","34",...], "01": [...], ...}  → reemplaza toda la tabla
create or replace function public.importar_jaladeras(p_pin text, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare n int; e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  delete from public.jaladeras where numero is not null;
  insert into public.jaladeras (numero, lista)
  select key, array(select jsonb_array_elements_text(value))
  from jsonb_each(p_datos)
  where key ~ '^[0-9]{2}$';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'data', n);
end;
$$;

create or replace function public.guardar_jaladera(p_pin text, p_numero text, p_lista text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  insert into public.jaladeras (numero, lista, updated_at)
  values (p_numero, coalesce(p_lista, '{}'), now())
  on conflict (numero) do update set lista = excluded.lista, updated_at = now();
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on all functions in schema privado from public, anon, authenticated;
revoke execute on function
  public.tiene_pin(), public.verificar_pin(text), public.establecer_pin(text, text),
  public.guardar_resultado(text, uuid, date, text, text), public.borrar_resultado(text, uuid),
  public.guardar_sorteo(text, uuid, text, text, time, text, boolean), public.borrar_sorteo(text, uuid),
  public.importar_jaladeras(text, jsonb), public.guardar_jaladera(text, text, text[])
from public;
grant execute on function
  public.tiene_pin(), public.verificar_pin(text), public.establecer_pin(text, text),
  public.guardar_resultado(text, uuid, date, text, text), public.borrar_resultado(text, uuid),
  public.guardar_sorteo(text, uuid, text, text, time, text, boolean), public.borrar_sorteo(text, uuid),
  public.importar_jaladeras(text, jsonb), public.guardar_jaladera(text, text, text[])
to anon, authenticated;

-- ---------- Tiempo real ----------
alter publication supabase_realtime add table public.sorteos, public.resultados, public.jaladeras;

-- ---------- Sorteos iniciales ----------
insert into public.sorteos (pais, hora, color) values
  ('Nicaragua',  '11:00', '#38bdf8'),
  ('Nicaragua',  '15:00', '#38bdf8'),
  ('Nicaragua',  '21:00', '#38bdf8'),
  ('Costa Rica', '12:55', '#f43f5e'),
  ('Costa Rica', '16:30', '#f43f5e'),
  ('Costa Rica', '19:30', '#f43f5e');

-- ---------- Carga automática de resultados ----------
-- Bitácora de la Edge Function sync-resultados (supabase/functions/sync-resultados)
create table if not exists public.sync_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  insertados int not null default 0,
  detalle jsonb not null default '{}'::jsonb,
  errores jsonb not null default '[]'::jsonb
);
create index if not exists sync_log_created_idx on public.sync_log (created_at desc);
alter table public.sync_log enable row level security;
create policy "lectura publica sync_log" on public.sync_log for select to anon, authenticated using (true);

-- Programación: cada 5 min de 11:00 a 22:59 hora CR/NI (UTC-6) = 17:00–04:59 UTC
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.schedule(
  'sync-resultados',
  '*/5 17-23,0-4 * * *',
  $$ select net.http_post(
       url := 'https://<PROYECTO>.supabase.co/functions/v1/sync-resultados',
       headers := '{"Content-Type":"application/json","apikey":"<PUBLISHABLE_KEY>"}'::jsonb,
       body := '{}'::jsonb,
       timeout_milliseconds := 60000
     ); $$
);
select cron.schedule('limpiar-cron-historial', '15 10 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '7 days'; $$);

-- ============================================================ Gordo Navideño
-- Premio mayor del Gordo Navideño (JPS, Lotería Nacional) por año
create table if not exists public.gordo_historico (
  anio    int primary key,
  fecha   date,
  numero  text not null check (numero ~ '^[0-9]{2}$'),
  serie   text check (serie ~ '^[0-9]{3}$'),
  fuente  text not null
);
-- Veces que cada número ha sido premio mayor (1960 en adelante)
create table if not exists public.gordo_frecuencia (
  numero text primary key check (numero ~ '^[0-9]{2}$'),
  veces  int not null default 0,
  desde  int not null default 1960,
  hasta  int not null
);
-- Opiniones generadas por IA (las escribe la Edge Function gordo-ia; se guardan las últimas 50)
create table if not exists public.gordo_ia (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  proveedor  text not null,
  modelo     text,
  numero     text check (numero ~ '^[0-9]{2}$'),
  serie      text check (serie ~ '^[0-9]{3}$'),
  texto      text not null
);
create index if not exists gordo_ia_created_idx on public.gordo_ia (created_at desc);

alter table public.gordo_historico  enable row level security;
alter table public.gordo_frecuencia enable row level security;
alter table public.gordo_ia         enable row level security;
create policy "lectura publica gordo_historico"  on public.gordo_historico  for select to anon, authenticated using (true);
create policy "lectura publica gordo_frecuencia" on public.gordo_frecuencia for select to anon, authenticated using (true);
create policy "lectura publica gordo_ia"         on public.gordo_ia         for select to anon, authenticated using (true);

insert into public.gordo_historico (anio, fecha, numero, serie, fuente) values
 (1960, '1960-12-18', '30', '504', 'La Nación'),
 (1963, null, '62', null, 'La Nación'), (1964, null, '15', null, 'La Nación · Telediario'),
 (1968, null, '30', null, 'La Nación · Telediario'), (1969, null, '03', null, 'La Nación'),
 (1970, null, '94', null, 'La Nación'), (1973, null, '33', null, 'La Nación'),
 (1975, null, '19', null, 'La Nación · Telediario'), (1978, null, '50', null, 'La Nación'),
 (1983, null, '15', null, 'La Nación · Telediario'), (1985, null, '30', null, 'La Nación · Telediario'),
 (1986, null, '40', null, 'La Nación'), (1987, null, '94', null, 'La Nación'),
 (1991, null, '50', null, 'La Nación'), (1992, null, '25', null, 'La Nación'),
 (1999, null, '06', null, 'La Nación'), (2002, null, '33', null, 'La Nación'),
 (2004, null, '62', null, 'La Nación'), (2005, null, '03', null, 'La Nación'),
 (2006, null, '40', null, 'La Nación'),
 (2008, null, '66', '299', 'Telediario · Teletica'),
 (2009, null, '90', '892', 'Telediario'),
 (2010, null, '41', '744', 'Telediario · Teletica'),
 (2011, null, '25', '186', 'Telediario · El Observador'),
 (2012, null, '70', '726', 'Telediario · El Observador'),
 (2013, null, '67', '615', 'Telediario · El Observador'),
 (2014, null, '29', '508', 'Telediario · El Observador'),
 (2015, null, '63', '139', 'Telediario · El Observador'),
 (2016, null, '93', '938', 'Telediario · El Observador'),
 (2017, null, '06', '489', 'Telediario · El Observador'),
 (2018, null, '19', '198', 'Telediario · El Observador'),
 (2019, null, '15', '589', 'Telediario · El Observador · La Nación'),
 (2020, null, '66', '305', 'Telediario · El Observador · Teletica'),
 (2021, null, '19', '613', 'Telediario · Diario Extra'),
 (2022, null, '00', '773', 'Telediario · Diario Extra'),
 (2023, null, '94', '210', 'Telediario · Diario Extra'),
 (2024, null, '43', '975', 'Telediario · Diario Extra'),
 (2025, '2025-12-14', '78', '714', 'Teletica · La Teja · El Observador')
on conflict (anio) do nothing;

-- Frecuencias 1960–2025: La Nación (dic-2025) da los números que nunca salieron de 1960 a 2024
-- y los que salieron 2 y 3 veces; el resto salió 1 vez. 2025 (78) se suma aparte.
insert into public.gordo_frecuencia (numero, veces, desde, hasta)
select lpad(n::text, 2, '0'),
  case
    when n in (15,19,30,94) then 3
    when n in (3,6,25,33,40,50,62,66) then 2
    when n in (1,2,5,10,11,12,13,14,18,21,22,23,24,26,27,32,34,35,36,38,42,46,47,48,49,53,55,56,57,58,60,64,68,69,
               71,73,76,77,79,80,81,84,85,86,87,88,95,97,98,99) then 0
    else 1
  end, 1960, 2025
from generate_series(0, 99) n
on conflict (numero) do nothing;
-- Cada diciembre: sumar el nuevo número (update gordo_frecuencia set veces = veces + 1 ...; update ... set hasta = <año>)
-- e insertar la fila en gordo_historico.

-- =====================================================================
--  Honduras y El Salvador (La Diaria) · aparte de la cadena principal
-- =====================================================================
create table if not exists public.region_resultados (
  id         uuid primary key default gen_random_uuid(),
  pais       text not null check (pais in ('HN', 'SV', 'PC')), -- PC = Papa Caliente (Costa Rica)
  hora       text not null check (hora ~ '^[0-9]{2}:[0-9]{2}$'),
  fecha      date not null,
  numero     text not null check (numero ~ '^[0-9]{2}$'),
  autor      text check (autor is null or length(autor) <= 60),
  created_at timestamptz not null default now(),
  unique (pais, hora, fecha),
  check ((pais = 'HN' and hora in ('11:00', '15:00', '21:00')) or (pais = 'SV' and (hora in ('11:00', '21:00') or (hora = '18:00' and fecha >= '2026-08-24'))) -- 6 PM: desde el 24 ago 2026
    or (pais = 'PC' and (hora in ('11:30', '16:00') or (hora = '22:00' and fecha < '2026-12-28' and extract(dow from fecha) in (5, 6))))) -- el de las 10 PM se quitó: quedan los viejos y la app no los muestra
);
create index if not exists region_resultados_fecha_idx on public.region_resultados (fecha);
alter table public.region_resultados enable row level security;
create policy "lectura publica region_resultados" on public.region_resultados for select to anon, authenticated using (true);

create table if not exists public.region_sync_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  insertados int not null default 0,
  detalle jsonb not null default '{}'::jsonb,
  errores jsonb not null default '[]'::jsonb
);
create index if not exists region_sync_log_created_idx on public.region_sync_log (created_at desc);
alter table public.region_sync_log enable row level security;
create policy "lectura publica region_sync_log" on public.region_sync_log for select to anon, authenticated using (true);

create or replace function public.guardar_resultado_region(
  p_pin text, p_pais text, p_hora text, p_fecha date, p_numero text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.region_resultados; e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  insert into public.region_resultados (pais, hora, fecha, numero, autor)
  values (p_pais, p_hora, p_fecha, p_numero, 'Manual')
  on conflict (pais, hora, fecha) do update
    set numero = excluded.numero, autor = excluded.autor, created_at = now()
  returning * into r;
  return jsonb_build_object('ok', true, 'data', to_jsonb(r));
end;
$$;

create or replace function public.borrar_resultado_region(p_pin text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  delete from public.region_resultados where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.guardar_resultado_region(text, text, text, date, text), public.borrar_resultado_region(text, uuid) from public;
grant execute on function public.guardar_resultado_region(text, text, text, date, text), public.borrar_resultado_region(text, uuid) to anon, authenticated;

alter publication supabase_realtime add table public.region_resultados;

-- Carga automática (supabase/functions/sync-region): cada 5 min, 2 min después de la de CR/Nica
select cron.schedule(
  'sync-region',
  '2-57/5 17-23,0-4 * * *',
  $$ select net.http_post(
       url := 'https://<PROYECTO>.supabase.co/functions/v1/sync-region',
       headers := '{"Content-Type":"application/json","apikey":"<PUBLISHABLE_KEY>"}'::jsonb,
       body := '{}'::jsonb,
       timeout_milliseconds := 60000
     ); $$
);
-- El historial de 2026 se cargó aparte (comparado entre fuentes); la función solo agrega lo nuevo.

-- =====================================================================
--  Lotto (JPS, Costa Rica) · 5 números del 00 al 40 + Revancha
-- =====================================================================
create table if not exists public.lotto_resultados (
  sorteo     int primary key,
  fecha      date not null,
  numeros    smallint[] not null check (cardinality(numeros) = 5 and 0 <= all (numeros) and 40 >= all (numeros)),
  revancha   smallint[] check (revancha is null or (cardinality(revancha) = 5 and 0 <= all (revancha) and 40 >= all (revancha))),
  premios    jsonb,   -- dosAciertos..cincoAciertos (+Revancha), acumulado y acumuladoRevancha del sorteo siguiente
  autor      text check (autor is null or length(autor) <= 60),
  created_at timestamptz not null default now()
);
create index if not exists lotto_resultados_fecha_idx on public.lotto_resultados (fecha);
alter table public.lotto_resultados enable row level security;
create policy "lectura publica lotto_resultados" on public.lotto_resultados for select to anon, authenticated using (true);

-- Las 3 secuencias sugeridas, congeladas antes de cada sorteo (las escribe sync-lotto con la service role)
create table if not exists public.lotto_sugerencias (
  sorteo     int primary key,
  fecha      date not null,
  secuencias jsonb not null,
  modelo     jsonb,
  created_at timestamptz not null default now()
);
alter table public.lotto_sugerencias enable row level security;
create policy "lectura publica lotto_sugerencias" on public.lotto_sugerencias for select to anon, authenticated using (true);

create table if not exists public.lotto_sync_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  insertados int not null default 0,
  detalle jsonb not null default '{}'::jsonb,
  errores jsonb not null default '[]'::jsonb
);
create index if not exists lotto_sync_log_created_idx on public.lotto_sync_log (created_at desc);
alter table public.lotto_sync_log enable row level security;
create policy "lectura publica lotto_sync_log" on public.lotto_sync_log for select to anon, authenticated using (true);

create or replace function public.guardar_resultado_lotto(
  p_pin text, p_sorteo int, p_fecha date, p_numeros int[], p_revancha int[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.lotto_resultados; e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  if (select count(distinct x) from unnest(p_numeros) x) <> 5 then
    return jsonb_build_object('error', 'Los 5 números del Lotto deben ser distintos');
  end if;
  if p_revancha is not null and (select count(distinct x) from unnest(p_revancha) x) <> 5 then
    return jsonb_build_object('error', 'Los 5 números de la Revancha deben ser distintos');
  end if;
  insert into public.lotto_resultados (sorteo, fecha, numeros, revancha, autor)
  values (p_sorteo, p_fecha, p_numeros::smallint[], p_revancha::smallint[], 'Manual')
  on conflict (sorteo) do update
    set fecha = excluded.fecha, numeros = excluded.numeros, revancha = excluded.revancha, autor = excluded.autor, created_at = now()
  returning * into r;
  return jsonb_build_object('ok', true, 'data', to_jsonb(r));
exception when check_violation then
  return jsonb_build_object('error', 'Los números deben ir del 00 al 40');
end;
$$;

create or replace function public.borrar_resultado_lotto(p_pin text, p_sorteo int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  delete from public.lotto_resultados where sorteo = p_sorteo;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.guardar_resultado_lotto(text, int, date, int[], int[]), public.borrar_resultado_lotto(text, int) from public;
grant execute on function public.guardar_resultado_lotto(text, int, date, int[], int[]), public.borrar_resultado_lotto(text, int) to anon, authenticated;

alter publication supabase_realtime add table public.lotto_resultados, public.lotto_sugerencias;

-- Carga automática (supabase/functions/sync-lotto): sorteos lun/mié/sáb 7:30 p. m. CR = 01:30 UTC mar/jue/dom
select cron.schedule(
  'sync-lotto',
  '*/10 1-4 * * 0,2,4',
  $$ select net.http_post(
       url := 'https://<PROYECTO>.supabase.co/functions/v1/sync-lotto',
       headers := '{"Content-Type":"application/json","apikey":"<PUBLISHABLE_KEY>"}'::jsonb,
       body := '{}'::jsonb,
       timeout_milliseconds := 60000
     ); $$
);
-- El historial 2025-2026 se cargó aparte (API de la JPS comparada sorteo por sorteo con Lotería y Pirámides).

-- =====================================================================
--  3 Monazos (JPS, Costa Rica) · 3 números del 0 al 9, tres sorteos por día
-- =====================================================================
create table if not exists public.monazos_resultados (
  fecha      date not null,
  hora       text not null check (hora in ('12:55', '16:30', '19:30')),
  numero     text not null check (numero ~ '^[0-9]{3}$'),
  sorteo     int unique check (sorteo > 0),   -- número oficial; vacío si se registró a mano o vino de LotteryFool
  autor      text check (autor is null or length(autor) <= 60),
  created_at timestamptz not null default now(),
  primary key (fecha, hora)
);
alter table public.monazos_resultados enable row level security;
create policy "lectura publica monazos_resultados" on public.monazos_resultados for select to anon, authenticated using (true);

-- Las 3 jugadas sugeridas por modalidad, congeladas antes de cada sorteo (las escribe sync-monazos con la service role)
create table if not exists public.monazos_sugerencias (
  fecha      date not null,
  hora       text not null check (hora in ('12:55', '16:30', '19:30')),
  jugadas    jsonb not null,
  modelo     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (fecha, hora)
);
alter table public.monazos_sugerencias enable row level security;
create policy "lectura publica monazos_sugerencias" on public.monazos_sugerencias for select to anon, authenticated using (true);

create table if not exists public.monazos_sync_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  insertados int not null default 0,
  detalle jsonb not null default '{}'::jsonb,
  errores jsonb not null default '[]'::jsonb
);
create index if not exists monazos_sync_log_created_at on public.monazos_sync_log (created_at desc);
alter table public.monazos_sync_log enable row level security;
create policy "lectura publica monazos_sync_log" on public.monazos_sync_log for select to anon, authenticated using (true);

revoke insert, update, delete, truncate on public.monazos_resultados, public.monazos_sugerencias, public.monazos_sync_log from anon, authenticated;

create or replace function public.guardar_resultado_monazos(p_pin text, p_fecha date, p_hora text, p_numero text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.monazos_resultados; e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  -- sin número de sorteo: así la carga automática lo vuelve a comparar con el dato oficial
  insert into public.monazos_resultados (fecha, hora, numero, autor) values (p_fecha, p_hora, p_numero, 'Manual')
  on conflict (fecha, hora) do update set numero = excluded.numero, sorteo = null, autor = excluded.autor, created_at = now()
  returning * into r;
  return jsonb_build_object('ok', true, 'data', to_jsonb(r));
exception when check_violation then
  return jsonb_build_object('error', 'Escribe los 3 números (000 a 999) y un horario válido');
end; $$;

create or replace function public.borrar_resultado_monazos(p_pin text, p_fecha date, p_hora text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  delete from public.monazos_resultados where fecha = p_fecha and hora = p_hora;
  return jsonb_build_object('ok', true);
end; $$;

revoke execute on function public.guardar_resultado_monazos(text, date, text, text), public.borrar_resultado_monazos(text, date, text) from public;
grant execute on function public.guardar_resultado_monazos(text, date, text, text), public.borrar_resultado_monazos(text, date, text) to anon, authenticated;

alter publication supabase_realtime add table public.monazos_resultados, public.monazos_sugerencias;

-- Carga automática (supabase/functions/sync-monazos): cada 5 min desde las 12:04 PM hasta las 10:59 PM de Costa Rica.
-- El historial desde 2019 lo llena la misma función: recupera sola los sorteos que falten (500 por revisión).
select cron.schedule(
  'sync-monazos',
  '4-59/5 18-23,0-4 * * *',
  $$ select net.http_post(
       url := 'https://<PROYECTO>.supabase.co/functions/v1/sync-monazos',
       headers := '{"Content-Type":"application/json","apikey":"<PUBLISHABLE_KEY>"}'::jsonb,
       body := '{}'::jsonb,
       timeout_milliseconds := 60000
     ); $$
);

-- ============ Varias jaladeras ============
create or replace function privado.jaladera_valida(p_datos jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p_datos) = 'object' and not exists (
    select 1 from jsonb_each(case when jsonb_typeof(p_datos) = 'object' then p_datos else '{}'::jsonb end) e
    where e.key !~ '^[0-9]{2}$' or jsonb_typeof(e.value) <> 'array'
      or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(e.value) = 'array' then e.value else '[]'::jsonb end) x
                 where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^[0-9]{2}$')
  );
$$;

create table if not exists public.jaladera_listas (
  id         int generated always as identity primary key,
  nombre     text not null check (length(trim(nombre)) between 1 and 30),
  datos      jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.jaladera_listas enable row level security;
create policy "lectura publica jaladera_listas" on public.jaladera_listas for select to anon, authenticated using (true);

create or replace function public.guardar_jaladera_lista(p_pin text, p_id int, p_nombre text, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.jaladera_listas; e text := privado.revisar_pin(p_pin); n text := trim(coalesce(p_nombre, ''));
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  if p_datos is not null and not privado.jaladera_valida(p_datos) then
    return jsonb_build_object('error', 'La jaladera solo puede tener números del 00 al 99');
  end if;
  if (p_id is null or p_nombre is not null) and length(n) not between 1 and 30 then
    return jsonb_build_object('error', 'El nombre debe tener entre 1 y 30 letras');
  end if;
  if p_id is null then
    if (select count(*) from public.jaladera_listas) >= 12 then
      return jsonb_build_object('error', 'Ya hay 12 jaladeras; elimina una para agregar otra');
    end if;
    insert into public.jaladera_listas (nombre, datos) values (n, coalesce(p_datos, '{}'::jsonb)) returning * into r;
  else
    update public.jaladera_listas
      set nombre = case when p_nombre is null then nombre else n end, datos = coalesce(p_datos, datos), updated_at = now()
      where id = p_id returning * into r;
    if not found then return jsonb_build_object('error', 'Esa jaladera ya no existe'); end if;
  end if;
  return jsonb_build_object('ok', true, 'data', r.id);
end;
$$;

create or replace function public.guardar_jaladera_numero(p_pin text, p_id int, p_numero text, p_lista text[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := privado.revisar_pin(p_pin); d jsonb := jsonb_build_object(p_numero, to_jsonb(coalesce(p_lista, '{}'::text[])));
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  if not privado.jaladera_valida(d) then
    return jsonb_build_object('error', 'La jaladera solo puede tener números del 00 al 99');
  end if;
  update public.jaladera_listas set datos = datos || d, updated_at = now() where id = p_id;
  if not found then return jsonb_build_object('error', 'Esa jaladera ya no existe'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.borrar_jaladera_lista(p_pin text, p_id int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := privado.revisar_pin(p_pin);
begin
  if e is not null then return jsonb_build_object('error', e); end if;
  if (select count(*) from public.jaladera_listas) <= 1 then
    return jsonb_build_object('error', 'Tiene que quedar al menos una jaladera');
  end if;
  delete from public.jaladera_listas where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function privado.jaladera_valida(jsonb) from public, anon, authenticated;
revoke execute on function public.guardar_jaladera_lista(text, int, text, jsonb),
  public.guardar_jaladera_numero(text, int, text, text[]), public.borrar_jaladera_lista(text, int) from public;
grant execute on function public.guardar_jaladera_lista(text, int, text, jsonb),
  public.guardar_jaladera_numero(text, int, text, text[]), public.borrar_jaladera_lista(text, int) to anon, authenticated;

alter publication supabase_realtime add table public.jaladera_listas;

-- La jaladera de siempre pasa a ser la primera
insert into public.jaladera_listas (nombre, datos)
select 'Jaladera 1', coalesce(jsonb_object_agg(numero, to_jsonb(lista)), '{}'::jsonb) from public.jaladeras;
