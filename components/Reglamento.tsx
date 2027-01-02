"use client";
import { useEffect, useRef, useState } from "react";
import { api, ErrorApi } from "@/components/api";
import { claveADisplay } from "@/lib/domain/time";

export interface ResumenReglamento {
  id: number;
  version: number;
  titulo: string;
  fase: "suave" | "urgente";
  fechaLimite: string;
  diasRestantes: number;
  firmado: boolean;
  bloqueaMarca: boolean;
}
interface Texto { id: number; titulo: string; cuerpo: string }

/** **texto** en negrita. */
function Linea({ t }: { t: string }) {
  return <>{t.split(/(\*\*[^*]+\*\*)/).map((p, i) => (p.startsWith("**") && p.endsWith("**") ? <b key={i}>{p.slice(2, -2)}</b> : p))}</>;
}

/** Convierte el texto simple del reglamento (## títulos, - viñetas) en bloques. */
function Cuerpo({ texto }: { texto: string }) {
  const bloques: React.ReactNode[] = [];
  let lista: string[] = [];
  const cerrar = () => {
    if (lista.length) bloques.push(<ul key={bloques.length}>{lista.map((l, i) => <li key={i}><Linea t={l} /></li>)}</ul>);
    lista = [];
  };
  for (const linea of texto.split("\n").map((l) => l.trim())) {
    if (!linea) { cerrar(); continue; }
    if (linea.startsWith("- ")) { lista.push(linea.slice(2)); continue; }
    cerrar();
    if (linea.startsWith("## ")) bloques.push(<h3 key={bloques.length}>{linea.slice(3)}</h3>);
    else bloques.push(<p key={bloques.length}><Linea t={linea} /></p>);
  }
  cerrar();
  return <>{bloques}</>;
}

export function textoPlazo(r: ResumenReglamento): string {
  if (r.diasRestantes < 0) return `El plazo venció el ${claveADisplay(r.fechaLimite)}`;
  if (r.diasRestantes === 0) return "Hoy es el último día para firmar";
  if (r.diasRestantes === 1) return "Queda 1 día para firmar";
  return `Quedan ${r.diasRestantes} días · hasta el ${claveADisplay(r.fechaLimite)}`;
}

type Paso = "aviso" | "leer" | "firmar" | "listo";

export function VentanaReglamento({ r, onCerrar, onFirmado, empezarLeyendo = false }: {
  r: ResumenReglamento;
  onCerrar: () => void;
  onFirmado: () => void;
  empezarLeyendo?: boolean;
}) {
  const [paso, setPaso] = useState<Paso>(empezarLeyendo || r.firmado ? "leer" : "aviso");
  const [texto, setTexto] = useState<Texto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [alFinal, setAlFinal] = useState(false);
  const [dni, setDni] = useState("");
  const [acepto, setAcepto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const urgente = r.fase === "urgente";

  useEffect(() => {
    if (paso !== "leer" || texto) return;
    api<Texto>("/api/reglamento").then(setTexto).catch(() => setError("No pudimos abrir el reglamento. Revisa tu conexión."));
  }, [paso, texto]);

  // Si el texto entra completo sin desplazar, ya se considera leído.
  useEffect(() => {
    const el = caja.current;
    if (el && texto && el.scrollHeight <= el.clientHeight + 4) setAlFinal(true);
  }, [texto]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && paso !== "listo" && onCerrar();
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [onCerrar, paso]);

  async function firmar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await api("/api/reglamento", { method: "POST", json: { id: r.id, dni, acepto: true } });
      setPaso("listo");
      onFirmado();
    } catch (err) {
      setError(err instanceof ErrorApi ? err.message : "No pudimos conectar. Intenta otra vez.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="regl-fondo" role="presentation" onClick={(e) => e.target === e.currentTarget && paso !== "listo" && onCerrar()}>
      <div className={`regl-ventana ${urgente ? "urgente" : ""}`} role="dialog" aria-modal="true" aria-labelledby="regl-titulo">
        {paso === "aviso" && (
          <div className="pila" style={{ gap: "0.8rem" }}>
            <span className={`regl-plazo ${urgente ? "urgente" : ""}`}>{urgente ? "⚠ Urgente · " : ""}{textoPlazo(r)}</span>
            <h2 id="regl-titulo">{r.titulo}</h2>
            <p style={{ margin: 0 }}>
              La administración publicó el reglamento de asistencia. Léelo y fírmalo con tu DNI.
              {urgente ? " Hasta que lo firmes no podrás marcar tu llegada." : " Desde el 30 de diciembre no podrás marcar sin firmarlo."}
            </p>
            <button className="btn regl-principal" onClick={() => setPaso("leer")}>Leer y firmar</button>
            <button className="btn sec" onClick={onCerrar}>Ahora no</button>
          </div>
        )}

        {paso === "leer" && (
          <div className="regl-lector">
            <div className="regl-cab">
              <h2 id="regl-titulo">{texto?.titulo ?? r.titulo}</h2>
              <button className="regl-x" onClick={onCerrar} aria-label="Cerrar">×</button>
            </div>
            <div className="regl-doc" ref={caja} onScroll={(e) => {
              const el = e.currentTarget;
              if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) setAlFinal(true);
            }}>
              {error ? <p className="aviso err">{error}</p> : texto ? <Cuerpo texto={texto.cuerpo} /> : <p className="etiqueta">Abriendo el reglamento…</p>}
            </div>
            <div className="regl-pie">
              {r.firmado ? (
                <>
                  <span className="chip puntual" style={{ justifySelf: "center" }}>✓ Ya firmaste este reglamento</span>
                  <button className="btn sec" onClick={onCerrar}>Cerrar</button>
                </>
              ) : (
                <>
                  {!alFinal && texto && <span className="etiqueta">Baja hasta el final para continuar ↓</span>}
                  <button className="btn regl-principal" disabled={!alFinal} onClick={() => setPaso("firmar")}>Ya lo leí · firmar</button>
                </>
              )}
            </div>
          </div>
        )}

        {paso === "firmar" && (
          <form className="pila" style={{ gap: "0.8rem" }} onSubmit={firmar}>
            <h2 id="regl-titulo">Firma del reglamento</h2>
            <label>
              Tu número de DNI
              <input inputMode="numeric" autoComplete="off" maxLength={8} pattern="\d{8}" placeholder="8 dígitos" value={dni}
                onChange={(e) => setDni(e.target.value.replace(/\D/g, "").slice(0, 8))} required autoFocus />
            </label>
            <label className="regl-check">
              <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} />
              <span>Leí y acepto el {r.titulo.toLowerCase()} (versión {r.version}). Mi DNI vale como mi firma de aceptación.</span>
            </label>
            {error && <p className="aviso err" role="alert">{error}</p>}
            <button className="btn regl-principal" disabled={enviando || dni.length !== 8 || !acepto}>{enviando ? "Firmando…" : "Firmar"}</button>
            <button type="button" className="btn sec" onClick={() => setPaso("leer")}>Volver a leer</button>
          </form>
        )}

        {paso === "listo" && (
          <div className="pila" style={{ gap: "0.8rem", textAlign: "center" }}>
            <div className="regl-ok" aria-hidden>✓</div>
            <h2 id="regl-titulo">¡Reglamento firmado!</h2>
            <p style={{ margin: 0 }}>Gracias. Tu firma quedó registrada con la fecha y la hora de hoy.</p>
            <button className="btn regl-principal" onClick={onCerrar}>Continuar</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Campanita fija: el punto late y la campana se mueve mientras haya algo nuevo o por firmar. */
export function Campana({ pendiente, urgente, onClick }: { pendiente: boolean; urgente: boolean; onClick: () => void }) {
  return (
    <button className={`campana ${pendiente ? "pend" : ""} ${urgente ? "urgente" : ""}`} onClick={onClick}
      aria-label={pendiente ? "Notificaciones: tienes algo nuevo" : "Notificaciones"}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
        <path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-1.7 1.7A1 1 0 0 0 4 19.4h16a1 1 0 0 0 .7-1.7Z" />
      </svg>
      {pendiente && <span className="campana-punto" />}
    </button>
  );
}
