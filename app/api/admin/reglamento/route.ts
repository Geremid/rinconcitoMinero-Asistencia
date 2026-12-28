import type { NextRequest } from "next/server";
import { exigir } from "@/lib/auth";
import { describirDispositivo } from "@/lib/dispositivo";
import { fail, ok } from "@/lib/http";
import { creditosDelMes, mesActual, reglamentoVigente } from "@/lib/reglamento";
import { supabaseService } from "@/lib/supabase/server";

/** Firmas del reglamento vigente y créditos del mes de cada trabajador activo. */
export async function GET(req: NextRequest) {
  const { error } = await exigir("admin");
  if (error) return error;
  const mes = req.nextUrl.searchParams.get("mes") || mesActual();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return fail(400, "DATOS_INVALIDOS", "Mes inválido.");
  const sb = supabaseService();
  const { data: personal, error: e } = await sb
    .from("staff")
    .select("id,username,display_name,entry_time,is_test")
    .eq("role", "employee")
    .eq("active", true)
    .order("display_name");
  if (e) return fail(500, "ERROR_INTERNO", "No pudimos cargar el personal.");
  const gente = (personal ?? []).filter((p) => !p.is_test);
  const [reg, creditos] = await Promise.all([reglamentoVigente(), creditosDelMes(mes, gente.map((p) => p.id))]);
  const firmas = new Map<string, { dni: string; signed_at: string; user_agent: string | null }>();
  if (reg) {
    const { data } = await sb.from("regulation_signatures").select("staff_id,dni,signed_at,user_agent").eq("regulation_id", reg.id);
    (data ?? []).forEach((f) => firmas.set(f.staff_id, f));
  }
  return ok({
    mes,
    reglamento: reg && { id: reg.id, version: reg.version, titulo: reg.title, fechaLimite: reg.deadline, bloqueaDesde: reg.blocks_from },
    filas: gente.map((p) => {
      const f = firmas.get(p.id);
      return {
        id: p.id,
        nombre: p.display_name,
        usuario: p.username,
        horaEntrada: p.entry_time ? String(p.entry_time).slice(0, 5) : null,
        firma: f ? { dni: f.dni, fecha: f.signed_at, dispositivo: describirDispositivo(f.user_agent) } : null,
        creditos: creditos.get(p.id)!,
      };
    }),
  });
}
