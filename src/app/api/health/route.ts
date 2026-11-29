import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ok: true, provider: config.provider, anthropicKey: Boolean(process.env.ANTHROPIC_API_KEY) });
}
