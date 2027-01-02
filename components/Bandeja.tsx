"use client";
import { Fragment, useEffect, useState } from "react";
import { textoPlazo, type ResumenReglamento } from "@/components/Reglamento";
import { fechaLima, horaLima } from "@/lib/domain/time";

export interface Notificacion { id: number; titulo: string; cuerpo: string; enviado: string; leido: boolean }

/** Texto con las direcciones web convertidas en enlaces que se pueden tocar. */
function ConEnlaces({ texto }: { texto: string }) {
  return (
    <>
      {texto.split(/(https?:\/\/[^\s]+)/g).map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="bandeja-enlace" onClick={(e) => e.stopPropagation()}>
            {p.replace(/^https?:\/\//, "")}
          </a>
        ) : (
          p
        ),
      )}
    </>
  );
}

/** Un mensaje es corto si se lee completo en la bandeja sin abrirlo. */
export const esCorto = (m: Pick<Notificacion, "cuerpo">) => m.cuerpo.length <= 180 && m.cuerpo.split("\n").length <= 3;

/** Bandeja de la campanita: reglamento (título → se abre) y mensajes del admin. */
export function Bandeja({ reglamento, mensajes, onCerrar, onAbrirReglamento, onLeidos }: {
  reglamento: ResumenReglamento | null | undefined;
  mensajes: Notificacion[];
  onCerrar: () => void;
  onAbrirReglamento: () => void;
  onLeidos: (ids: number[]) => void;
}) {
  const [abierto, setAbierto] = useState<Notificacion | null>(null);
  // Lo que estaba sin leer al abrir la bandeja sigue marcado como "Nuevo" mientras esté abierta.
  const [nuevos] = useState(() => new Set(mensajes.filter((m) => !m.leido).map((m) => m.id)));

  // Los mensajes cortos se leen completos aquí mismo: cuentan como leídos al abrir la bandeja.
  useEffect(() => {
    const ids = mensajes.filter((m) => !m.leido && esCorto(m)).map((m) => m.id);
    if (ids.length) onLeidos(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (abierto ? setAbierto(null) : onCerrar());
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [abierto, onCerrar]);

  function abrir(m: Notificacion) {
    setAbierto(m);
    if (!m.leido) onLeidos([m.id]);
  }

  const vacia = !reglamento && mensajes.length === 0;

  return (
    <div className="regl-fondo" role="presentation" onClick={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="regl-ventana bandeja" role="dialog" aria-modal="true" aria-labelledby="bandeja-titulo">
        {abierto ? (
          <div className="regl-lector">
            <div className="regl-cab">
              <button className="bandeja-volver" onClick={() => setAbierto(null)} aria-label="Volver a la bandeja">‹</button>
              <h2 id="bandeja-titulo" style={{ flex: 1 }}>{abierto.titulo}</h2>
              <button className="regl-x" onClick={onCerrar} aria-label="Cerrar">×</button>
            </div>
            <div className="regl-doc">
              <p style={{ whiteSpace: "pre-wrap", margin: 0 }}><ConEnlaces texto={abierto.cuerpo} /></p>
            </div>
            <div className="regl-pie"><button className="btn sec" onClick={() => setAbierto(null)}>Volver</button></div>
          </div>
        ) : (
          <div className="regl-lector">
            <div className="regl-cab">
              <h2 id="bandeja-titulo">Notificaciones</h2>
              <button className="regl-x" onClick={onCerrar} aria-label="Cerrar">×</button>
            </div>
            <div className="regl-doc bandeja-lista">
              {vacia && <p className="vacio">No tienes notificaciones.</p>}
              {/* Primero lo nuevo (reglamento por firmar y mensajes sin leer), luego lo ya visto. */}
              {[true, false].map((esNuevo) => (
                <Fragment key={String(esNuevo)}>
                  {reglamento && !reglamento.firmado === esNuevo && (
                    <button className={`bandeja-item ${esNuevo ? "nuevo" : "visto"}`} onClick={onAbrirReglamento}>
                      <span className="bandeja-icono" aria-hidden>📜</span>
                      <span className="bandeja-texto">
                        <span className="bandeja-titulo">{reglamento.titulo}</span>
                        <small>{reglamento.firmado ? "✓ Firmado · toca para leerlo" : `${textoPlazo(reglamento)} · toca para leer y firmar`}</small>
                      </span>
                      {esNuevo && <span className={`chip ${reglamento.fase === "urgente" ? "tarde" : "pend"}`}>Pendiente</span>}
                    </button>
                  )}
                  {mensajes.filter((m) => nuevos.has(m.id) === esNuevo).map((m) =>
                    esCorto(m) ? (
                      <div key={m.id} className={`bandeja-item fijo ${esNuevo ? "nuevo" : "visto"}`}>
                        <span className="bandeja-icono" aria-hidden>💬</span>
                        <span className="bandeja-texto">
                          <span className="bandeja-titulo">{m.titulo}</span>
                          <span className="bandeja-cuerpo"><ConEnlaces texto={m.cuerpo} /></span>
                          <small>{fechaLima(m.enviado)} {horaLima(m.enviado)}</small>
                        </span>
                        {esNuevo && <span className="chip azul">Nuevo</span>}
                      </div>
                    ) : (
                      <button key={m.id} className={`bandeja-item ${esNuevo ? "nuevo" : "visto"}`} onClick={() => abrir(m)}>
                        <span className="bandeja-icono" aria-hidden>✉️</span>
                        <span className="bandeja-texto">
                          <span className="bandeja-titulo">{m.titulo}</span>
                          <span className="bandeja-linea">
                            <span className="bandeja-cuerpo una">{m.cuerpo.replace(/\s+/g, " ")}</span>
                            <b className="bandeja-mas">Ver más</b>
                          </span>
                          <small>{fechaLima(m.enviado)} {horaLima(m.enviado)}</small>
                        </span>
                        {esNuevo && <span className="chip azul">Nuevo</span>}
                      </button>
                    ),
                  )}
                </Fragment>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
