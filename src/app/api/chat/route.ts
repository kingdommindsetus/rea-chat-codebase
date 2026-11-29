import { z } from "zod";
import { isAuthenticated } from "@/lib/auth";
import { config } from "@/lib/config";
import { runChat } from "@/lib/agent";
import { clientIp, rateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z.object({ messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(config.maxMessageChars) })).min(1).max(config.maxMessages) });

export async function POST(request: Request) {
  if (!(await isAuthenticated())) return Response.json({ error: "Please sign in." }, { status: 401 });
  const limit = rateLimit(`chat:${clientIp(request)}`, config.rateLimitPerMinute);
  if (!limit.ok) return Response.json({ error: `Too many messages. Try again in ${limit.retryAfter}s.` }, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid chat payload." }, { status: 400 });
  const history = parsed.data.messages.filter((message) => message.content.trim()).slice(-config.maxMessages);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of runChat(history, request.signal)) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      } catch (error) {
        controller.enqueue(encoder.encode(`${JSON.stringify({ type: "error", message: error instanceof Error ? error.message : String(error) })}\n`));
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive" } });
}

