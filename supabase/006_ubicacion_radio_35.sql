-- Ejecutar una vez después de 005.
-- Nueva ubicación del local y radio de 35 m.
-- Fuente: pin de Google Maps enviado el 28/12/2026 (latitud -9.5280661, longitud -77.5278836),
-- a unos 25 m del punto anterior. Las marcas ya guardadas no se modifican.
-- Ojo: PostGIS recibe primero la LONGITUD y luego la LATITUD.
begin;

update public.venue
set center = extensions.st_setsrid(extensions.st_makepoint(-77.5278836, -9.5280661), 4326)::extensions.geography
where id = 1;

-- Las marcas nuevas deben estar a 35 m o menos. "not valid" respeta las marcas
-- antiguas, que se hicieron con el radio de 55 m.
alter table public.receipts drop constraint if exists receipts_distance_m_check;
alter table public.receipts add constraint receipts_distance_m_check check (distance_m between 0 and 35) not valid;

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

  select max(d.changed_at) into cambio from public.device_changes d
    where d.staff_id = p_actor and d.from_device is not null and d.changed_at > official - interval '1 hour';
  if cambio is not null then
    sospecha := true;
    motivo := 'Marcó ' || greatest(0, floor(extract(epoch from (official - cambio)) / 60))::int
      || ' min después de iniciar sesión en un dispositivo nuevo';
  end if;

  insert into public.periods(staff_id, entered_at) values (p_actor, official) returning id into new_period;
  insert into public.receipts(staff_id, request_id, period_id, kind, marked_at, distance_m, ip, device_id, user_agent, flagged, flag_reason)
    values (p_actor, p_request, new_period, 'in', official, meters, left(p_ip, 64), p_device, left(p_ua, 300), sospecha, motivo);
  return query select p_request, new_period, official, sospecha;
end $$;

revoke all on function public.mark_arrival(uuid, uuid, double precision, double precision, text, text, text) from public, anon, authenticated;
grant execute on function public.mark_arrival(uuid, uuid, double precision, double precision, text, text, text) to service_role;
commit;

select title, extensions.st_y(center::extensions.geometry) as latitud, extensions.st_x(center::extensions.geometry) as longitud
from public.venue where id = 1;
