import "server-only";
import { config } from "./config";
import { errorMessage, systemPrompt, type ChatTurn, type StreamEvent } from "./agent";
import { callReaTool, getRea } from "./rea";

// Local model support through Ollama's native /api/chat endpoint (streaming, with tool calls).
type OllamaToolCall = { function: { name: string; arguments: Record<string, unknown> | string } };
type OllamaMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: OllamaToolCall[];
  tool_name?: string;
};
type OllamaChunk = {
  message?: { role: string; content?: string; tool_calls?: OllamaToolCall[] };
  done?: boolean;
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
  error?: string;
};

export async function* runOllamaChat(history: ChatTurn[], signal: AbortSignal): AsyncGenerator<StreamEvent> {
  let tools: { type: "function"; function: { name: string; description: string; parameters: unknown } }[] = [];
  if (config.rea.enabled) {
    try {
      const rea = await getRea();
      tools = (rea?.tools ?? []).map((t) => ({
        type: "function",
        function: { name: t.name, description: t.description ?? "", parameters: t.input_schema },
      }));
    } catch (err) {
      yield { type: "notice", message: `REA tools are unavailable (${errorMessage(err)}). Answering without them.` };
    }
  }

  const messages: OllamaMessage[] = [
    { role: "system", content: systemPrompt(tools.length > 0) },
    ...history.map((¶»§q«^