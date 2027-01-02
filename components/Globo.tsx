"use client";
import { useEffect, useRef, useState } from "react";

/** Botón pequeño que, al tocarlo, muestra un globito con texto. Se cierra al tocar fuera o con Esc. */
export function Globo({ etiqueta, children, className = "", titulo }: {
  etiqueta: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  titulo: string;
}) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const caja = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!pos) return;
    const cerrar = () => setPos(null);
    const fuera = (e: MouseEvent) => !caja.current?.contains(e.target as Node) && cerrar();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", cerrar, true);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", cerrar, true);
    };
  }, [pos]);
  return (
    <span className="leido-nube" ref={caja}>
      <button type="button" className={`globo-btn ${className}`} aria-label={titulo} aria-expanded={!!pos}
        onClick={(e) => {
          if (pos) return setPos(null);
          // Fijo en pantalla para que la tabla no lo recorte.
          const r = e.currentTarget.getBoundingClientRect();
          setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left + r.width / 2 - 100, window.innerWidth - 208)) });
        }}>
        {etiqueta}
      </button>
      {pos && <span className="nube globo" role="dialog" aria-label={titulo} style={{ top: pos.top, left: pos.left }}>{children}</span>}
    </span>
  );
}
