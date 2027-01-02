import type { MetadataRoute } from "next";

/** Permite instalar la plataforma como app desde la pantalla de inicio. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Asistencia · El Rinconcito Minero",
    short_name: "Rinconcito",
    description: "Marcación de asistencia · El Rinconcito Minero · Huaraz",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FBF7EC",
    theme_color: "#203B86",
    lang: "es-PE",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
