-- Ejecutar una vez después de 010.
-- Celulares que aceptaron recibir avisos en la barra de notificaciones.
begin;
create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://'),
  staff_id uuid not null references public.staff on delete cascade,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index if not exists push_subscriptions_by_staff on public.push_subscriptions(staff_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;
commit;
