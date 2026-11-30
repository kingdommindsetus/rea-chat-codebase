import "server-only";
import { config } from "./config";
import { callCodingTool, codingTools, isCodingTool, type CodingTool } from "./coding";
import { callReaTool, getRea } from "./rea";
import { errorMessage, systemPrompt, type ChatTurn, type StreamEvent } from "./agent";

type ToolCall = { function: { name: string; arguments: Record<string, unknown> | string } };
type Message = { role: "system" | "user" | "assistant" | "tool"; content: string; tool_calls?: ToolCall[]; tool_name?: string };
type Chunk = { message?: { content?: string; tool_calls?: ToolCall[] }; done?: boolean; done_reason?: string; prompt_eval_count?: number; eval_count?: number; error?: string };

function shouldLoadRea(history: ChatTurn[]): boolean {
  const latest = history.at(-1)?.content.toLowerCase() || "";
  return /\b(inspect|analy[sz]e|reverse engineer|web page|canvas|artifact|bundle|reconstruct|source code|codebase|build)\b/.test(latest);
}

async function* request(messages: Message[], tools: unknown[], signal: AbortSignal): AsyncGenerator<Chunk> {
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
        yield parsed;
      }
    }
    if (pending.trim()) yield JSON.parse(pending) as Chunk;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}

export async function* runOllamaChat(history: ChatTurn[], signal: AbortSignal): AsyncGenerator<StreamEvent> {
  let tools: CodingTool[] = codingTools();
  if (config.rea.enabled && shouldLoadRea(history)) {
    try {
      const rea = await getRea();
      tools = [
        ...tools,
        ...(rea?.tools || []).map((tool) => ({ type: "function" as const, function: { name: tool.name, description: tool.description || "", parameters: tool.inputSchema } })),
      ];
    } catch (error) {
      yield { type: "notice", message: `REA tools are unavailable (${errorMessage(error)}). Answering without them.` };
    }
  }

  const messages: Message[] = [{ role: "system", content: systemPrompt(Boolean(config.rea.enabled && tools.some((tool) => !tool.function.name.startsWith("coding_"))), config.coding.enabled) }, ...history];
  let inputTokens = 0;
  let outputTokens = 0;
  for (let round = 0; round < config.rea.maxToolRounds; round += 1) {
    const chunks: Chunk[] = [];
    for await (const chunk of request(messages, tools, signal)) {
      chunks.push(chunk);
      if (chunk.error) throw new Error(chunk.error);
      if (chunk.message?.content) yield { type: "text", text: chunk.message.content };
    }
    const assistantText = chunks.map((chunk) => chunk.message?.content || "").join("");
    const toolCalls = chunks.flatMap((chunk) => chunk.message?.tool_calls || []);
    inputTokens += chunks.at(-1)?.prompt_eval_count || 0;
    outputTokens += chunks.at(-1)?.eval_count || 0;
    messages.push({ role: "assistant", content: assistantText, tool_calls: toolCalls.length ? toolCalls : undefined });
    if (!toolCalls.length) {
      yield { type: "done", stopReason: chunks.at(-1)?.done_reason || "stop", usage: { input: inputTokens, output: outputTokens } };
      return;
    }
    for (const [index, call] of toolCalls.entries()) {
      const name = call.function.name;
      const input = typeof call.function.arguments === "string" ? JSON.parse(call.function.arguments) as Record<string, unknown> : call.function.arguments;
      const id = `${name}-${round}-${index}`;
      yield { type: "tool_start", id, name, input };
      try {
        const output = isCodingTool(name) ? await callCodingTool(name, input) : await callReaTool(name, input);
        const preview = JSON.stringify(output).slice(0, 4000);
        messages.push({ role: "tool", tool_name: name, content: preview });
        if (isCodingTool(name) && typeof output === "object" && output && "status" in output && (output as { status?: unknown }).status === "awaiting_approval") {
          const pending = output as unknown as { approvalToken: string; repo: string; baseBranch: string; baseCommitSha: string; proposalBranch: string; message: string; summary: string; files: Array<{ path: string; bytes: number; before: string; content: string }> };
          yield { type: "change_proposed", approvalToken: pending.approvalToken, repo: pending.repo, baseBranch: pending.baseBranch, baseCommitSha: pending.baseCommitSha, proposalBranch: pending.proposalBranch, message: pending.message, summary: pending.summary, files: pending.files };
        }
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

