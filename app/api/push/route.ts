import type { NextRequest } from "next/server";
import { z } from "zod";
import { obtenerActor } from "@/lib/auth";
import { fail, leerJson, ok, verificarOrigen } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";

const Suscripcion = z.object({
  endpoint: z.string().url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
});

/** Guarda el celular de la persona para enviarle avisos. */
export async function POST(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const actor = await obtenerActor();
  if (!actor || !actor.active) return fail(401, "SIN_SESION", "Sin sesión.");
  const cuerpo = Suscripcion.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", "Datos inválidos.");
  const { endpoint, keys } = cuerpo.data;
  const { error } = await supabaseService().from("push_subscriptions").upsert(
    { endpoint, staff_id: actor.id, p256dh: keys.p256dh, auth: keys.auth, user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300) },
    { onConflict: "endpoint" },
  );
  if (error) return fail(500, "ERROR_INTERNO", "No pudimos activar los avisos.");
  return ok({ ok: true });
}

/** Deja de enviar avisos a ese celular. */
export async function DELETE(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const actor = await obtenerActor();
  if (!actor) return fail(401, "SIN_SESION", "Sin sesión.");
  const endpoint = req.nextUrl.searchParams.get("endpoint");
  if (endpoint) await supabaseService().from("push_subscriptions").delete().eq("endpoint", endpoint).eq("staff_id", actor.id);
  return ok({ ok: true });
}
