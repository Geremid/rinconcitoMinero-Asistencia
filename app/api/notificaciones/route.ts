import type { NextRequest } from "next/server";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { fail, leerJson, ok, verificarOrigen } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";

/**
 * Mensajes del admin para este trabajador: los de todos y los suyos.
 * No se indica si un mensaje fue para todos o solo para él.
 */
export async function GET() {
  const { actor, error } = await exigir("employee");
  if (error) return error;
  const sb = supabaseService();
  const [msgs, leidos] = await Promise.all([
    sb
      .from("messages")
      .select("id,title,body,created_at")
      .or(`staff_id.is.null,staff_id.eq.${actor.id}`)
      .order("created_at", { ascending: false })
      .limit(50),
    sb.from("message_reads").select("message_id").eq("staff_id", actor.id),
  ]);
  if (msgs.error || leidos.error) return fail(500, "ERROR_INTERNO", "No pudimos cargar tus notificaciones.");
  const vistos = new Set((leidos.data ?? []).map((l) => l.message_id));
  return ok({
    mensajes: (msgs.data ?? []).map((m) => ({ id: m.id, titulo: m.title, cuerpo: m.body, enviado: m.created_at, leido: vistos.has(m.id) })),
  });
}

const Leidos = z.object({ ids: z.array(z.number().int().positive()).min(1).max(50) }).strict();

/** Marca mensajes como leídos (solo los que le corresponden). */
export async function POST(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const { actor, error } = await exigir("employee");
  if (error) return error;
  const cuerpo = Leidos.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", "Datos inválidos.");
  const sb = supabaseService();
  const { data: suyos } = await sb
    .from("messages")
    .select("id")
    .in("id", cuerpo.data.ids)
    .or(`staff_id.is.null,staff_id.eq.${actor.id}`);
  const filas = (suyos ?? []).map((m) => ({ message_id: m.id, staff_id: actor.id }));
  if (filas.length) await sb.from("message_reads").upsert(filas, { onConflict: "message_id,staff_id", ignoreDuplicates: true });
  return ok({ ok: true });
}
