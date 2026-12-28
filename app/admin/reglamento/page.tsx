"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { nombreMes } from "@/components/Creditos";
import { claveADisplay, fechaHoraLima } from "@/lib/domain/time";
import { MINUTOS_TOLERANCIA, TARDANZAS_TOLERANCIA, type Creditos } from "@/lib/domain/tolerancia";

interface Fila {
  id: string;
  nombre: string;
  usuario: string;
  horaEntrada: string | null;
  firma: { dni: string; fecha: string; dispositivo: string } | null;
  creditos: Creditos;
}
interface Datos {
  mes: string;
  reglamento: { id: number; version: number; titulo: string; fechaLimite: string; bloqueaDesde: string } | null;
  filas: Fila[];
}

const mesHoy = () => new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 7);

function Mini({ resta, total }: { resta: number; total: number }) {
  const f = resta / total;
  const color = f <= 0 ? "var(--naranja)" : f <= 0.4 ? "var(--amarillo)" : "var(--verde)";
  return (
    <span className="mono" style={{ whiteSpace: "nowrap" }}>
      <span className="mini-barra"><i style={{ width: `${f * 100}%`, background: color }} /></span>
      {resta}/{total}
    </span>
  );
}

export default function AdminReglamento() {
  const [pestana, setPestana] = useState<"firmas" | "tolerancia">("firmas");
  const [mes, setMes] = useState(mesHoy());
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    api<Datos>(`/api/admin/reglamento?mes=${mes}`).then(setDatos).catch((e) => setError(e.message));
  }, [mes]);

  const filas = datos?.filas ?? [];
  const firmados = filas.filter((f) => f.firma).length;
  const conMulta = filas.filter((f) => f.creditos.multa > 0);
  const totalMulta = conMulta.reduce((a, f) => a + f.creditos.multa, 0);

  return (
    <div className="pila">
      <div className="titulo-pag">
        <h1>Reglamento</h1>
        <div className="pestanas">
          <button className={`btn sec chico ${pestana === "firmas" ? "activa" : ""}`} onClick={() => setPestana("firmas")}>Firmas</button>
          <button className={`btn sec chico ${pestana === "tolerancia" ? "activa" : ""}`} onClick={() => setPestana("tolerancia")}>Tolerancia y multas</button>
        </div>
      </div>
      {error && <p className="aviso err">{error}</p>}

      {pestana === "firmas" && (
        <>
          {datos?.reglamento ? (
            <div className="rejilla">
              <div className="kpi acento"><span>Firmaron</span><b>{firmados} / {filas.length}</b></div>
              <div className="kpi"><span>Pendientes</span><b>{filas.length - firmados}</b></div>
              <div className="kpi"><span>Bloqueo de marcas desde</span><b style={{ fontSize: "1.2rem" }}>{claveADisplay(datos.reglamento.bloqueaDesde)}</b></div>
              <div className="kpi"><span>Fecha límite</span><b style={{ fontSize: "1.2rem" }}>{claveADisplay(datos.reglamento.fechaLimite)}</b></div>
            </div>
          ) : datos && <p className="aviso info">Todavía no hay un reglamento publicado.</p>}
          {datos?.reglamento && <p className="etiqueta" style={{ margin: 0 }}>{datos.reglamento.titulo} · versión {datos.reglamento.version}. El DNI solo lo ve la administración.</p>}
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Trabajador</th><th>Estado</th><th>DNI</th><th>Firmado el</th><th>Dispositivo</th></tr></thead>
              <tbody>
                {!datos && <tr><td colSpan={5} className="vacio">Cargando…</td></tr>}
                {[...filas].sort((a, b) => Number(!!a.firma) - Number(!!b.firma)).map((f) => (
                  <tr key={f.id}>
                    <td>{f.nombre} <span className="etiqueta mono">{f.usuario}</span></td>
                    <td>{f.firma ? <span className="chip puntual">Firmado</span> : <span className="chip pend">Pendiente</span>}</td>
                    <td className="mono">{f.firma?.dni ?? "—"}</td>
                    <td className="mono">{f.firma ? fechaHoraLima(f.firma.fecha) : "—"}</td>
                    <td>{f.firma?.dispositivo ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {pestana === "tolerancia" && (
        <>
          <div className="form-fila" style={{ maxWidth: 420 }}>
            <label>Mes<input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} /></label>
          </div>
          {datos && datos.mes < "2027-01" && <p className="aviso info" style={{ margin: 0 }}>Los créditos de tolerancia se aplican desde enero de 2027. Este mes se muestra solo como referencia.</p>}
          <div className="rejilla">
            <div className="kpi acento"><span>Multas de {nombreMes(mes)}</span><b>S/ {totalMulta.toFixed(2)}</b></div>
            <div className="kpi"><span>Con tolerancia agotada</span><b>{filas.filter((f) => f.creditos.perdidos).length}</b></div>
            <div className="kpi"><span>Sin hora de entrada</span><b>{filas.filter((f) => !f.horaEntrada).length}</b></div>
          </div>
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Trabajador</th><th>Entrada</th><th>Minutos</th><th>Tardanzas</th><th>Estado</th><th className="num">Min. multa</th><th className="num">Multa</th></tr></thead>
              <tbody>
                {!datos && <tr><td colSpan={7} className="vacio">Cargando…</td></tr>}
                {filas.map((f) => {
                  const c = f.creditos;
                  return (
                    <tr key={f.id}>
                      <td>{f.nombre}</td>
                      <td className="mono">{f.horaEntrada ?? <span className="chip pend">Sin hora</span>}</td>
                      <td><Mini resta={c.perdidos ? 0 : MINUTOS_TOLERANCIA - c.minutosUsados} total={MINUTOS_TOLERANCIA} /></td>
                      <td><Mini resta={c.perdidos ? 0 : Math.max(0, TARDANZAS_TOLERANCIA - c.tardanzas)} total={TARDANZAS_TOLERANCIA} /></td>
                      <td>{c.perdidos ? <span className="chip tarde">Agotada</span> : <span className="chip puntual">Con tolerancia</span>}</td>
                      <td className="num">{c.minutosMulta}</td>
                      <td className="num"><b>S/ {c.multa.toFixed(2)}</b></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="etiqueta" style={{ margin: 0 }}>La hora de entrada se cambia en Personal y rige desde la siguiente llegada.</p>
        </>
      )}
    </div>
  );
}
