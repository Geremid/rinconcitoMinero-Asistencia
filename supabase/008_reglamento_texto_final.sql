-- Ejecutar una vez después de 007.
-- Texto definitivo de la versión 1 (nadie había firmado aún, por eso no cambia la versión).
update public.regulations set body = $reg$
## 1. Objetivo
Este reglamento explica cómo se registra la asistencia en El Rinconcito Minero y cómo funciona la tolerancia por llegar tarde. Rige desde el 1 de enero de 2027.

## 2. Hora de entrada
- Cada trabajador tiene una hora de entrada asignada por la administración, según su turno.

## 3. Tardanza
Hay tardanza cuando la llegada se marca después de usar los créditos de tolerancia.

## 4. Créditos de tolerancia
Cada mes, cada trabajador cuenta con dos créditos de tolerancia:
- **15 minutos de tardanza acumulada.**
- **3 tardanzas en días diferentes.**
Pasados los minutos de la hora de llegada respectiva, se descuentan sus minutos o tardanzas de tolerancia. Por ejemplo, llegar 3 minutos tarde usa **3 minutos y 1 tardanza.**

## 5. Pérdida de los créditos
Basta con que se agote uno de los dos créditos para perder toda la tolerancia del mes:
- Al pasar de 15 minutos acumulados.
- Al llegar tarde por tercera vez en el mes.

## 6. Multa
Una vez perdida la tolerancia, cada minuto de tardanza adicional se descuenta a razón de S/ 2.00 por minuto.
- Ejemplo 1: llega 20 minutos tarde en un solo día. Usa los 15 minutos de tolerancia y los 5 minutos restantes se descuentan: S/ 10.00.
- Ejemplo 2: llega 4 minutos tarde un día, 3 minutos otro día y 2 minutos otro día (en total 9 min). Completa 3 tardanzas y pierde la tolerancia, aunque no haya llegado a los 15 min. Desde la siguiente tardanza, cada minuto se descuenta.

## 7. Renovación mensual
Los créditos se renuevan al cerrar cada mes. El primer día de cada mes todos empiezan otra vez con 15 minutos y 3 tardanzas.

## 8. Consulta
Cada trabajador puede ver en la app cuántos créditos le quedan y, si corresponde, los minutos y el monto acumulado de multa del mes.

## 9. Aceptación con DNI
Al escribir su número de DNI y marcar la casilla de aceptación, el trabajador declara que leyó y acepta este reglamento. Esta aceptación electrónica tiene el valor de su firma solo para fines internos del restaurante. No es una firma digital certificada por RENIEC. Se guarda la fecha, la hora y el dispositivo desde donde se aceptó.

## 10. Cambios
Si el reglamento cambia, todos deberán leerlo y aceptarlo de nuevo.
$reg$
where version = 1 and not exists (select 1 from public.regulation_signatures s where s.regulation_id = regulations.id);

select version, left(body, 60) as inicio, (select count(*) from public.regulation_signatures) as firmas from public.regulations;
