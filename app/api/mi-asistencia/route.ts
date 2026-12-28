import { exigir } from "@/lib/auth";
import { ok } from "@/lib/http";
import { supabaseService } from "@/lib/supabase/server";
import { fechaClaveLima, inicioDiaLima, sumarDias } from "@/lib/domain/time";
import { creditosDelMes, diasRestantes, faseDe, reglamentoVigente } from "@/lib/reglamento";

export async function GET() {
  const { actor, error } = await exigir("employee");
  if (error) return error;
  const sb = supabaseService();
  const ahora = new Date();
  const hoy = fechaClaveLima(ahora);

  const [deHoy, ultima, perfil, reg, creditos] = await Promise.all([
    sb
      .from("receipts")
      .select("marked_at")
      .eq("staff_id", actor.id)
      .gte("marked_at", inicioDiaLima(hoy).toISOString())
      .lt("marked_at", inicioDiaLima(sumarDias(hoy, 1)).toISOString())
      .order("marked_at")
      .limit(1)
      .maybeSingle(),
    sb.from("receipts").select("marked_at").eq("staff_id", actor.id).order("marked_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("staff").select("entry_time").eq("id", actor.id).maybeSingle(),
    reglamentoVigente(hoy),
    creditosDelMes(hoy.slice(0, 7), [actor.id]),
  ]);
  let reglamento = null;
  if (reg) {
    const { data: firma } = await sb
      .from("regulation_signatures")
      .select("signed_at")
      .eq("regulation_id", reg.id)
      .eq("staff_id", actor.id)
      .maybeSingle();
    reglamento = {
      id: reg.id,
      version: reg.version,
      titulo: reg.title,
      fase: faseDe(reg, hoy),
      fechaLimite: reg.deadline,
      diasRestantes: diasRestantes(reg.deadline, hoy),
      firmado: !!firma,
      // La cuenta de prueba no queda bloqueada, pero ve el aviso para revisarlo.
      bloqueaMarca: !firma && !actor.esPrueba && faseDe(reg, hoy) === "urgente",
    };
  }

  return ok({
    nombre: actor.displayName,
    usuario: actor.username,
    esPrueba: actor.esPrueba,
    horaServidor: ahora.toISOString(),
    // La cuenta de prueba nunca queda bloqueada por la llegada del día.
    llegadaHoy: actor.esPrueba ? null : (deHoy.data?.marked_at ?? null),
    ultimaLlegada: ultima.data?.marked_at ?? null,
    horaEntrada: perfil.data?.entry_time ? String(perfil.data.entry_time).slice(0, 5) : null,
    creditos: creditos.get(actor.id) ?? null,
    reglamento,
  });
}
