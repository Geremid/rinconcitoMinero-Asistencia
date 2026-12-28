/**
 * Créditos de tolerancia del reglamento (rigen desde enero de 2027).
 * Cada mes: 15 minutos y 3 tardanzas. Basta con agotar uno para perder toda la
 * tolerancia; desde ahí cada minuto de tardanza en exceso cuesta S/ 2.
 */
export const MINUTOS_TOLERANCIA = 15;
export const TARDANZAS_TOLERANCIA = 3;
export const MULTA_POR_MINUTO = 2;
/** Primer mes (YYYY-MM) en que se aplican los créditos. */
export const MES_INICIO = "2027-01";

export interface Creditos {
  mes: string; // YYYY-MM
  vigente: boolean; // false antes de MES_INICIO
  minutosUsados: number; // hasta 10 (dentro de la tolerancia)
  tardanzas: number; // total de llegadas tarde del mes
  perdidos: boolean;
  minutosMulta: number;
  multa: number; // soles
}

/** Calcula el mes a partir de los minutos de tardanza de cada llegada, en orden. */
export function calcularCreditos(mes: string, tardanzas: number[]): Creditos {
  let usados = 0;
  let cuenta = 0;
  let perdidos = false;
  let exceso = 0;
  for (const t of tardanzas) {
    if (!(t > 0)) continue;
    cuenta++;
    if (perdidos) {
      exceso += t;
      continue;
    }
    const total = usados + t;
    if (total > MINUTOS_TOLERANCIA) {
      exceso += total - MINUTOS_TOLERANCIA;
      usados = MINUTOS_TOLERANCIA;
      perdidos = true;
    } else {
      usados = total;
      if (usados >= MINUTOS_TOLERANCIA || cuenta >= TARDANZAS_TOLERANCIA) perdidos = true;
    }
  }
  return {
    mes,
    vigente: mes >= MES_INICIO,
    minutosUsados: usados,
    tardanzas: cuenta,
    perdidos,
    minutosMulta: exceso,
    multa: exceso * MULTA_POR_MINUTO,
  };
}
