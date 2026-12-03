-- ============================================================================
-- EXÁMENES PERÚ · Esquema PostgreSQL endurecido para Supabase (Postgres 17)
-- Incluye RLS optimizado con (select auth.uid()) y trigger en esquema private.
-- ============================================================================

-- 1. PERFILES DE POSTULANTES
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    email text unique not null,
    nombre text not null default '',
    apellido text not null default '',
    edad integer check (edad is null or (edad >= 12 and edad <= 90)),
    telefono text default '',
    carrera_interes text default '',
    departamento text default '',
    proveedor text default 'email',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 2. UNIVERSIDADES DE INTERÉS (FAVORITAS)
create table if not exists public.universidades_favoritas (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users(id) on delete cascade,
    universidad_id text not null,
    nota text default '',
    created_at timestamptz not null default now(),
    unique (user_id, universidad_id)
);

-- 3. HISTORIAL DE SIMULACROS RENDIDOS
create table if not exists public.simulacro_intentos (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users(id) on delete cascade,
    simulacro_slug text not null,
    titulo text not null,
    ruta text not null,
    aciertos integer not null check (aciertos >= 0),
    total integer not null check (total > 0),
    sin_responder integer not null default 0,
    porcentaje integer not null check (porcentaje >= 0 and porcentaje <= 100),
    desglose jsonb not null default '[]'::jsonb,
    created_at timestamptz not null default now()
);

-- 4. RECORDATORIOS DE EXÁMENES, PAGOS E INSCRIPCIONES
create table if not exists public.recordatorios (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users(id) on delete cascade,
    titulo text not null,
    universidad_id text default '',
    fecha_objetivo date not null,
    dias_antes integer not null default 3 check (dias_antes >= 0 and dias_antes <= 60),
    tipo text not null default 'examen',
    completado boolean not null default false,
    created_at timestamptz not null default now()
);

-- Índices compuestos para consultas por usuario
create index if not exists idx_intentos_user_date on public.simulacro_intentos(user_id, created_at desc);
create index if not exists idx_recordatorios_user_fecha on public.recordatorios(user_id, fecha_objetivo asc);

-- ============================================================================
-- PRIVILEGIOS MÍNIMOS Y ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.universidades_favoritas enable row level security;
alter table public.simulacro_intentos enable row level security;
alter table public.recordatorios enable row level security;

revoke all on public.profiles, public.universidades_favoritas, public.simulacro_intentos, public.recordatorios from anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.universidades_favoritas, public.simulacro_intentos, public.recordatorios to authenticated;
grant usage, select on all sequences in schema public to authenticated;

drop policy if exists "Ver propio perfil" on public.profiles;
create policy "Ver propio perfil" on public.profiles
    for select
    to authenticated
    using ((select auth.uid()) = id);

drop policy if exists "Insertar propio perfil" on public.profiles;
create policy "Insertar propio perfil" on public.profiles
    for insert
    to authenticated
    with check ((select auth.uid()) = id);

drop policy if exists "Actualizar propio perfil" on public.profiles;
create policy "Actualizar propio perfil" on public.profiles
    for update
    to authenticated
    using ((select auth.uid()) = id)
    with check ((select auth.uid()) = id);

drop policy if exists "Gestionar propias favoritas" on public.universidades_favoritas;
create policy "Gestionar propias favoritas" on public.universidades_favoritas
    for all
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

drop policy if exists "Gestionar propios intentos" on public.simulacro_intentos;
create policy "Gestionar propios intentos" on public.simulacro_intentos
    for all
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

drop policy if exists "Gestionar propios recordatorios" on public.recordatorios;
create policy "Gestionar propios recordatorios" on public.recordatorios
    for all
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

-- ============================================================================
-- TRIGGER AUTOMÁTICO EN ESQUEMA PRIVADO (NO EXPUESTO VIA RPC)
-- ============================================================================
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
    full_name text := coalesce(meta->>'full_name', meta->>'name', '');
    v_nombre text := coalesce(nullif(meta->>'nombre', ''), split_part(full_name, ' ', 1), '');
    v_apellido text := coalesce(
        nullif(meta->>'apellido', ''),
        case when position(' ' in full_name) > 0 then trim(substring(full_name from position(' ' in full_name) + 1)) else '' end
    );
    v_edad integer := null;
begin
    if (meta->>'edad') ~ '^[0-9]+$' then
        v_edad := (meta->>'edad')::integer;
    end if;

    insert into public.profiles (id, email, nombre, apellido, edad, telefono, carrera_interes, proveedor)
    values (
        new.id,
        coalesce(new.email, ''),
        v_nombre,
        v_apellido,
        v_edad,
        coalesce(meta->>'telefono', ''),
        coalesce(meta->>'carrera_interes', ''),
        coalesce(new.raw_app_meta_data->>'provider', 'email')
    )
    on conflict (id) do update set
        email = excluded.email,
        updated_at = now();

    return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute procedure private.handle_new_user();
