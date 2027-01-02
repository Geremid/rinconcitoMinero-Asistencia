import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ supabaseService: () => ({}) }));
const { cifrar, vapid } = await import("@/lib/push");

const b64u = (u: Uint8Array) => Buffer.from(u).toString("base64url");
const de = (s: string) => new Uint8Array(Buffer.from(s, "base64url"));
async function hmac(k: Uint8Array<ArrayBuffer>, d: Uint8Array<ArrayBuffer>) {
  const c = await crypto.subtle.importKey("raw", k, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", c, d));
}
const cat = (...p: Uint8Array[]) => Uint8Array.from(p.flatMap((x) => [...x]));
const t = (s: string) => new TextEncoder().encode(s);

describe("web push", () => {
  it("el celular puede descifrar el aviso (RFC 8291)", async () => {
    const ua = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    const uaPub = new Uint8Array((await crypto.subtle.exportKey("raw", ua.publicKey)) as ArrayBuffer);
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const msg = JSON.stringify({ titulo: "Hola", cuerpo: "Prueba ñandú" });
    const c = await cifrar(msg, b64u(uaPub), b64u(auth));

    const sal = c.slice(0, 16);
    const idlen = c[20];
    const asPub = c.slice(21, 21 + idlen);
    const datos = c.slice(21 + idlen);
    const asKey = await crypto.subtle.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
    const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, ua.privateKey, 256));
    const ikm = await hmac(await hmac(auth, ecdh), cat(t("WebPush: info\0"), uaPub, asPub, new Uint8Array([1])));
    const prk = await hmac(sal, ikm);
    const cek = (await hmac(prk, cat(t("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
    const nonce = (await hmac(prk, cat(t("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
    const k = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
    const plano = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, k, datos));
    expect(plano[plano.length - 1]).toBe(2);
    expect(new TextDecoder().decode(plano.slice(0, -1))).toBe(msg);
  });

  it("la firma VAPID es un JWT ES256 válido para el servicio", async () => {
    const par = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const pub = b64u(new Uint8Array((await crypto.subtle.exportKey("raw", par.publicKey)) as ArrayBuffer));
    const d = (await crypto.subtle.exportKey("jwk", par.privateKey)).d!;
    const h = await vapid("https://fcm.googleapis.com/fcm/send/abc", pub, d);
    const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h)!;
    expect(k).toBe(pub);
    const [cab, carga, firma] = jwt.split(".");
    expect(JSON.parse(Buffer.from(carga, "base64url").toString()).aud).toBe("https://fcm.googleapis.com");
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, par.publicKey, de(firma), t(`${cab}.${carga}`));
    expect(ok).toBe(true);
  });
});
