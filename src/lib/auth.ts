import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { config } from "./config";

const COOKIE = "rea_session";
const secret = () => process.env.SESSION_SECRET || "development-only-session-secret";

function tokenFor(password: string): string {
  return createHmac("sha256", secret()).update(password).digest("hex");
}

export function passwordMatches(password: string): boolean {
  const expected = process.env.APP_PASSWORD?.trim();
  if (!expected) return true;
  const actual = Buffer.from(tokenFor(password));
  const wanted = Buffer.from(tokenFor(expected));
  return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}

export async function isAuthenticated(): Promise<boolean> {
  if (!config.authRequired) return true;
  const jar = await cookies();
  return jar.get(COOKIE)?.value === tokenFor(process.env.APP_PASSWORD || "");
}

export function sessionCookie() {
  return { name: COOKIE, value: tokenFor(process.env.APP_PASSWORD || "") };
}

export function sessionCookieName(): string {
  return COOKIE;
}

