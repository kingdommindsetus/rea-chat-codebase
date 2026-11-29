import { z } from "zod";
import { isAuthenticated } from "@/lib/auth";
import { config } from "@/lib/config";
import { runChat } from "@/lib/agent";
import { clientIp, rateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(config.maxMessageChars),
      }),
    )
    .min(1)
    .max(config.maxMessages),
});

export async function POST(req: Request) {
  if (!(await isAuthenticated())) return Response.json({ error: "Please sign in." }, { status: 401 });
  if (config.provider === "anthropic" && !process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "ANTHROPIC_API_KEY is not set on the server." }, { status: 500 });
  }
  const limit = rateLimit(`chat:${clientIp(req)}`, config.rateLimitPerMinute);
  if (!limit.ok) {
    return Response.json(
      { error: `Too many messages. Try again in ${limit.retryAfter}s.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid chat payload." }, { status: 400 });

  // Drop empty turns and make sure the conversation starts with the user.
  const history = parsed.data.messages.filter((m) => m.content.trim().length > 0);
  while (history.l¶»§q«^