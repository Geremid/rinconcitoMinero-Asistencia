import type { NextRequest } from "next/server";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { fail, leerJson, ok, verificarOrigen } from "@/lib/http";
import { enviarAviso } from "@/lib/push";
import { supabaseService } from "@/lib/supabase/server";

/** Mensajes enviados, con a quién iban y cuántos los leyeron. */
export async function GET() {
  const { error } = await exigir("admin");
  if (error) return error;
  const sb = supabaseService();
  const [msgs, lecturas, gente] = await Promise.all([
    sb.from("messages").select("id,title,body,staff_id,created_at").order("created_at", { ascending: false }).limit(200),
    sb.from("message_reads").select("message_id,staff_id"),
    sb.from("staff").select("id,display_name,role,active"),
  ]);
  if (msgs.error || lecturas.error || gente.error) return fail(500, "ERROR_INTERNO", "No pudimos cargar los mensajes.");
  const personas = gente.data ?? [];
  const nombre = new Map(personas.map((p) => [p.id, p.display_name]));
  const trabajadores = personas.filter((p) => p.role === "employee" && p.active);
  const leidos = new Map<number, Set<string>>();
  for (const l of lecturas.data ?? []) {
    if (!leidos.has(l.message_id)) leidos.set(l.message_id, new Set());
    leidos.get(l.message_id)!.add(l.staff_id);
  }
  return ok({
    trabajadores: trabajadores.map((p) => ({ id: p.id, nombre: p.display_name })).sort((a, b) => a.nombre.localeCompare(b.nombre)),
    mensajes: (msgs.data ?? []).map((m) => {
      const l = leidos.get(m.id) ?? new Set<string>();
      const lectores = m.staff_id
        ? (l.has(m.staff_id) ? [nombre.get(m.staff_id) ?? "—"] : [])
        : trabajadores.filter((t) => l.has(t.id)).map((t) => t.display_name).sort((a, b) => a.localeCompare(b));
      return {
        id: m.id,
        titulo: m.title,
        cuerpo: m.body,
        enviado: m.created_at,
        para: m.staff_id ? nombre.get(m.staff_id) ?? "—" : null,
        leidoPor: m.staff_id ? (l.has(m.staff_id) ? 1 : 0) : trabajadores.filter((t) => l.has(t.id)).length,
        total: m.staff_id ? 1 : trabajadores.length,
        lectores,
      };
    }),
  });
}

const Nuevo = z.object({
  titulo: z.string().trim().min(1, "Escribe un título.").max(120),
  cuerpo: z.string().trim().min(1, "Escribe el mensaje.").max(5000),
  para: z.union([z.literal("todos"), z.uuid()]),
});

export async function POST(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const { error } = await exigir("admin");
  if (error) return error;
  const cuerpo = Nuevo.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", cuerpo.error.issues[0]?.message ?? "Datos inválidos.");
  const { titulo, cuerpo: texto, para } = cuerpo.data;
  const sb = supabaseService();
  if (para !== "todos") {
    const { data: p } = await sb.from("staff").select("id").eq("id", para).eq("role", "employee").maybeSingle();
    if (!p) return fail(404, "NO_ENCONTRADO", "No existe ese trabajador.");
  }
  const { error: e } = await sb.from("messages").insert({ title: titulo, body: texto, staff_id: para === "todos" ? null : para });
  if (e) return fail(500, "ERROR_INTERNO", "No pudimos enviar el mensaje.");
  // Aviso al celular de quienes activaron las notificaciones.
  const celulares = await enviarAviso(para === "todos" ? null : [para], { titulo, cuerpo: texto, url: "/mi-asistencia" }).catch(() => 0);
  return ok({ ok: true, celulares }, 201);
}

export async function DELETE(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const { error } = await exigir("admin");
  if (error) return error;
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return fail(400, "DATOS_INVALIDOS", "Mensaje inválido.");
  const { error: e } = await supabaseService().from("messages").delete().eq("id", id);
  if (e) return fail(500, "ERROR_INTERNO", "No pudimos borrar el mensaje.");
  return ok({ ok: true });
}
