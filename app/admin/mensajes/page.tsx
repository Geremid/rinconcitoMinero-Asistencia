"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ErrorApi } from "@/components/api";
import { fechaLima, horaLima } from "@/lib/domain/time";

interface Mensaje { id: number; titulo: string; cuerpo: string; enviado: string; para: string | null; leidoPor: number; total: number; lectores: string[] }
interface Trabajador { id: string; nombre: string }

/** "2/14": al tocarlo muestra una nube con los nombres de quienes lo leyeron. */
function Leido({ m }: { m: Mensaje }) {
  const [abierta, setAbierta] = useState<{ top: number; right: number } | null>(null);
  const caja = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!abierta) return;
    const cerrar = () => setAbierta(null);
    const fuera = (e: MouseEvent) => !caja.current?.contains(e.target as Node) && setAbierta(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAbierta(null);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", cerrar, true);
    return () => {
      window.removeEventListener("scroll", cerrar, true); document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", esc); };
  }, [abierta]);
  return (
    <span className="leido-nube" ref={caja}>
      <button type="button" className="leido-btn" aria-expanded={!!abierta} onClick={(e) => {
        if (abierta) return setAbierta(null);
        // La nube va "fija" para que la tabla no la recorte.
        const r = e.currentTarget.getBoundingClientRect();
        setAbierta({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) });
      }} title="Ver quién lo leyó">
        {m.leidoPor}/{m.total}
      </button>
      {abierta && (
        <span className="nube" role="dialog" aria-label="Quién lo leyó" style={{ top: abierta.top, right: abierta.right }}>
          <b>Lo leyeron</b>
          {m.lectores.length ? <ul>{m.lectores.map((n) => <li key={n}>{n}</li>)}</ul> : <span className="etiqueta">Nadie todavía.</span>}
        </span>
      )}
    </span>
  );
}

export default function Mensajes() {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [nuevo, setNuevo] = useState({ titulo: "", cuerpo: "", para: "todos" });
  const [aviso, setAviso] = useState<{ tipo: "ok" | "err"; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(() => {
    api<{ mensajes: Mensaje[]; trabajadores: Trabajador[] }>("/api/admin/mensajes")
      .then((r) => { setMensajes(r.mensajes); setTrabajadores(r.trabajadores); })
      .catch((e) => setAviso({ tipo: "err", texto: e.message }));
  }, []);
  useEffect(cargar, [cargar]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setAviso(null);
    try {
      const r = await api<{ celulares: number }>("/api/admin/mensajes", { method: "POST", json: nuevo });
      const a = nuevo.para === "todos" ? "todos los trabajadores" : trabajadores.find((t) => t.id === nuevo.para)?.nombre;
      const cel = r.celulares ? ` Llegó como aviso a ${r.celulares} celular${r.celulares === 1 ? "" : "es"}.` : "";
      setAviso({ tipo: "ok", texto: `Mensaje enviado a ${a}. Aparece en la campanita.${cel}` });
      setNuevo({ titulo: "", cuerpo: "", para: nuevo.para });
      cargar();
    } catch (err) {
      setAviso({ tipo: "err", texto: err instanceof ErrorApi ? err.message : "No pudimos conectar." });
    } finally {
      setEnviando(false);
    }
  }

  async function borrar(m: Mensaje) {
    if (!confirm(`¿Borrar el mensaje “${m.titulo}”? Desaparece de la campanita de los trabajadores.`)) return;
    try {
      await api(`/api/admin/mensajes?id=${m.id}`, { method: "DELETE" });
      cargar();
    } catch (err) {
      setAviso({ tipo: "err", texto: err instanceof ErrorApi ? err.message : "No pudimos conectar." });
    }
  }

  return (
    <div className="pila">
      <div className="titulo-pag"><h1>Mensajes</h1></div>
      <form className="tarjeta form" onSubmit={enviar}>
        <h2>Nuevo mensaje</h2>
        <label>
          Para
          <select value={nuevo.para} onChange={(e) => setNuevo({ ...nuevo, para: e.target.value })}>
            <option value="todos">Todos los trabajadores</option>
            {trabajadores.map((t) => <option key={t.id} value={t.id}>Solo {t.nombre}</option>)}
          </select>
        </label>
        <label>Título<input value={nuevo.titulo} onChange={(e) => setNuevo({ ...nuevo, titulo: e.target.value })} maxLength={120} required /></label>
        <label>Mensaje<textarea rows={5} value={nuevo.cuerpo} onChange={(e) => setNuevo({ ...nuevo, cuerpo: e.target.value })} maxLength={5000} required /></label>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          <span className="etiqueta">Los trabajadores no ven si un mensaje fue para todos o solo para ellos.</span>
          <button className="btn" disabled={enviando}>{enviando ? "Enviando…" : "Enviar"}</button>
        </div>
      </form>
      {aviso && <p className={`aviso ${aviso.tipo}`} role="status">{aviso.texto}</p>}
      <h2>Enviados</h2>
      <div className="tabla-wrap">
        <table>
          <thead><tr><th>Fecha</th><th>Para</th><th>Mensaje</th><th>Leído</th><th></th></tr></thead>
          <tbody>
            {mensajes.length === 0 && <tr><td colSpan={5} className="vacio">Aún no enviaste mensajes.</td></tr>}
            {mensajes.map((m) => (
              <tr key={m.id}>
                <td className="mono" style={{ whiteSpace: "nowrap" }}>{fechaLima(m.enviado)} {horaLima(m.enviado)}</td>
                <td>{m.para ? <span className="chip azul">{m.para}</span> : <span className="chip">Todos</span>}</td>
                <td><b>{m.titulo}</b><div className="etiqueta" style={{ whiteSpace: "pre-wrap" }}>{m.cuerpo.length > 160 ? `${m.cuerpo.slice(0, 160)}…` : m.cuerpo}</div></td>
                <td className="num"><Leido m={m} /></td>
                <td><button className="btn sec chico" onClick={() => borrar(m)}>Borrar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
