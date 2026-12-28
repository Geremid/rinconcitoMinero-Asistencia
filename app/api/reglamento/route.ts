import type { NextRequest } from "next/server";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { COOKIE_DISPOSITIVO } from "@/lib/dispositivo";
import { fail, ipCliente, leerJson, ok, verificarOrigen } from "@/lib/http";
import { permitir } from "@/lib/rate-limit";
import { reglamentoVigente } from "@/lib/reglamento";
import { supabaseService } from "@/lib/supabase/server";

/** Texto del reglamento vigente y si el trabajador ya lo firmó. */
export async function GET() {
  const { actor, error } = await exigir("employee");
  if (error) return error;
  const reg = await reglamentoVigente(undefined, true);
  if (!reg) return fail(404, "NO_ENCONTRADO", "No hay reglamento publicado.");
  const { data: firma } = await supabaseService()
    .from("regulation_signatures")
    .select("signed_at")
    .eq("regulation_id", reg.id)
    .eq("staff_id", actor.id)
    .maybeSingle();
  return ok({ id: reg.id, version: reg.version, titulo: reg.title, cuerpo: reg.body, fechaLimite: reg.deadline, firmadoEn: firma?.signed_at ?? null });
}

const Firma = z
  .object({
    id: z.number().int().positive(),
    dni: z.string().regex(/^\d{8}$/, "El DNI debe tener 8 dígitos."),
    acepto: z.literal(true),
  })
  .strict();

/** Aceptación electrónica: DNI + casilla. Guarda fecha, dispositivo e IP. */
export async function POST(req: NextRequest) {
  const origen = verificarOrigen(req);
  if (origen) return origen;
  const { actor, error } = await exigir("employee");
  if (error) return error;
  if (!permitir(`firma:${actor.id}`, 6, 60_000)) return fail(429, "DEMASIADOS_INTENTOS", "Demasiados intentos. Espera un momento.");
  const cuerpo = Firma.safeParse(await leerJson(req));
  if (!cuerpo.success) return fail(400, "DATOS_INVALIDOS", cuerpo.error.issues[0]?.message ?? "Datos inválidos.");
  const reg = await reglamentoVigente();
  if (!reg || reg.id !== cuerpo.data.id) return fail(409, "VERSION_CAMBIO", "El reglamento cambió. Vuelve a abrirlo.");

  const { error: e } = await supabaseService()
    .from("regulation_signatures")
    .upsert(
      {
        regulation_id: reg.id,
        staff_id: actor.id,
        dni: cuerpo.data.dni,
        device_id: req.cookies.get(COOKIE_DISPOSITIVO)?.value ?? null,
        user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300),
        ip: ipCliente(req).slice(0, 64),
      },
      { onConflict: "regulation_id,staff_id", ignoreDuplicates: true },
    );
  if (e) return fail(500, "ERROR_INTERNO", "No pudimos guardar tu firma. Intenta otra vez.");
  return ok({ ok: true });
}
