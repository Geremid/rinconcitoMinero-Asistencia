import type { NextRequest } from "next/server";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { errorRpc, fail, leerJson, ok, verificarOrigen } from "@/lib/http";
import { claveADisplay, paredLimaAInstante } from "@/lib/domain/time";
import { enviarAviso } from "@/lib/push";
import { supabaseService } from "@/lib/supabase/server";

const Llegada = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida."),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida."),
}).strict();

/**
 * La administración registra la llegada de un trabajador que no marcó.
 * Cuenta como una marca (tardanza y créditos) y le avisa en la campanita.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const { error } = await exigir("admin");
  if (error) return error;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(400, "DATOS_INVALIDOS", "Identificador inválido.");
  const cuerpo = Llegada.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", cuerpo.error.issues[0]?.message ?? "Datos inválidos.");
  const { fecha, hora } = cuerpo.data;
  const instante = paredLimaAInstante(`${fecha}T${hora}`);
  if (!instante) return fail(400, "DATOS_INVALIDOS", "Fecha u hora inválida.");
  if (instante.getTime() > Date.now()) return fail(400, "DATOS_INVALIDOS", "La llegada no puede ser en el futuro.");

  const sb = supabaseService();
  const { data, error: e } = await sb.rpc("admin_mark_arrival", { p_staff: id, p_at: instante.toISOString() });
  if (e) {
    if (e.message === "ALREADY_IN") return fail(409, "ALREADY_IN", "Ese día ya tiene una llegada registrada.");
    return errorRpc(e);
  }
  const fila = Array.isArray(data) ? data[0] : data;

  // Aviso automático al trabajador (campanita y, si los activó, su celular).
  const titulo = `Asistencia ${claveADisplay(fecha)}`;
  const texto = "La administración registró tu check-in. Por favor marca tu llegada en el próximo check-in. No olvides verificar tus créditos de tolerancia.";
  await sb.from("messages").insert({ title: titulo, body: texto, staff_id: id });
  await enviarAviso([id], { titulo, cuerpo: texto, url: "/mi-asistencia" }).catch(() => 0);

  return ok({ ok: true, minutosTarde: fila?.late_minutes ?? null });
}
