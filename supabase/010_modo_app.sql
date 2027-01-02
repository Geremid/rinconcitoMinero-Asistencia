-- Ejecutar una vez después de 009.
-- Cómo abre cada persona la plataforma: como app instalada o por enlace del navegador.
begin;
alter table public.staff add column if not exists app_mode text check (app_mode in ('app', 'enlace'));
alter table public.staff add column if not exists app_seen_at timestamptz;
-- Última vez que la abrió instalada como app (se conserva aunque luego use el enlace).
alter table public.staff add column if not exists app_installed_at timestamptz;
commit;
