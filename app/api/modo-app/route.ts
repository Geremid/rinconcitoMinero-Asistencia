import type { NextRequest } from "next/server";
import { z } from "zod";
import { obtenerActor } from "@/lib/auth";
import { fail, leerJson, ok, verificarOrigen } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";

const Modo = z.object({ modo: z.enum(["app", "enlace"]) }).strict();

/** Guarda si la persona abrió la plataforma como app instalada o por enlace. */
export async function POST(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const actor = await obtenerActor();
  if (!actor || !actor.active) return fail(401, "SIN_SESION", "Sin sesión.");
  const cuerpo = Modo.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", "Datos inválidos.");
  const ahora = new Date().toISOString();
  const cambios: Record<string, string> = { app_mode: cuerpo.data.modo, app_seen_at: ahora };
  if (cuerpo.data.modo === "app") cambios.app_installed_at = ahora;
  await supabaseService().from("staff").update(cambios).eq("id", actor.id);
  return ok({ ok: true });
}
