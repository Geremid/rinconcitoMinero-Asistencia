import "server-only";
import { supabaseService } from "@/lib/supabase/server";

/*
 * Avisos Web Push (RFC 8030, cifrado aes128gcm de RFC 8291 y VAPID de RFC 8292)
 * hechos solo con WebCrypto, para que funcionen en Cloudflare Workers.
 */

const enc = new TextEncoder();
const b64u = {
  aBytes(s: string): Uint8Array<ArrayBuffer> {
    const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
    return Uint8Array.from(b, (c) => c.charCodeAt(0));
  },
  deBytes(u: Uint8Array): string {
    let s = "";
    u.forEach((c) => (s += String.fromCharCode(c)));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
};
const unir = (...partes: Uint8Array<ArrayBuffer>[]) => {
  const out = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) { out.set(p, i); i += p.length; }
  return out;
};
async function hmac(clave: Uint8Array<ArrayBuffer>, datos: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const k = await crypto.subtle.importKey("raw", clave, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, datos));
}

/** Cifra el contenido para una suscripción (aes128gcm, un solo registro). */
export async function cifrar(texto: string, p256dh: string, auth: string): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublica = b64u.aBytes(p256dh);
  const secreto = b64u.aBytes(auth);
  const efimera = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPublica = new Uint8Array((await crypto.subtle.exportKey("raw", efimera.publicKey)) as ArrayBuffer);
  const uaClave = await crypto.subtle.importKey("raw", uaPublica, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const compartido = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaClave }, efimera.privateKey, 256));

  const prkClave = await hmac(secreto, compartido);
  const ikm = await hmac(prkClave, unir(enc.encode("WebPush: info\0"), uaPublica, asPublica, new Uint8Array([1])));
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(sal, ikm);
  const cek = (await hmac(prk, unir(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, unir(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);

  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, unir(enc.encode(texto), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 0x10, 0]); // 4096
  return unir(sal, rs, new Uint8Array([asPublica.length]), asPublica, cifrado);
}

/** Firma VAPID (JWT ES256) para el servicio de avisos del celular. */
export async function vapid(endpoint: string, publica: string, privada: string): Promise<string> {
  const pub = b64u.aBytes(publica);
  const clave = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", d: privada, x: b64u.deBytes(pub.slice(1, 33)), y: b64u.deBytes(pub.slice(33, 65)), ext: true },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const cab = b64u.deBytes(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const sub = process.env.APP_ORIGIN || "https://rinconcito-minero-asistencia.geremid.workers.dev";
  const carga = b64u.deBytes(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub })));
  const firma = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, clave, enc.encode(`${cab}.${carga}`)));
  return `vapid t=${cab}.${carga}.${b64u.deBytes(firma)}, k=${publica}`;
}

export interface Aviso { titulo: string; cuerpo: string; url?: string }

/**
 * Envía el aviso a los celulares de esas personas (null = a todos los trabajadores activos).
 * Nunca falla: si no hay llaves o un envío no llega, solo se omite. Devuelve cuántos llegaron.
 */
export async function enviarAviso(personas: string[] | null, aviso: Aviso): Promise<number> {
  const publica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privada = process.env.VAPID_PRIVATE_KEY;
  if (!publica || !privada) return 0;
  const sb = supabaseService();
  let ids = personas;
  if (!ids) {
    const { data } = await sb.from("staff").select("id").eq("role", "employee").eq("active", true);
    ids = (data ?? []).map((p) => p.id);
  }
  if (!ids.length) return 0;
  const { data: subs } = await sb.from("push_subscriptions").select("endpoint,p256dh,auth").in("staff_id", ids);
  const texto = JSON.stringify({ titulo: aviso.titulo, cuerpo: aviso.cuerpo.replace(/\s+/g, " ").slice(0, 160), url: aviso.url ?? "/" });
  const resultados = await Promise.allSettled(
    (subs ?? []).map(async (s) => {
      const r = await fetch(s.endpoint, {
        method: "POST",
        headers: {
          Authorization: await vapid(s.endpoint, publica, privada),
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          TTL: String(3 * 24 * 3600),
          Urgency: "high",
        },
        body: await cifrar(texto, s.p256dh, s.auth),
      });
      if (r.status === 404 || r.status === 410) {
        // El celular ya no acepta avisos (desinstaló o quitó el permiso).
        await sb.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        return false;
      }
      if (r.ok) await sb.from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).eq("endpoint", s.endpoint);
      else console.error("push_fallido", r.status);
      return r.ok;
    }),
  );
  return resultados.filter((r) => r.status === "fulfilled" && r.value).length;
}
