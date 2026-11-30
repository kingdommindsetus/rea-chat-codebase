import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { config } from "./config";

const COOKIE = "rea_session";
const secret = () => process.env.SESSION_SECRET || "development-only-session-secret";

function passwordToken(password: string): string {
  return createHmac("sha256", secret()).update(password).digest("hex");
}

function sessionSignature(nonce: string): string {
  return createHmac("sha256", secret()).update(`rea-session-v1:${nonce}`).digest("base64url");
}

function validSession(value: string | undefined): boolean {
  if (!value) return false;
  const [nonce, signature] = value.split(".");
  if (!nonce || !signature || nonce.length < 32 || signature.length < 32) return false;
  const actual = Buffer.from(sessionSignature(nonce));
  const expected = Buffer.from(signature);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function passwordMatches(password: string): boolean {
  const expected = process.env.APP_PASSWORD?.trim();
  if (!expected) return true;
  const actual = Buffer.from(passwordToken(password));
  const wanted = Buffer.from(passwordToken(expected));
  return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}

export async function isAuthenticated(): Promise<boolean> {
  if (!config.authRequired) return true;
  const jar = await cookies();
  return validSession(jar.get(COOKIE)?.value);
}

export async function sessionBinding(): Promise<string> {
  const jar = await cookies();
  const value = jar.get(COOKIE)?.value || "";
  return validSession(value) ? value : "";
}

export function sessionCookie() {
  const nonce = randomBytes(32).toString("base64url");
  return { name: COOKIE, value: `${nonce}.${sessionSignature(nonce)}` };
}

export function sessionCookieName(): string {
  return COOKIE;
}

