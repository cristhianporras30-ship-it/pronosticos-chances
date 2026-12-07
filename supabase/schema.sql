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

create or replace function privado.exigir_pin(p_pin text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.ajustes where id = 1 and pin_hash is not null) then
    raise exception 'SIN_PIN: Primero configura el PIN del grupo';
  end if;
  if not privado.pin_ok(p_pin) then
    perform pg_sleep(0.6);  -- frena intentos por fuerza bruta
    raise exception 'PIN_INCORRECTO: PIN incorrecto';
  end if;
end;
$$;

-- ---------- API pública (RPC) ----------
create or replace function public.tiene_pin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ajustes where id = 1 and pin_hash is not null);
$$;

create or replace function public.verificar_pin(p_pin text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if privado.pin_ok(p_pin) then return true; end if;
  perform pg_sleep(0.6);
  return false;
end;
$$;

create or replace function public.establecer_pin(p_actual text, p_nuevo text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_nuevo is null or length(p_nuevo) < 4 or length(p_nuevo) > 64 then
    raise exception 'PIN_INVALIDO: El PIN debe tener entre 4 y 64 caracteres';
  end if;
  if exists (select 1 from public.ajustes where id = 1 and pin_hash is not null) then
    perform privado.exigir_pin(p_actual);
  end if;
  insert into public.ajustes (id, pin_hash)
  values (1, extensions.crypt(p_nuevo, extensions.gen_salt('bf')))
  on conflict (id) do update set pin_hash = excluded.pin_hash;
end;
$$;

create or replace function public.guardar_resultado(
  p_pin text, p_sorteo_id uuid, p_fecha date, p_numero text, p_autor text default null)
returns public.resultados language plpgsql security definer set search_path = '' as $$
declare r public.resultados;
begin
  perform privado.exigir_pin(p_pin);
  insert into public.resultados (sorteo_id, fecha, numero, autor)
  values (p_sorteo_id, p_fecha, p_numero, nullif(left(trim(coalesce(p_autor, '')), 40), ''))
  on conflict (sorteo_id, fecha) do update
    set numero = excluded.numero, autor = excluded.autor, created_at = now()
  returning * into r;
  return r;
end;
$$;

create or replace function public.borrar_resultado(p_pin text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_pin(p_pin);
  delete from public.resultados where id = p_id;
end;
$$;

create or replace function public.guardar_sorteo(
  p_pin text, p_id uuid, p_nombre text, p_pais text, p_hora time, p_color text, p_activo boolean)
returns public.sorteos language plpgsql security definer set search_path = '' as $$
declare s public.sorteos;
begin
  perform privado.exigir_pin(p_pin);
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
  return s;
end;
$$;

create or replace function public.borrar_sorteo(p_pin text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_pin(p_pin);
  delete from public.sorteos where id = p_id;
end;
$$;

-- p_datos: {"00": ["12","34",...], "01": [...], ...}  → reemplaza toda la tabla
create or replace function public.importar_jaladeras(p_pin text, p_datos jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform privado.exigir_pin(p_pin);
  delete from public.jaladeras where numero is not null;
  insert into public.jaladeras (numero, lista)
  select key, array(select jsonb_array_elements_text(value))
  from jsonb_each(p_datos)
  where key ~ '^[0-9]{2}$';
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.guardar_jaladera(p_pin text, p_numero text, p_lista text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_pin(p_pin);
  insert into public.jaladeras (numero, lista, updated_at)
  values (p_numero, coalesce(p_lista, '{}'), now())
  on conflict (numero) do update set lista = excluded.lista, updated_at = now();
end;
$$;

revoke execute on all functions in schema privado from public, anon, authenticated;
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

-- Programación: cada 10 min de 11:00 a 22:59 hora CR/NI (UTC-6) = 17:00–04:59 UTC
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.schedule(
  'sync-resultados',
  '*/10 17-23,0-4 * * *',
  $$ select net.http_post(
       url := 'https://<PROYECTO>.supabase.co/functions/v1/sync-resultados',
       headers := '{"Content-Type":"application/json","apikey":"<PUBLISHABLE_KEY>"}'::jsonb,
       body := '{}'::jsonb,
       timeout_milliseconds := 60000
     ); $$
);
select cron.schedule('limpiar-cron-historial', '15 10 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '7 days'; $$);
