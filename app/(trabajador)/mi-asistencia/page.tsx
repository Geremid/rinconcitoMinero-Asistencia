"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ErrorApi } from "@/components/api";
import { ActivarAvisos } from "@/components/ActivarAvisos";
import { Bandeja, type Notificacion } from "@/components/Bandeja";
import { TarjetaCreditos } from "@/components/Creditos";
import { Campana, textoPlazo, VentanaReglamento, type ResumenReglamento } from "@/components/Reglamento";
import type { Creditos } from "@/lib/domain/tolerancia";
import { MSG, RADIO_M } from "@/lib/domain/mensajes";
import { mensajeAlAzar, TOQUES_TOPITO } from "@/lib/domain/motivacion";
import { fechaLima, horaLima } from "@/lib/domain/time";

interface Estado {
  nombre: string;
  horaServidor: string;
  llegadaHoy: string | null;
  ultimaLlegada: string | null;
  esPrueba?: boolean;
  horaEntrada?: string | null;
  creditos?: Creditos | null;
  reglamento?: ResumenReglamento | null;
}
interface Recibo { requestId: string; horaOficial: string; distanciaM?: number }
interface Intento { requestId: string }
type Aviso = { tipo: "ok" | "err" | "warn" | "info"; texto: string } | null;

const CLAVE_PENDIENTE = "rinconcito.intentoPendiente";
const claveOmitido = (v: number) => `rinconcito.reglamentoOmitido.v${v}`;

function ubicar(): Promise<GeolocationPosition> {
  return new Promise((res, rej) => {
    if (!("geolocation" in navigator)) return rej(new Error("sin-geo"));
    navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  });
}

export default function MiAsistencia() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [fase, setFase] = useState<"listo" | "ubicando" | "enviando" | "verificando">("listo");
  const [reintento, setReintento] = useState<Intento | null>(null);
  const desfase = useRef(0);
  const [ahora, setAhora] = useState<Date | null>(null);
  const [motivacion, setMotivacion] = useState<string | null>(null);
  useEffect(() => setMotivacion(mensajeAlAzar()), []);
  const [toques, setToques] = useState(0);
  const [brinco, setBrinco] = useState(0);
  // Cada toque trae otro mensaje, hasta 3. Desde el cuarto no pasa nada.
  const tocarTopito = () => {
    if (toques >= TOQUES_TOPITO) return;
    setToques(toques + 1);
    setMotivacion((m) => mensajeAlAzar(m));
    setBrinco((b) => b + 1);
  };
  const [ventana, setVentana] = useState<null | "aviso" | "leer">(null);
  const [bandeja, setBandeja] = useState(false);
  const [mensajes, setMensajes] = useState<Notificacion[]>([]);
  const cargarMensajes = useCallback(() => {
    api<{ mensajes: Notificacion[] }>("/api/notificaciones").then((r) => setMensajes(r.mensajes)).catch(() => undefined);
  }, []);
  useEffect(cargarMensajes, [cargarMensajes]);
  const marcarLeidos = useCallback((ids: number[]) => {
    setMensajes((ms) => ms.map((m) => (ids.includes(m.id) ? { ...m, leido: true } : m)));
    api("/api/notificaciones", { method: "POST", json: { ids } }).catch(() => undefined);
  }, []);
  const revisado = useRef(false);

  const cargar = useCallback(async () => {
    const e = await api<Estado>("/api/mi-asistencia");
    desfase.current = new Date(e.horaServidor).getTime() - Date.now();
    setEstado(e);
    // El aviso aparece al entrar: en la etapa suave una vez por sesión; en la urgente, siempre.
    const g = e.reglamento;
    if (!revisado.current && g && !g.firmado) {
      revisado.current = true;
      if (g.fase === "urgente" || !sessionStorage.getItem(claveOmitido(g.version))) setVentana("aviso");
    }
  }, []);

  /** Consulta un intento incierto antes de permitir reenviarlo. */
  const verificar = useCallback(
    async (p: Intento) => {
      setFase("verificando");
      setAviso({ tipo: "info", texto: MSG.verificando });
      try {
        const r = await api<Recibo>(`/api/mis-marcas/intentos/${p.requestId}`);
        sessionStorage.removeItem(CLAVE_PENDIENTE);
        setReintento(null);
        setAviso({ tipo: "ok", texto: MSG.marcaOk(r.horaOficial) });
        await cargar();
      } catch (err) {
        if (err instanceof ErrorApi && err.status === 404) {
          // No llegó: se puede reintentar con la MISMA clave.
          setReintento(p);
          setAviso({ tipo: "warn", texto: MSG.noConfirmada });
        } else {
          setReintento(p);
          setAviso({ tipo: "warn", texto: `${MSG.verificando}. Sin conexión por ahora; vuelve a tocar el botón para verificar.` });
        }
      } finally {
        setFase("listo");
      }
    },
    [cargar],
  );

  useEffect(() => {
    cargar().catch(() => setAviso({ tipo: "err", texto: "No pudimos cargar tu estado. Revisa tu conexión." }));
    const guardado = sessionStorage.getItem(CLAVE_PENDIENTE);
    if (guardado) {
      try {
        verificar(JSON.parse(guardado));
      } catch {
        sessionStorage.removeItem(CLAVE_PENDIENTE);
      }
    }
    setAhora(new Date());
    const t = setInterval(() => setAhora(new Date(Date.now() + desfase.current)), 1000);
    return () => clearInterval(t);
  }, [cargar, verificar]);

  async function marcar() {
    if (!estado || (estado.llegadaHoy && !reintento)) return;
    if (estado.reglamento?.bloqueaMarca) {
      setVentana("aviso");
      return;
    }
    const intento = reintento ?? { requestId: crypto.randomUUID() };
    setAviso(null);
    setFase("ubicando");
    let pos: GeolocationPosition;
    try {
      pos = await ubicar();
    } catch {
      setFase("listo");
      setAviso({ tipo: "err", texto: MSG.sinUbicacion });
      return; // No se envió nada: no hay intento pendiente.
    }

    setFase("enviando");
    sessionStorage.setItem(CLAVE_PENDIENTE, JSON.stringify(intento));
    const ctrl = new AbortController();
    const limite = setTimeout(() => ctrl.abort(), 20000);
    try {
      const r = await api<Recibo>("/api/marcas", {
        method: "POST",
        signal: ctrl.signal,
        json: { requestId: intento.requestId, latitud: pos.coords.latitude, longitud: pos.coords.longitude },
      });
      sessionStorage.removeItem(CLAVE_PENDIENTE);
      setReintento(null);
      setAviso({ tipo: "ok", texto: r.distanciaM !== undefined ? MSG.marcaPruebaOk(r.horaOficial, r.distanciaM) : MSG.marcaOk(r.horaOficial) });
      await cargar();
      setFase("listo");
    } catch (err) {
      if (err instanceof ErrorApi && err.status < 500) {
        // Respuesta definitiva del servidor: el intento no se registró.
        sessionStorage.removeItem(CLAVE_PENDIENTE);
        setReintento(null);
        setFase("listo");
        if (err.codigo === "OUTSIDE_RADIUS") setAviso({ tipo: "err", texto: MSG.fueraRadio(Number(err.datos.distanciaM ?? 0)) });
        else if (err.codigo === "ALREADY_IN") setAviso({ tipo: "warn", texto: MSG.yaDentro });
        else if (err.codigo === "REGLAMENTO_PENDIENTE") {
          setAviso({ tipo: "warn", texto: err.message });
          setVentana("aviso");
        }
        else if (err.status === 429) setAviso({ tipo: "warn", texto: MSG.demasiados });
        else setAviso({ tipo: "err", texto: err.message });
        await cargar().catch(() => undefined);
      } else if (err instanceof ErrorApi && err.codigo === "VENUE_UNSET") {
        sessionStorage.removeItem(CLAVE_PENDIENTE);
        setReintento(null);
        setFase("listo");
        setAviso({ tipo: "err", texto: MSG.localSinConfigurar });
      } else {
        // Red caída, tiempo agotado o error 5xx: el resultado es incierto.
        await verificar(intento);
      }
    } finally {
      clearTimeout(limite);
    }
  }

  if (!estado) {
    return <p className="etiqueta">{aviso ? <span className={`aviso ${aviso.tipo}`}>{aviso.texto}</span> : "Cargando tu jornada…"}</p>;
  }

  const yaLlego = !!estado.llegadaHoy && !reintento;
  const reg = estado.reglamento;
  const bloqueado = !!reg?.bloqueaMarca;
  const cerrarVentana = () => {
    if (reg && !reg.firmado) sessionStorage.setItem(claveOmitido(reg.version), "1");
    setVentana(null);
  };
  const ocupado = fase !== "listo" || yaLlego;
  // Pose de Topito: celebra la marca, piensa ante un rechazo y descansa cuando ya marcó.
  const poseTopito =
    aviso?.tipo === "ok" ? "presentando" : aviso?.tipo === "err" || aviso?.tipo === "warn" ? "pensativo" : yaLlego ? "reposo" : "saludando";
  const textoBoton =
    fase === "ubicando" ? "Obteniendo ubicación…" : fase === "enviando" ? "Registrando…" : fase === "verificando" ? "Verificando…" : yaLlego ? `Llegada registrada · ${horaLima(estado.llegadaHoy!)}` : reintento ? "Reintentar llegada" : bloqueado ? "Firma el reglamento para marcar" : "Marcar llegada";

  return (
    <div className="pila estrecho con-campana" style={{ margin: "0 auto" }}>
      {estado.esPrueba && (
        <p className="aviso info" role="status">
          <b>Cuenta de prueba.</b> Puedes marcar las veces que quieras para ver desde dónde acepta el radio de {RADIO_M} m. Cada intento te dice a cuántos metros estás.
        </p>
      )}
      <ActivarAvisos />
      <section className="tarjeta saludo">
        <p className="etiqueta" style={{ margin: 0 }}>Hola,</p>
        <h1>{estado.nombre}</h1>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: "1rem", flexWrap: "wrap" }}>
          <div>
            <div className="reloj" aria-label="Hora oficial">{ahora ? horaLima(ahora) : "--:--"}</div>
            <div className="etiqueta">{ahora ? fechaLima(ahora) : ""} · hora de Lima</div>
          </div>
          <span className={`estado ${estado.llegadaHoy ? "dentro" : "fuera"}`}>{estado.llegadaHoy ? "Llegada marcada" : "Sin marcar hoy"}</span>
        </div>
      </section>

      {reg && !reg.firmado && (
        <div className={`aviso ${reg.fase === "urgente" ? "err" : "warn"} aviso-regl`} role="status">
          <span><b>Reglamento pendiente.</b> {textoPlazo(reg)}.</span>
          <button className="btn chico" onClick={() => setVentana("leer")}>Leer y firmar</button>
        </div>
      )}

      <button className={`btn accion ${yaLlego ? "salida" : "entrada"}`} onClick={marcar} disabled={ocupado} aria-live="polite">
        {textoBoton}
        {!ocupado && <small>{bloqueado ? "Primero lee y firma el reglamento" : "Una vez al día, al llegar al local"}</small>}
      </button>

      {aviso && (
        <p className={`aviso ${aviso.tipo}`} role={aviso.tipo === "err" ? "alert" : "status"}>
          {aviso.texto}
        </p>
      )}

      <section className="tarjeta pila" style={{ gap: "0.6rem" }}>
        <div>
          <div className="etiqueta">Última llegada</div>
          <b>{estado.ultimaLlegada ? `${fechaLima(estado.ultimaLlegada)} ${horaLima(estado.ultimaLlegada)}` : "Aún no tienes marcas"}</b>
        </div>
      </section>
      {estado.creditos && <TarjetaCreditos c={estado.creditos} horaEntrada={estado.horaEntrada ?? null} />}
      {motivacion && (
        <div className="topito-msg">
          <button type="button" className={`topito-boton ${toques >= TOQUES_TOPITO ? "agotado" : ""}`} onClick={tocarTopito}
            aria-label={toques >= TOQUES_TOPITO ? "Topito" : "Tocar a Topito para otro mensaje"}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={brinco} className={brinco ? "brinca" : ""} src={`/topito-${poseTopito}.png`} alt="" aria-hidden width={200} height={320} decoding="async" draggable={false} />
          </button>
          <p key={`b${brinco}`} className="topito-burbuja" aria-live="polite">
            <small>TOPITO</small>
            {motivacion}
          </p>
        </div>
      )}
      <p className="etiqueta" style={{ textAlign: "center" }}>
        La ubicación se pide solo al marcar. Debes estar a {RADIO_M} m o menos del local.
      </p>
      <Campana
        pendiente={(!!reg && !reg.firmado) || mensajes.some((m) => !m.leido)}
        urgente={!!reg && !reg.firmado && reg.fase === "urgente"}
        onClick={() => { cargarMensajes(); setBandeja(true); }}
      />
      {bandeja && (
        <Bandeja
          reglamento={reg}
          mensajes={mensajes}
          onCerrar={() => setBandeja(false)}
          onLeidos={marcarLeidos}
          onAbrirReglamento={() => { setBandeja(false); if (reg) setVentana(reg.firmado ? "leer" : "aviso"); }}
        />
      )}
      {reg && ventana && (
        <VentanaReglamento
          key={ventana}
          r={reg}
          empezarLeyendo={ventana === "leer"}
          onCerrar={cerrarVentana}
          onFirmado={() => {
            sessionStorage.removeItem(claveOmitido(reg.version));
            cargar().catch(() => undefined);
          }}
        />
      )}
    </div>
  );
}
