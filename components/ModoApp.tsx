"use client";
import { useEffect } from "react";

/** Registra el service worker y avisa si la plataforma se abrió como app o por enlace. */
export function ModoApp() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    const app =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    const clave = `rinconcito.modo.${app ? "app" : "enlace"}`;
    if (sessionStorage.getItem(clave)) return; // una vez por apertura
    fetch("/api/modo-app", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modo: app ? "app" : "enlace" }) })
      .then((r) => r.ok && sessionStorage.setItem(clave, "1"))
      .catch(() => undefined);
  }, []);
  return null;
}
