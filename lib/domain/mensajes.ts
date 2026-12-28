/** Mensajes de la interfaz (español peruano). Compartidos entre cliente y servidor. */
import { horaLima } from "./time";

/** Radio permitido en metros. El que decide es la base (supabase/006); este valor es solo para los textos. */
export const RADIO_M = 35;

export const MSG = {
  marcaOk: (iso: string) => `Llegada registrada a las ${horaLima(iso)}`,
  marcaPruebaOk: (iso: string, m: number) =>
    `Prueba aceptada a las ${horaLima(iso)}: estás a ${(Math.round(m * 10) / 10).toLocaleString("es-PE")} m del local (dentro de los ${RADIO_M} m)`,
  fueraRadio: (m: number) =>
    `Estás a ${(Math.round(m * 10) / 10).toLocaleString("es-PE")} m del local. El límite es ${RADIO_M} m. Acércate y vuelve a intentar`,
  sinUbicacion: "No pudimos obtener tu ubicación. Activa el permiso e inténtalo otra vez",
  verificando: "Estamos verificando si tu marca se registró",
  noConfirmada: "No pudimos confirmar tu marca. Revisa tu conexión y vuelve a intentar.",
  localSinConfigurar: "El local aún no tiene ubicación configurada. Avisa al administrador. No se registró la marca.",
  yaDentro: "Ya registraste tu llegada hoy.",
  otroDispositivo: "Tu cuenta se abrió en otro dispositivo. Ingresa otra vez.",
  sesionVencida: "Tu sesión venció. Ingresa otra vez.",
  demasiados: "Demasiados intentos. Espera un momento y vuelve a intentar.",
  accesoInvalido: "Usuario o contraseña incorrectos.",
} as const;
