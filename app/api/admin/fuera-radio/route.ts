import type { NextRequest } from "next/server";
import { exigir } from "@/lib/auth";
import { fail, ok } from "@/lib/http";
import { esClaveFecha, inicioDiaLima, sumarDias } from "@/lib/domain/time";
import { supabaseService } from "@/lib/supabase/server";

/** Intentos de marcar fuera del radio entre dos fechas (Lima), del más reciente al más antiguo. */
export async function GET(req: NextRequest) {
  const { error } = await exigir("admin");
  if (error) return error;
  const desde = req.nextUrl.searchParams.get("desde");
  const hasta = req.nextUrl.searchParams.get("hasta");
  if (!esClaveFecha(desde) || !esClaveFecha(hasta) || hasta < desde) return fail(400, "DATOS_INVALIDOS", "Fechas inválidas.");
  const sb = supabaseService();
  const [intentos, gente] = await Promise.all([
    sb
      .from("outside_attempts")
      .select("id,staff_id,attempted_at,distance_m")
      .gte("attempted_at", inicioDiaLima(desde).toISOString())
      .lt("attempted_at", inicioDiaLima(sumarDias(hasta, 1)).toISOString())
      .order("attempted_at", { ascending: false })
      .limit(2000),
    sb.from("staff").select("id,display_name,username"),
  ]);
  if (intentos.error || gente.error) return fail(500, "ERROR_INTERNO", "No pudimos cargar los intentos.");
  const nombres = new Map((gente.data ?? []).map((p) => [p.id, { nombre: p.display_name, usuario: p.username }]));
  return ok({
    intentos: (intentos.data ?? []).map((i) => ({
      id: i.id,
      trabajadorId: i.staff_id,
      nombre: nombres.get(i.staff_id)?.nombre ?? "—",
      usuario: nombres.get(i.staff_id)?.usuario ?? "",
      hora: i.attempted_at,
      distanciaM: Math.round(i.distance_m * 10) / 10,
    })),
  });
}
