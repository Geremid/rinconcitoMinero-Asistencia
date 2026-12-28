-- Ejecutar una vez después de 006.
-- Hora de entrada por trabajador, tardanza en cada llegada y reglamento con aceptación por DNI.
begin;

-- Hora de entrada de cada trabajador. Al cambiarla rige desde la siguiente llegada,
-- porque cada llegada guarda la hora de entrada que tenía en ese momento.
alter table public.staff add column if not exists entry_time time;
alter table public.receipts add column if not exists expected_entry time;
alter table public.receipts add column if not exists late_minutes integer check (late_minutes >= 0);

-- Reglamento: cada versión nueva exige que todos vuelvan a firmar.
create table if not exists public.regulations (
  id bigint generated always as identity primary key,
  version integer not null unique check (version > 0),
  title text not null,
  body text not null,
  published_on date not null,   -- desde este día aparece el aviso (se puede omitir)
  blocks_from date not null,    -- desde este día no se puede marcar sin firmar
  deadline date not null,       -- último día para firmar
  check (blocks_from >= published_on and deadline >= blocks_from)
);
create table if not exists public.regulation_signatures (
  regulation_id bigint not null references public.regulations,
  staff_id uuid not null references public.staff,
  dni text not null check (dni ~ '^[0-9]{8}$'),
  signed_at timestamptz not null default now(),
  device_id text,
  user_agent text,
  ip text,
  primary key (regulation_id, staff_id)
);
do $$
declare tbl text;
begin
  foreach tbl in array array['regulations','regulation_signatures'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on public.%I from public, anon, authenticated', tbl);
    execute format('grant select, insert, update, delete on public.%I to service_role', tbl);
  end loop;
end $$;

-- Versión 1 (texto provisional; el definitivo irá en una versión nueva).
insert into public.regulations(version, title, body, published_on, blocks_from, deadline)
values (1, 'Reglamento de asistencia y tolerancia', $reg$
## 1. Objetivo
Este reglamento explica cómo se registra la asistencia en El Rinconcito Minero y cómo funciona la tolerancia por llegar tarde. Rige desde el 1 de enero de 2027.

## 2. Hora de entrada
- Cada trabajador tiene una hora de entrada asignada por la administración, según su turno.
- Si la hora de entrada cambia, la nueva hora rige desde la siguiente llegada.
- La llegada se marca en la app, dentro del local, una vez al día.

## 3. Tardanza
Hay tardanza cuando la llegada se marca después de la hora de entrada. Se cuentan los minutos completos de diferencia.

## 4. Créditos de tolerancia
Cada mes, cada trabajador cuenta con dos créditos de tolerancia:
- 10 minutos de tardanza acumulada.
- 2 tardanzas en días diferentes.
Cada tardanza descuenta sus minutos y una tardanza de los créditos. Por ejemplo, llegar 3 minutos tarde usa 3 minutos y 1 tardanza.

## 5. Pérdida de los créditos
Basta con que se agote uno de los dos créditos para perder toda la tolerancia del mes:
- Al pasar de 10 minutos acumulados.
- Al llegar tarde por segunda vez en el mes.

## 6. Multa
Una vez perdida la tolerancia, cada minuto de tardanza adicional se descuenta a razón de S/ 2.00 por minuto.
- Ejemplo 1: llega 13 minutos tarde en un solo día. Usa los 10 minutos de tolerancia y los 3 minutos restantes se descuentan: S/ 6.00.
- Ejemplo 2: llega 4 minutos tarde un día y 5 minutos otro día. Completa 2 tardanzas y pierde la tolerancia. Desde la siguiente tardanza, cada minuto se descuenta.

## 7. Renovación mensual
Los créditos se renuevan al cerrar cada mes. El primer día de cada mes todos empiezan otra vez con 10 minutos y 2 tardanzas.

## 8. Consulta
Cada trabajador puede ver en la app cuántos créditos le quedan y, si corresponde, los minutos y el monto acumulado de multa del mes.

## 9. Aceptación con DNI
Al escribir su número de DNI y marcar la casilla de aceptación, el trabajador declara que leyó y acepta este reglamento. Esta aceptación electrónica tiene el valor de su firma para fines internos del restaurante. No es una firma digital certificada por RENIEC. Se guarda la fecha, la hora y el dispositivo desde donde se aceptó. El DNI solo lo ve la administración.

## 10. Cambios
Si el reglamento cambia, todos deberán leerlo y aceptarlo de nuevo.
$reg$, date '2026-12-28', date '2026-12-30', date '2026-12-31')
on conflict (version) do nothing;

-- Marca la llegada del día. La hora, la distancia y la alerta las decide la base.
create or replace function public.mark_arrival(p_actor uuid, p_request uuid, p_lat double precision,
  p_lon double precision, p_ip text, p_device text, p_ua text)
returns table(request_id uuid, period_id uuid, marked_at timestamptz, flagged boolean)
language plpgsql set search_path = '' as $$
declare
  worker public.staff%rowtype;
  prior public.receipts%rowtype;
  origin public.venue.center%type;
  meters double precision;
  official timestamptz;
  new_period uuid;
  cambio timestamptz;
  sospecha boolean := false;
  motivo text;
  hoy date;
  reg_id bigint;
  bloquea date;
  esperado time;
  tarde integer;
begin
  select * into worker from public.staff where id = p_actor for update;
  if not found or not worker.active or worker.role <> 'employee' then raise exception 'FORBIDDEN'; end if;
  if p_request is null then raise exception 'INVALID_INPUT'; end if;
  -- Reintento con la misma clave: devuelve lo ya registrado.
  select r.* into prior from public.receipts r where r.staff_id = p_actor and r.request_id = p_request;
  if found then
    return query select prior.request_id, prior.period_id, prior.marked_at, prior.flagged;
    return;
  end if;
  if worker.active_device_id is not null and worker.active_device_id is distinct from p_device then
    raise exception 'OTHER_DEVICE';
  end if;
  if p_lat is null or p_lon is null or p_lat not between -90 and 90 or p_lon not between -180 and 180 then
    raise exception 'INVALID_INPUT';
  end if;
  select center into origin from public.venue where id = 1;
  if origin is null then raise exception 'VENUE_UNSET'; end if;
  meters := extensions.st_distance(origin, extensions.st_setsrid(extensions.st_makepoint(p_lon, p_lat), 4326)::extensions.geography);
  if meters > 35 then raise exception 'OUTSIDE_RADIUS' using detail = round(meters::numeric, 2)::text; end if;

  official := clock_timestamp();
  -- Las cuentas de prueba pueden marcar varias veces al día (para medir el radio).
  if not worker.is_test and exists (select 1 from public.periods p where p.staff_id = p_actor
      and (p.entered_at at time zone 'America/Lima')::date = (official at time zone 'America/Lima')::date) then
    raise exception 'ALREADY_IN';
  end if;

  -- Desde la fecha de bloqueo, no se marca sin haber firmado el reglamento vigente.
  hoy := (official at time zone 'America/Lima')::date;
  select g.id, g.blocks_from into reg_id, bloquea from public.regulations g
    where g.published_on <= hoy order by g.version desc limit 1;
  if reg_id is not null and not worker.is_test and hoy >= bloquea
     and not exists (select 1 from public.regulation_signatures f where f.regulation_id = reg_id and f.staff_id = p_actor) then
    raise exception 'REGLAMENTO_PENDIENTE';
  end if;

  -- Tardanza: minutos completos después de la hora de entrada vigente al marcar.
  esperado := worker.entry_time;
  if esperado is not null then
    tarde := greatest(0, floor(extract(epoch from ((official at time zone 'America/Lima') - (hoy + esperado))) / 60))::int;
  end if;

  select max(d.changed_at) into cambio from public.device_changes d
    where d.staff_id = p_actor and d.from_device is not null and d.changed_at > official - interval '1 hour';
  if cambio is not null then
    sospecha := true;
    motivo := 'Marcó ' || greatest(0, floor(extract(epoch from (official - cambio)) / 60))::int
      || ' min después de iniciar sesión en un dispositivo nuevo';
  end if;

  insert into public.periods(staff_id, entered_at) values (p_actor, official) returning id into new_period;
  insert into public.receipts(staff_id, request_id, period_id, kind, marked_at, distance_m, ip, device_id, user_agent, flagged, flag_reason, expected_entry, late_minutes)
    values (p_actor, p_request, new_period, 'in', official, meters, left(p_ip, 64), p_device, left(p_ua, 300), sospecha, motivo, esperado, tarde);
  return query select p_request, new_period, official, sospecha;
end $$;

revoke all on function public.mark_arrival(uuid, uuid, double precision, double precision, text, text, text) from public, anon, authenticated;
grant execute on function public.mark_arrival(uuid, uuid, double precision, double precision, text, text, text) to service_role;
commit;

select version, title, published_on, blocks_from, deadline from public.regulations;
