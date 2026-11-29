import { NextResponse } from "next/server";
import { passwordMatches, sessionCookie } from "@/lib/auth";
import { config } from "@/lib/config";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { password?: string } | null;
  if (!config.authRequired || passwordMatches(body?.password || "")) {
    const response = NextResponse.json({ ok: true });
    if (config.authRequired) response.cookies.set({ ...sessionCookie(), httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return response;
  }
  return NextResponse.json({ error: "Invalid password." }, { status: 401 });
}

