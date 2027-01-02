/** Mensajes de Topito para el pie de Mi jornada. Se muestra uno al azar cada vez que se abre la pantalla. */
export const MENSAJES_MOTIVACION = [
  "¡Casco puesto y a darle! Hoy sacamos oro en cada plato.",
  "Cada plato que sale de tu mano es una pepita de oro para el cliente.",
  "Hoy es un buen día para hacerlo excelente.",
  "Un buen equipo se nota en los detalles. Gracias por los tuyos.",
  "Tu sonrisa también es parte del servicio.",
  "Paso a paso, como en la mina: firme y sin apuro.",
  "Gracias por llegar con ganas. Se nota.",
  "La sazón criolla se hace con cariño; tu trabajo también.",
  "Lo que haces con cariño, el cliente lo siente.",
  "El mejor tesoro de esta casa es su gente. Ese eres tú.",
  "Un turno a la vez. Tú puedes.",
  "La calidad no es casualidad: es lo que tú haces cada día.",
  "Gracias por ser parte de la familia minera.",
  "El mejor ingrediente sigue siendo la actitud.",
  "Enciende tu linterna: hoy toca brillar en el servicio.",
  "Cada cliente feliz empieza con alguien como tú.",
  "En la mina y en la cocina, juntos se avanza más.",
  "Tu trabajo importa, aunque a veces nadie lo diga en voz alta.",
  "Hoy aprende algo nuevo; mañana enséñalo.",
  "La puntualidad también es una forma de respeto. ¡Bien hecho!",
  "Que hoy cada café salga caliente y cada sonrisa sincera.",
  "Los grandes sabores se hacen con paciencia.",
  "Tu energía contagia al equipo. Úsala bien.",
  "Cuando das lo mejor, todo el local lo nota.",
  "Un buen servicio se recuerda; un gran servicio se recomienda.",
  "Con el Huascarán de fondo, hoy apuntamos alto.",
  "Hoy hazlo con calma, con orden y con orgullo.",
  "Vagón a vagón se llena la mina; mesa a mesa se hace el día.",
  "Celebra lo pequeño: cada mesa atendida cuenta.",
  "Si el día se pone intenso, recuerda que no estás solo.",
  "Tu dedicación es el secreto mejor guardado de la casa.",
  "Lo hecho con amor siempre sabe mejor.",
  "Hoy es otra oportunidad para sorprender a alguien.",
  "Un equipo fuerte se construye con personas como tú.",
  "Quien trabaja con ganas siempre encuentra la veta.",
  "Gracias por cuidar cada detalle.",
  "Que tu trabajo hable por ti.",
  "Cocina limpia, mente clara, servicio de primera.",
  "Cada día eres un poco mejor que ayer.",
  "La excelencia es un hábito. Ya vas en camino.",
  "Huaraz tiene un sabor especial, y tú eres parte de él.",
  "Respeto, orden y sazón: la receta de El Rinconcito Minero.",
  "Tus manos hacen que la gente quiera volver.",
  "Con buena actitud, cualquier turno se hace más corto.",
  "No hay pedido imposible para un buen equipo.",
  "El cliente se va feliz cuando el equipo trabaja feliz.",
  "Hoy da un poquito más; el resultado se nota.",
  "Tu compromiso vale oro. Gracias por estar.",
  "Gracias por estar aquí hoy. Que sea un gran turno.",
  "Al terminar el día, siéntete orgulloso de lo que lograste.",
] as const;

/** Un mensaje al azar; si se pasa el actual, nunca lo repite. */
export function mensajeAlAzar(actual?: string | null): string {
  let m: string;
  do m = MENSAJES_MOTIVACION[Math.floor(Math.random() * MENSAJES_MOTIVACION.length)];
  while (m === actual && MENSAJES_MOTIVACION.length > 1);
  return m;
}

/** Veces que se puede tocar a Topito para que diga otro mensaje. */
export const TOQUES_TOPITO = 3;
