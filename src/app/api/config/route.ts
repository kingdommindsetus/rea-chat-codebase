import { isAuthenticated } from "@/lib/auth";
import { activeModelLabel, authRequired, config } from "@/lib/config";

export const dynamic = "force-dynamic";

// Public, non-secret settings the UI needs.
export async function GET() {
  if (!(await isAuthenticated())) return Response.json({ error: "Please sign in." }, { status: 401 });
  return Response.json({
    model: activeModelLabel(),
    provider: config.provider,
    reaTools: config.rea.enabled,
    uploads: config.rea.enabled,
    maxUploadMb: Math.round(config.maxUploadBytes / 1024 / 1024),
    authRequired: authRequired(),
  });
}
