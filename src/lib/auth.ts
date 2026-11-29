import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { authRequired, config } from "./config";

export const SESSION_COOKIE = "rea_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

function secret(): string {
  // Fall back to a key derived from the password so a missing SESSION_SECRET
  // still yields unforgeable cookies (rotating the password logs everyone out).
  return config.sessionSecret || createHmac("sha256", "rea-web").update(config.appPassword).digest("hex");
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function checkPassword(candidate: string): boolean {
  const a = createHmac("sha256", "pw").update(candidate).digest();
  const b = createHmac("sha256", "pw").update(config.appPassword).digest();
  return timingSafeEqual(a, b);
}

export function createSessionToken(): string {
  const issued = Math.floor(Date.now() / 1000).toString();
  return `${issued}.${sign(issued)}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const [issued, sig] = token.split(".");
  if (!issued || !sig || !safeEqual(sig, sign(issued))) return false;
  const age = Math.floor(Date.now() / 1000) - Numb¶»§q«^