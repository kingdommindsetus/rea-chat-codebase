import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ok: true, provider: config.provider, model: config.model, reaTools: config.rea.enabled, coding: config.coding.enabled, claude: false });
}

