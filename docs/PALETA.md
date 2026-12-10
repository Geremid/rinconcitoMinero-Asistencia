# Paleta de colores · El Rinconcito Minero

Paleta oficial entregada para la carta digital, los posts y esta app de asistencia.

| Color | HEX | Uso |
|---|---|---|
| Amarillo dorado | `#F6BD32` | Color protagonista. Fondos de promociones y destacados, como en el Instagram. |
| Naranja ají | `#D65A16` | Botones, llamadas a la acción y detalles que quieran resaltar. |
| Verde andino | `#347447` | Acentos secundarios, etiquetas y detalles inspirados en el paisaje del logo. |
| Azul profundo | `#203B86` | Títulos, navegación y texto sobre amarillo. Retoma el azul del emblema y del pañuelo de Topito. |

Para un post: **fondo amarillo, título azul y un detalle naranja**. El verde se reserva para etiquetas puntuales. Así la paleta conserva la calidez del Instagram y el plato sigue siendo el protagonista.

## Cómo se usa en la app

Las variables están al inicio de `app/globals.css`.

| Variable | Valor | Dónde |
|---|---|---|
| `--naranja` | `#D65A16` | Botón grande "Marcar llegada" (texto grande, contraste AA). |
| `--naranja-osc` | `#B84A10` | Botones normales y su estado al pasar el dedo. Es el mismo naranja ají un poco más oscuro, para que el texto blanco pequeño cumpla AA (5,2:1). |
| `--azul` | `#203B86` | Cabecera, títulos, enlaces y pestañas activas. |
| `--amarillo` | `#F6BD32` | Franja de la cabecera, detalles y nombre de Topito. |
| `--verde` | `#347447` | Estados correctos ("Llegada marcada", "Puntual"). |
| `--crema` | `#FBF7EC` | Fondo general, para que la pantalla no canse. |

## Mascota: Topito

| Archivo | Cuándo aparece |
|---|---|
| `public/topito-saludando.png` | Al abrir Mi jornada, antes de marcar. |
| `public/topito-presentando.png` | Cuando la llegada se registra bien. |
| `public/topito-pensativo.png` | Cuando la marca se rechaza o hay un aviso. |
| `public/topito-reposo.png` | Cuando ya marcó la llegada del día. |
