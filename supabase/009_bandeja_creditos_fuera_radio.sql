-- Ejecutar una vez después de 008.
-- 1. Restablecer créditos: el admin reinicia los créditos del mes de un trabajador.
-- 2. Intentos fuera del radio: usuario, hora y distancia (sin coordenadas).
-- 3. Mensajes del admin para la bandeja de la campanita: a todos o a una persona.
begin;

-- 1. Desde este instante se vuelven a contar los créditos del mes.
alter table public.staff add column if not exists credits_reset_at timestamptz;

-- 2. Intentos rechazados por estar fuera del radio.
create table if not exists public.outside_attempts (
  id bigint generated always as identity primary key,
  staff_id uuid not null references public.staff,
  attempted_at timestamptz not null default now(),
  distance_m double precision not null check (distance_m >= 0)
);
create index if not exists outside_attempts_by_time on public.outside_attempts(attempted_at);

-- 3. Mensajes. staff_id nulo = para todos; con valor = solo para esa persona.
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null check (length(trim(body)) between 1 and 5000),
  staff_id uuid references public.staff,
  created_at timestamptz not null default now()
);
create index if not exists messages_by_time on public.messages(created_at desc);
create table if not exists public.message_reads (
  message_id bigint not null references public.messages on delete cascade,
  staff_id uuid not null references public.staff,
  read_at timestamptz not null default now(),
  primary key (message_id, staff_id)
);

do $$
declare tbl text;
begin
  foreach tbl in array array['outside_attempts','messages','message_reads'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on public.%I from public, anon, authenticated', tbl);
    execute format('grant select, insert, update, delete on public.%I to service_role', tbl);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;

commit;
