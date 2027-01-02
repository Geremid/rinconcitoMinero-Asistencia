"use client";
import { useCallback, useEffect, useState } from "react";
import { api, ErrorApi } from "@/components/api";
import { Globo } from "@/components/Globo";
import { fechaClaveLima, fechaLima, horaLima } from "@/lib/domain/time";

const cuando = (v: string) => `${fechaLima(v)} ${horaLima(v)}`;

/** Cómo abre la plataforma: app instalada, solo enlace o aún no entra. */
function ModoUso({ p }: { p: Persona }) {
  if (!p.app_seen_at) return <span className="icono-col" title="Aún no abre la plataforma" aria-label="Sin datos">—</span>;
  const app = !!p.app_installed_at;
  return (
    <Globo etiqueta={<span className="icono-col">{app ? "📲" : "🔗"}</span>} titulo={app ? "App instalada: ver fecha" : "Solo enlace: ver fecha"}>
      <b>{app ? "Usa la app instalada" : "Entra solo por el enlace"}</b>
      Última vez que abrió: {cuando(p.app_seen_at)}
    </Globo>
  );
}

interface Persona { id: string; username: string; display_name: string; role: "employee" | "admin"; active: boolean; entry_time: string | null; app_mode: "app" | "enlace" | null; app_seen_at: string | null; app_installed_at: string | null; avisos: number }

export default function Personal() {
  const [lista, setLista] = useState<Persona[]>([]);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "err"; texto: string } | null>(null);
  const [nuevo, setNuevo] = useState({ usuario: "", nombre: "", rol: "employee", contrasena: "" });
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(() => {
    api<{ personal: Persona[] }>("/api/admin/personal").then((r) => setLista(r.personal)).catch((e) => setAviso({ tipo: "err", texto: e.message }));
  }, []);
  useEffect(cargar, [cargar]);

  const msg = (e: unknown) => setAviso({ tipo: "err", texto: e instanceof ErrorApi ? e.message : "No pudimos conectar." });

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setAviso(null);
    try {
      await api("/api/admin/personal", { method: "POST", json: nuevo });
      setAviso({ tipo: "ok", texto: `Cuenta “${nuevo.usuario}” creada. Entrega la contraseña en persona.` });
      setNuevo({ usuario: "", nombre: "", rol: "employee", contrasena: "" });
      cargar();
    } catch (err) {
      msg(err);
    } finally {
      setEnviando(false);
    }
  }

  async function cambiarActivo(p: Persona) {
    const texto = p.active ? `¿Dar de baja a ${p.display_name}? Sus registros se conservan y no podrá ingresar.` : `¿Reactivar a ${p.display_name}?`;
    if (!confirm(texto)) return;
    try {
      await api(`/api/admin/personal/${p.id}`, { method: "PATCH", json: { activo: !p.active } });
      setAviso({ tipo: "ok", texto: p.active ? `${p.display_name} fue dado de baja.` : `${p.display_name} fue reactivado.` });
      cargar();
    } catch (err) {
      msg(err);
    }
  }

  async function cambiarEntrada(p: Persona) {
    const actual = p.entry_time?.slice(0, 5) ?? "";
    const v = prompt(`Hora de entrada de ${p.display_name} (formato 24 h, ej. 08:00). Déjalo vacío para quitarla.\nEl cambio rige desde su siguiente llegada.`, actual);
    if (v === null) return;
    const hora = v.trim();
    if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return setAviso({ tipo: "err", texto: "Escribe la hora como 08:00 o 17:30." });
    try {
      await api(`/api/admin/personal/${p.id}`, { method: "PATCH", json: { horaEntrada: hora || null } });
      setAviso({ tipo: "ok", texto: hora ? `Hora de entrada de ${p.display_name}: ${hora}. Rige desde su siguiente llegada.` : `Se quitó la hora de entrada de ${p.display_name}.` });
      cargar();
    } catch (err) {
      msg(err);
    }
  }

  const [llegada, setLlegada] = useState<{ p: Persona; fecha: string; hora: string; enviando: boolean } | null>(null);

  async function guardarLlegada(e: React.FormEvent) {
    e.preventDefault();
    if (!llegada) return;
    setLlegada({ ...llegada, enviando: true });
    try {
      const r = await api<{ minutosTarde: number | null }>(`/api/admin/personal/${llegada.p.id}/llegada`, {
        method: "POST",
        json: { fecha: llegada.fecha, hora: llegada.hora },
      });
      const t = r.minutosTarde === null ? "sin hora de entrada asignada" : r.minutosTarde > 0 ? `${r.minutosTarde} min tarde` : "puntual";
      setAviso({ tipo: "ok", texto: `Llegada de ${llegada.p.display_name} registrada: ${llegada.hora} (${t}). Se le envió un aviso.` });
      setLlegada(null);
    } catch (err) {
      msg(err);
      setLlegada({ ...llegada, enviando: false });
    }
  }

  async function reiniciarCreditos(p: Persona) {
    try {
      await api(`/api/admin/personal/${p.id}`, { method: "PATCH", json: { restablecerCreditos: true } });
      setAviso({ tipo: "ok", texto: `Créditos de ${p.display_name} restablecidos: empieza otra vez con todos sus créditos del mes.` });
    } catch (err) {
      msg(err);
    }
  }

  async function restablecer(p: Persona) {
    const nueva = prompt(`Nueva contraseña para ${p.display_name} (mínimo 8 caracteres):`);
    if (!nueva) return;
    try {
      await api(`/api/admin/personal/${p.id}`, { method: "PATCH", json: { contrasena: nueva } });
      setAviso({ tipo: "ok", texto: `Contraseña de ${p.display_name} actualizada. Entrégala en persona.` });
    } catch (err) {
      msg(err);
    }
  }

  return (
    <div className="pila">
      <div className="titulo-pag"><h1>Cuentas</h1></div>
      <form className="tarjeta form" onSubmit={crear}>
        <h2>Nueva cuenta</h2>
        <div className="form-fila">
          <label>Usuario<input value={nuevo.usuario} onChange={(e) => setNuevo({ ...nuevo, usuario: e.target.value.toLowerCase() })} pattern="[a-z0-9._\-]{3,32}" title="3 a 32 caracteres: a-z, 0-9, punto, guion" autoCapitalize="none" required /></label>
          <label>Nombre visible<input value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} maxLength={80} required /></label>
          <label>
            Rol
            <select value={nuevo.rol} onChange={(e) => setNuevo({ ...nuevo, rol: e.target.value })}>
              <option value="employee">Trabajador</option>
              <option value="admin">Administrador</option>
            </select>
          </label>
          <label>Contraseña inicial<input type="text" value={nuevo.contrasena} onChange={(e) => setNuevo({ ...nuevo, contrasena: e.target.value })} minLength={8} maxLength={72} autoComplete="new-password" required /></label>
          <button className="btn" disabled={enviando}>{enviando ? "Creando…" : "Crear cuenta"}</button>
        </div>
        <p className="etiqueta" style={{ margin: 0 }}>No hay registro público: solo el administrador crea cuentas. El usuario no se puede cambiar después.</p>
      </form>
      {aviso && <p className={`aviso ${aviso.tipo}`} role="status">{aviso.texto}</p>}
      {llegada && (
        <div className="regl-fondo" role="presentation" onClick={(e) => e.target === e.currentTarget && !llegada.enviando && setLlegada(null)}>
          <form className="regl-ventana pila" style={{ gap: "0.8rem" }} role="dialog" aria-modal="true" aria-labelledby="llegada-titulo" onSubmit={guardarLlegada}>
            <h2 id="llegada-titulo" style={{ margin: 0 }}>Asignar llegada</h2>
            <p style={{ margin: 0 }}>Registra la llegada de <b>{llegada.p.display_name}</b> de un día que no marcó. Cuenta igual que una marca: si pasó su hora de entrada{llegada.p.entry_time ? ` (${llegada.p.entry_time.slice(0, 5)})` : ""}, descuenta créditos de tolerancia.</p>
            <label>Día<input type="date" value={llegada.fecha} max={fechaClaveLima(new Date())} onChange={(e) => setLlegada({ ...llegada, fecha: e.target.value })} required /></label>
            <label>Hora de llegada<input type="time" value={llegada.hora} onChange={(e) => setLlegada({ ...llegada, hora: e.target.value })} required /></label>
            <p className="etiqueta" style={{ margin: 0 }}>Se le enviará un aviso a su campanita.</p>
            <button className="btn" disabled={llegada.enviando || !llegada.fecha || !llegada.hora}>{llegada.enviando ? "Registrando…" : "Registrar llegada"}</button>
            <button type="button" className="btn sec" onClick={() => setLlegada(null)} disabled={llegada.enviando}>Cancelar</button>
          </form>
        </div>
      )}
      <div className="tabla-wrap">
        <table>
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Entrada</th><th>Llegada</th><th>Usa</th><th>Avisos</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            {lista.length === 0 && <tr><td colSpan={9} className="vacio">Sin cuentas.</td></tr>}
            {lista.map((p) => (
              <tr key={p.id} style={p.active ? undefined : { opacity: 0.6 }}>
                <td>{p.display_name}</td>
                <td className="mono">{p.username}</td>
                <td><span className="icono-col" title={p.role === "admin" ? "Administrador" : "Trabajador"} aria-label={p.role === "admin" ? "Administrador" : "Trabajador"}>{p.role === "admin" ? "🛡️" : "👷"}</span></td>
                <td>
                  {p.role === "employee" ? (
                    <button className={`btn chico ${p.entry_time ? "sec" : ""}`} onClick={() => cambiarEntrada(p)} disabled={!p.active} title="Cambiar hora de entrada">
                      {p.entry_time ? `🕗 ${p.entry_time.slice(0, 5)}` : "Poner hora"}
                    </button>
                  ) : "—"}
                </td>
                <td>
                  {p.role === "employee" ? (
                    <button className="btn sec chico" disabled={!p.active} title="Registrar la llegada de un día que no marcó"
                      onClick={() => setLlegada({ p, fecha: fechaClaveLima(new Date()), hora: p.entry_time?.slice(0, 5) ?? "", enviando: false })}>
                      Asignar
                    </button>
                  ) : "—"}
                </td>
                <td><ModoUso p={p} /></td>
                <td>{p.role !== "employee" ? "—" : p.avisos ? <span className="icono-col" title={`Le llegan avisos (${p.avisos} dispositivo${p.avisos === 1 ? "" : "s"})`} aria-label="Avisos activos">🔔</span> : <span className="icono-col" title="No le llegan avisos" aria-label="Sin avisos">🔕</span>}</td>
                <td><span className={`punto-estado ${p.active ? "activo" : "baja"}`} title={p.active ? "Activo" : "De baja"} aria-label={p.active ? "Activo" : "De baja"} /></td>
                <td style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                  {p.role === "employee" && <button className="btn chico" onClick={() => reiniciarCreditos(p)} disabled={!p.active}>Restablecer créditos</button>}
                  <button className="btn sec chico" onClick={() => restablecer(p)} disabled={!p.active}>Restablecer contraseña</button>
                  <button className="btn sec chico" onClick={() => cambiarActivo(p)}>{p.active ? "Dar de baja" : "Reactivar"}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="leyenda" aria-label="Leyenda">
        <b>Leyenda</b>
        <span>🛡️ Administrador</span>
        <span>👷 Trabajador</span>
        <span><i className="punto-estado activo" /> Activo</span>
        <span><i className="punto-estado baja" /> De baja</span>
        <span>📲 Usa la app instalada</span>
        <span>🔗 Solo por enlace</span>
        <span>🔔 Le llegan avisos</span>
        <span>🔕 Sin avisos</span>
        <span className="etiqueta">Toca 📲 o 🔗 para ver la última vez que abrió la plataforma.</span>
      </div>
    </div>
  );
}
