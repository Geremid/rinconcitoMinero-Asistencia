"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/components/api";
import { fechaClaveLima, fechaLima, horaLima, sumarDias } from "@/lib/domain/time";

interface Intento { id: number; trabajadorId: string; nombre: string; usuario: string; hora: string; distanciaM: number }

const metros = (m: number) => `${m.toLocaleString("es-PE", { maximumFractionDigits: 1 })} m`;

export default function FueraDelRadio() {
  const hoy = fechaClaveLima(new Date());
  const [f, setF] = useState({ desde: sumarDias(hoy, -6), hasta: hoy });
  const [aplicados, setAplicados] = useState(f);
  const [intentos, setIntentos] = useState<Intento[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    setError(null);
    api<{ intentos: Intento[] }>(`/api/admin/fuera-radio?desde=${aplicados.desde}&hasta=${aplicados.hasta}`)
      .then((r) => setIntentos(r.intentos))
      .catch((e) => setError(e.message));
  }, [aplicados]);
  useEffect(cargar, [cargar]);

  // Resumen por trabajador: cuántas veces lo intentó y a qué distancia.
  const resumen = useMemo(() => {
    const m = new Map<string, { nombre: string; usuario: string; veces: number; cerca: number; ultimo: string }>();
    for (const i of intentos ?? []) {
      const r = m.get(i.trabajadorId);
      if (r) { r.veces++; r.cerca = Math.min(r.cerca, i.distanciaM); }
      else m.set(i.trabajadorId, { nombre: i.nombre, usuario: i.usuario, veces: 1, cerca: i.distanciaM, ultimo: i.hora });
    }
    return [...m.values()].sort((a, b) => b.veces - a.veces);
  }, [intentos]);
  const veces = useMemo(() => {
    const c = new Map<string, number>();
    (intentos ?? []).forEach((i) => c.set(i.trabajadorId, (c.get(i.trabajadorId) ?? 0) + 1));
    return c;
  }, [intentos]);

  return (
    <div className="pila">
      <div className="titulo-pag"><h1>Fuera del radio</h1></div>
      <p className="etiqueta" style={{ marginTop: "-0.5rem" }}>Personas que intentaron marcar su llegada estando fuera del radio permitido. Solo lo ve la administración.</p>
      <form className="tarjeta form" onSubmit={(e) => { e.preventDefault(); setAplicados(f); }}>
        <div className="form-fila">
          <label>Desde<input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} required /></label>
          <label>Hasta<input type="date" value={f.hasta} min={f.desde} onChange={(e) => setF({ ...f, hasta: e.target.value })} required /></label>
          <button className="btn oscuro">Ver</button>
        </div>
      </form>
      {error && <p className="aviso err">{error}</p>}
      {intentos && (
        <>
          <h2>Por trabajador</h2>
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Trabajador</th><th>Intentos</th><th>Más cerca</th><th>Último intento</th></tr></thead>
              <tbody>
                {resumen.length === 0 && <tr><td colSpan={4} className="vacio">Nadie intentó marcar fuera del radio en estas fechas.</td></tr>}
                {resumen.map((r) => (
                  <tr key={r.usuario}>
                    <td>{r.nombre}</td>
                    <td>{r.veces > 1 ? <span className="chip tarde">{r.veces} veces</span> : <span className="chip">1 vez</span>}</td>
                    <td className="num">{metros(r.cerca)}</td>
                    <td className="mono">{fechaLima(r.ultimo)} {horaLima(r.ultimo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2>Todos los intentos</h2>
          <div className="tabla-wrap">
            <table>
              <thead><tr><th>Fecha</th><th>Hora</th><th>Trabajador</th><th>Distancia</th></tr></thead>
              <tbody>
                {intentos.length === 0 && <tr><td colSpan={4} className="vacio">Sin intentos.</td></tr>}
                {intentos.map((i) => (
                  <tr key={i.id}>
                    <td className="mono">{fechaLima(i.hora)}</td>
                    <td className="mono">{horaLima(i.hora)}</td>
                    <td>{i.nombre}{(veces.get(i.trabajadorId) ?? 0) > 1 && <span className="chip tarde" style={{ marginLeft: 6 }}>se repite</span>}</td>
                    <td className="num">{metros(i.distanciaM)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
