-- Ejecutar una vez después de 011.
-- La administración registra la llegada de un trabajador que olvidó marcar
-- (verificada con las cámaras). Cuenta igual que una marca: tardanza y créditos.
begin;

create or replace function public.admin_mark_arrival(p_staff uuid, p_at timestamptz)
returns table(marked_at timestamptz, late_minutes integer)
language plpgsql set search_path = '' as $$
declare
  worker public.staff%rowtype;
  dia date;
  esperado time;
  tarde integer;
  nuevo uuid;
begin
  select * into worker from public.staff where id = p_staff for update;
  if not found or worker.role <> 'employee' then raise exception 'NOT_FOUND'; end if;
  if p_at is null or p_at > clock_timestamp() then raise exception 'INVALID_INPUT'; end if;
  dia := (p_at at time zone 'America/Lima')::date;
  if exists (select 1 from public.periods p where p.staff_id = p_staff
      and (p.entered_at at time zone 'America/Lima')::date = dia) then
    raise exception 'ALREADY_IN';
  end if;
  esperado := worker.entry_time;
  if esperado is not null then
    tarde := greatest(0, floor(extract(epoch from ((p_at at time zone 'America/Lima') - (dia + esperado))) / 60))::int;
  end if;
  insert into public.periods(staff_id, entered_at) values (p_staff, p_at) returning id into nuevo;
  insert into public.receipts(staff_id, request_id, period_id, kind, marked_at, distance_m, user_agent, flagged, flag_reason, expected_entry, late_minutes)
    values (p_staff, gen_random_uuid(), nuevo, 'in', p_at, 0, 'Administración', false, 'Registrada por la administración', esperado, tarde);
  return query select p_at, tarde;
end $$;
revoke all on function public.admin_mark_arrival(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_mark_arrival(uuid, timestamptz) to service_role;

commit;
