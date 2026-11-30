import { isAuthenticated } from "@/lib/auth";
import { activeModelLabel, config } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAuthenticated())) return Response.json({ error: "Please sign in." }, { status: 401 });
  return Response.json({ model: activeModelLabel(), provider: config.provider, reaTools: config.rea.enabled, codingTools: config.coding.enabled, codingRepo: config.coding.enabled ? config.coding.repo : null, uploads: config.rea.enabled, maxUploadMb: Math.round(config.maxUploadBytes / 1024 / 1024), authRequired: config.authRequired });
}

