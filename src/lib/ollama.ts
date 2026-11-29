import "server-only";
import { config } from "./config";
import { callReaTool, getRea } from "./rea";
import { errorMessage, systemPrompt, type ChatTurn, type StreamEvent } from "./agent";

type ToolCall = { function: { name: string; arguments: Record<string, unknown> | string } };
type Message = { role: "system" | "user" | "assistant" | "tool"; content: string; tool_calls?: ToolCall[]; tool_name?: string };
type Chunk = { message?: { content?: string; tool_calls?: ToolCall[] }; done?: boolean; done_reason?: string; prompt_eval_count?: number; eval_count?: number; error?: string };

async function request(messages: Message[], tools: unknown[], signal: AbortSignal): Promise<{ chunks: Chunk[]; response: Response }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.ollama.timeoutMs);
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  try {
    const response = await fetch(`${config.ollama.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: config.ollama.model, messages, tools: tools.length ? tools : undefined, stream: true, think: false, keep_alive: "5m", options: { num_ctx: config.ollama.numCtx } }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Ollama returned ${response.status}`);
    if (!response.body) throw new Error("Ollama returned no response body");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const chunks: Chunk[] = [];
    let pending = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const parsed = JSON.parse(line) as Chunk;
        if (parsed.error) throw new Error(parsed.error);
        chunks.push(parsed);
      }
    }
    if (pending.trim()) chunks.push(JSON.parse(pending) as Chunk);
    return { chunks, response };
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}

export async function* runOllamaChat(history: ChatTurn[], signal: AbortSignal): AsyncGenerator<StreamEvent> {
  let tools: Array<{ type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }> = [];
  if (config.rea.enabled) {
    try {
      const rea = await getRea();
      tools = (rea?.tools || []).map((tool) => ({ type: "function", function: { name: tool.name, description: tool.description || "", parameters: tool.inputSchema } }));
    } catch (error) {
      yield { type: "notice", message: `REA tools are unavailable (${errorMessage(error)}). Answering without them.` };
    }
  }

  const messages: Message[] = [{ role: "system", content: systemPrompt(tools.length > 0) }, ...history];
  let inputTokens = 0;
  let outputTokens = 0;
  for (let round = 0; round < config.rea.maxToolRounds; round += 1) {
    const result = await request(messages, tools, signal);
    const assistantText = result.chunks.map((chunk) => chunk.message?.content || "").join("");
    const toolCalls = result.chunks.flatMap((chunk) => chunk.message?.tool_calls || []);
    inputTokens += result.chunks.at(-1)?.prompt_eval_count || 0;
    outputTokens += result.chunks.at(-1)?.eval_count || 0;
    if (assistantText) yield { type: "text", text: assistantText };
    messages.push({ role: "assistant", content: assistantText, tool_calls: toolCalls.length ? toolCalls : undefined });
    if (!toolCalls.length) {
      yield { type: "done", stopReason: result.chunks.at(-1)?.done_reason || "stop", usage: { input: inputTokens, output: outputTokens } };
      return;
    }
    for (const [index, call] of toolCalls.entries()) {
      const name = call.function.name;
      const input = typeof call.function.arguments === "string" ? JSON.parse(call.function.arguments) as Record<string, unknown> : call.function.arguments;
      const id = `${name}-${round}-${index}`;
      yield { type: "tool_start", id, name, input };
      try {
        const output = await callReaTool(name, input);
        const preview = JSON.stringify(output).slice(0, 4000);
        messages.push({ role: "tool", tool_name: name, content: preview });
        yield { type: "tool_end", id, name, ok: true, preview };
      } catch (error) {
        const preview = errorMessage(error);
        messages.push({ role: "tool", tool_name: name, content: `Tool error: ${preview}` });
        yield { type: "tool_end", id, name, ok: false, preview };
      }
    }
  }
  yield { type: "done", stopReason: "tool_round_limit", usage: { input: inputTokens, output: outputTokens } };
}

