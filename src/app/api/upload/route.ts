import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { isAuthenticated } from "@/lib/auth";
import { config } from "@/lib/config";
import { clientIp, rateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeName(name: string): string {
  const base = path.basename(name).replace(/[^A-Za-z0-9._-]/g, "_").replace(/^\.+/, "");
  return base.slice(0, 120) || "upload.bin";
}

// Stores a file so REA tools can analyze it; returns the server path.
export async function POST(req: Request) {
  if (!(await isAuthenticated())) return Response.json({ error: "Please sign in." }, { status: 401 });
  if (!config.rea.enabled) return Response.json({ error: "Uploads need REA tools enabled." }, { status: 400 });
  if (!rateLimit(`upload:${clientIp(req)}`, 10).ok) {
    return Response.json({ error: "Too many uploads. Wait a minute." }, { status: 429 });
  }
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > config.maxUploadBytes + 1024 * 1024) {
    return Response.json({ error: "File is too large." }, { status: 413 });
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file received." }, { status: 400 });
  if (file.size > config.maxUploadBytes) return Response.json({ error: "File is too large." }, { status: 413 }¶»§q«^