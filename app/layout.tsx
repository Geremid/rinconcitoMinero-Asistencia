import type { Metadata, Viewport } from "next";
import { Barlow } from "next/font/google";
import "./globals.css";
import { ModoApp } from "@/components/ModoApp";

// Bahnschrift es la tipografía del manual; Barlow (de proporciones DIN) es el respaldo web.
const barlow = Barlow({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-barlow" });

export const metadata: Metadata = {
  title: "Asistencia · El Rinconcito Minero",
  description: "Marcación de asistencia · El Rinconcito Minero · Huaraz",
  icons: { icon: "/icon.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Rinconcito", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#203b86", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-PE" className={barlow.variable}>
      <body>
        {children}
        <ModoApp />
      </body>
    </html>
  );
}
