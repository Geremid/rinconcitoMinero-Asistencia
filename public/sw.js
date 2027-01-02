// Service worker: hace la app instalable y muestra los avisos en la barra del celular.
// No guarda nada en caché, así siempre se ve la versión publicada y la hora del servidor.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { cuerpo: e.data ? e.data.text() : "" }; }
  e.waitUntil(
    self.registration.showNotification(d.titulo || "El Rinconcito Minero", {
      body: d.cuerpo || "Tienes un mensaje nuevo de la administración.",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: "rinconcito-mensaje",
      renotify: true,
      data: { url: d.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((lista) => {
      for (const c of lista) if (c.url.startsWith(self.location.origin)) { c.navigate(url); return c.focus(); }
      return self.clients.openWindow(url);
    }),
  );
});
