import type { Creditos } from "@/lib/domain/tolerancia";
import { MINUTOS_TOLERANCIA, MULTA_POR_MINUTO, TARDANZAS_TOLERANCIA } from "@/lib/domain/tolerancia";

const soles = (n: number) => `S/ ${n.toFixed(2)}`;

function tono(restante: number, total: number) {
  const f = restante / total;
  return f <= 0 ? "rojo" : f <= 0.4 ? "ambar" : "verde";
}

/** Barra de "batería": cuánto le queda del crédito. */
function Barra({ titulo, restante, total, unidad }: { titulo: string; restante: number; total: number; unidad: string }) {
  const t = tono(restante, total);
  return (
    <div className="cred-barra">
      <div className="cred-fila">
        <span>{titulo}</span>
        <b className={`cred-num ${t}`}>{restante} <small>de {total} {unidad}</small></b>
      </div>
      <div className="cred-pista" role="meter" aria-valuemin={0} aria-valuemax={total} aria-valuenow={restante} aria-label={titulo}>
        <div className={`cred-relleno ${t}`} style={{ width: `${(restante / total) * 100}%` }} />
      </div>
    </div>
  );
}

const NOMBRE_MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const nombreMes = (mes: string) => `${NOMBRE_MES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`;

export function TarjetaCreditos({ c, horaEntrada }: { c: Creditos; horaEntrada: string | null }) {
  const minRest = c.perdidos ? 0 : MINUTOS_TOLERANCIA - c.minutosUsados;
  const tarRest = c.perdidos ? 0 : Math.max(0, TARDANZAS_TOLERANCIA - c.tardanzas);
  return (
    <section className="tarjeta pila cred" style={{ gap: "0.85rem" }}>
      <div className="cred-fila">
        <h2 style={{ margin: 0 }}>Tolerancia de {nombreMes(c.mes)}</h2>
        {horaEntrada && <span className="chip azul">Entrada {horaEntrada}</span>}
      </div>
      {!c.vigente && <p className="aviso info" style={{ margin: 0 }}>Los créditos empiezan a contar el 1 de enero de 2027.</p>}
      {!horaEntrada && <p className="aviso warn" style={{ margin: 0 }}>Tu hora de entrada aún no está configurada. Consúltalo con la administración.</p>}
      <Barra titulo="Minutos de tolerancia" restante={minRest} total={MINUTOS_TOLERANCIA} unidad="min" />
      <Barra titulo="Tardanzas permitidas" restante={tarRest} total={TARDANZAS_TOLERANCIA} unidad="" />
      {c.perdidos ? (
        <div className="cred-multa">
          <div>
            <b>Tolerancia agotada este mes</b>
            <span>Cada minuto tarde se descuenta a {soles(MULTA_POR_MINUTO)}.</span>
          </div>
          <div className="cred-monto">
            <b>{soles(c.multa)}</b>
            <span>{c.minutosMulta} min en exceso</span>
          </div>
        </div>
      ) : (
        <p className="etiqueta" style={{ margin: 0 }}>Si se agota cualquiera de las dos barras, cada minuto tarde se descuenta a {soles(MULTA_POR_MINUTO)}. Se renuevan el 1 de cada mes.</p>
      )}
    </section>
  );
}
