-- Ubicación del restaurante (centro del radio de 55 m).
-- Fuente: pin de Google Maps de EL RINCONCITO MINERO, Jr. Julián de Morales 757, Huaraz.
-- Latitud -9.528162, longitud -77.5276768.
-- Ojo: PostGIS recibe primero la LONGITUD y luego la LATITUD.
update public.venue
set center = extensions.st_setsrid(extensions.st_makepoint(-77.5276768, -9.528162), 4326)::extensions.geography
where id = 1;

select title, extensions.st_y(center::extensions.geometry) as latitud, extensions.st_x(center::extensions.geometry) as longitud
from public.venue where id = 1;
