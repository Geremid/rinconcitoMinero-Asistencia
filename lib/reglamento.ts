import "server-only";
import { supabaseService } from "@/lib/supabase/server";
import { calcularCreditos, type Creditos } from "@/lib/domain/tolerancia";
import { fechaClaveLima, inicioDiaLima } from "@/lib/domain/time";

export interface Reglamento {
  id: number;
  version: number;
  title: string;
  body: string;
  published_on: string;
  blocks_from: string;
  deadline: string;
}

export type FaseReglamento = "suave" | "urgente";

/** Versión vigente: la más nueva ya publicada al día de hoy (Lima). */
export async function reglamentoVigente(hoy = fechaClaveLima(new Date()), conCuerpo = false): Promise<Reglamento | null> {
  const { data } = await supabaseService()
    .from("regulations")
    .select(conCuerpo ? "id,version,title,body,published_on,blocks_from,deadline" : "id,version,title,published_on,blocks_from,deadline")
    .lte("published_on", hoy)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as unknown as Reglamento) ?? null;
}

export function faseDe(r: Pick<Reglamento, "blocks_from">, hoy: string): FaseReglamento {
  return hoy >= r.blocks_from ? "urgente" : "suave";
}

/** Días completos que faltan hasta la fecha límite (0 = hoy es el último día). */
export function diasRestantes(deadline: string, hoy: string): number {
  return Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000);
}

export function mesSiguiente(mes: string): string {
  const [y, m] = mes.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** Créditos del mes para varios trabajadores a la vez. Si el admin restableció
 * los créditos de alguien, solo cuentan las llegadas posteriores a ese momento. */
export async function creditosDelMes(mes: string, ids: string[]): Promise<Map<string, Creditos>> {
  const out = new Map<string, number[]>();
  ids.forEach((id) => out.set(id, []));
  if (ids.length) {
    const { data: reinicios, error: er } = await supabaseService().from("staff").select("id,credits_reset_at").in("id", ids);
    if (er) throw new Error("CONSULTA_FALLIDA");
    const desde = new Map((reinicios ?? []).filter((r) => r.credits_reset_at).map((r) => [r.id, Date.parse(r.credits_reset_at)]));
    const { data, error } = await supabaseService()
      .from("receipts")
      .select("staff_id,late_minutes,marked_at")
      .in("staff_id", ids)
      .eq("kind", "in")
      .gte("marked_at", inicioDiaLima(`${mes}-01`).toISOString())
      .lt("marked_at", inicioDiaLima(`${mesSiguiente(mes)}-01`).toISOString())
      .order("marked_at")
      .limit(5000);
    if (error) throw new Error("CONSULTA_FALLIDA");
    for (const r of data ?? []) {
      const reinicio = desde.get(r.staff_id);
      if (reinicio !== undefined && Date.parse(r.marked_at) <= reinicio) continue;
      out.get(r.staff_id)?.push(r.late_minutes ?? 0);
    }
  }
  return new Map([...out].map(([id, t]) => [id, calcularCreditos(mes, t)]));
}

export const mesActual = () => fechaClaveLima(new Date()).slice(0, 7);
