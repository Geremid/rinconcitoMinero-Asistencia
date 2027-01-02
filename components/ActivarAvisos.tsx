"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

type Estado = "cargando" | "oculto" | "ofrecer" | "instalar" | "bloqueado" | "activando" | "listo";

const aBytes = (s: string) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const esApp = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

/** Tarjeta para activar los avisos en la barra de notificaciones del celular. */
export function ActivarAvisos() {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [error, setError] = useState<string | null>(null);
  const clave = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    (async () => {
      const soporta = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      // En iPhone los avisos solo funcionan con la app instalada en la pantalla de inicio.
      if (!soporta) return setEstado(esIphone() && !esApp() ? "instalar" : "oculto");
      if (!clave) return setEstado("oculto");
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub && Notification.permission === "granted") {
        // Se reenvía por si cambió de cuenta en este celular.
        api("/api/push", { method: "POST", json: sub.toJSON() }).catch(() => undefined);
        return setEstado("oculto");
      }
      setEstado("ofrecer");
    })().catch(() => setEstado("oculto"));
  }, [clave]);

  async function activar() {
    setError(null);
    setEstado("activando");
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") return setEstado(permiso === "denied" ? "bloqueado" : "ofrecer");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(clave!) }));
      await api("/api/push", { method: "POST", json: sub.toJSON() });
      setEstado("listo");
    } catch {
      setError("No pudimos activar los avisos. Intenta otra vez.");
      setEstado("ofrecer");
    }
  }

  if (estado === "cargando" || estado === "oculto") return null;
  if (estado === "listo") return <p className="aviso ok" role="status">🔔 ¡Listo! Te llegarán los mensajes importantes a tu celular.</p>;
  if (estado === "instalar")
    return <p className="aviso info">🔔 Para recibir avisos en tu iPhone, primero instala la app: en Safari toca Compartir y luego “Agregar a inicio”.</p>;
  if (estado === "bloqueado")
    return <p className="aviso warn">🔕 Bloqueaste los avisos. Para recibirlos, actívalos en los ajustes de tu celular: Notificaciones → Rinconcito.</p>;
  return (
    <div className="aviso info avisos-push">
      <span><b>🔔 Activa los avisos</b> para recibir los mensajes importantes de la administración en tu celular.</span>
      <button className="btn chico" onClick={activar} disabled={estado === "activando"}>{estado === "activando" ? "Activando…" : "Activar"}</button>
      {error && <small>{error}</small>}
    </div>
  );
}
