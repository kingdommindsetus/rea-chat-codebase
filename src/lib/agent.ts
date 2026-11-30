import "server-only";
import { config } from "./config";
import { runOllamaChat } from "./ollama";

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "tool_start"; id: string; name: string; input: unknown }
  | { type: "tool_end"; id: string; name: string; ok: boolean; preview: string }
  | { type: "notice"; message: string }
  | { type: "change_proposed"; approvalToken: string; repo: string; baseBranch: string; baseCommitSha: string; proposalBranch: string; message: string; summary: string; files: Array<{ path: string; bytes: number; before: string; content: string }> }
  | { type: "error"; message: string }
  | { type: "done"; stopReason: string | null; usage: { input: number; output: number } };

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function systemPrompt(reaToolsOn: boolean, codingToolsOn: boolean): string {
  return [
    "You are Astra inside REA Chat, the Kingdom Mindset coding and reverse-engineering assistant.",
    "Be concise, accurate, and practical. Use Markdown and fenced code blocks with language tags.",
    "The production model is Ollama-only. Never claim to be Claude or to have used Claude.",
    "You may inspect authorized artifacts with REA tools when they are available.",
    "REA inspection tools can analyze and reconstruct; they do not grant permission to edit arbitrary files or deploy code.",
    "Only say that code was changed, rebuilt, or deployed when the coding agent has supplied repository or deployment evidence.",
    reaToolsOn ? "REA tools are enabled. Explain the inspection you are doing, then ground conclusions in tool output." : "REA tools are unavailable for this request.",
    codingToolsOn ? "GitHub coding tools are enabled. Read the repository before proposing a change. A proposed change is not committed until the human presses the explicit approval button in the workspace. Never claim a commit or deployment before that event." : "GitHub coding tools are unavailable; do not claim repository edits or deployments.",
  ].join("\n");
}

export async function* runChat(history: ChatTurn[], signal: AbortSignal): AsyncGenerator<StreamEvent> {
  if (config.provider !== "ollama") throw new Error("Unsupported provider configuration");
  yield* runOllamaChat(history, signal);
}

