import { isRole } from "./roles";
import type { Role } from "./types";

/**
 * Demo session: an HMAC-SHA256 signed cookie carrying only the selected role.
 * Works in both the Edge (middleware) and Node runtimes via Web Crypto.
 * In production with Supabase configured, roles come from the `profiles`
 * table protected by Row Level Security (see supabase/migrations).
 */
export const SESSION_COOKIE = "regisync_session";

const enc = new TextEncoder();

function secret() {
  return process.env.SESSION_SECRET || "regisync-dev-only-secret-change-me";
}

async function key() {
  return crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function b64url(buf: ArrayBuffer) {
  let s = "";
  new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function signSession(role: Role) {
  const payload = `${role}.${Date.now()}`;
  const sig = await crypto.subtle.sign("HMAC", await key(), enc.encode(payload));
  return `${payload}.${b64url(sig)}`;
}

export async function verifySession(value: string | undefined): Promise<Role | null> {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [role, ts, sig] = parts;
  if (!isRole(role)) return null;
  const expected = b64url(await crypto.subtle.sign("HMAC", await key(), enc.encode(`${role}.${ts}`)));
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  // 12-hour session lifetime
  if (Date.now() - Number(ts) > 12 * 3600 * 1000) return null;
  return role;
}
