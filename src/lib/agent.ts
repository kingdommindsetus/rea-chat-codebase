import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config";
import { runOllamaChat } from "./ollama";
import { callReaTool, getRea } from "./rea";

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "tool_start"; id: string; name: string; input: unknown }
  | { type: "tool_end"; id: string; name: string; ok: boolean; preview: string }
  | { type: "notice"; message: string }
  | { type: "error"; message: string }
  | { type: "done"; stopReason: string | null; usage: { input: number; output: number } };

const BASE_PROMPT = `You are the assistant inside REA Web, a chat app built on REA ("Reverse Engineer Anything").
Be concise, accurate and practical. Format answers with Markdown; use fenced code blocks with a language tag for code.
If you are unsure, say so instead of guessing.`;

const REA_PROMPT = `You can call REA tools to analyze binaries, JavaScript/Electron apps, web bundles, Android packages and other artifacts on the server.
When the user uploads a file, its server path appears in their message; pass that path to the REA tools.
Before deep analysis, briefly say what you will inspect. Base claims on tool evidence and cite the relevant addresses, symbols or files.
Only analyze software the user is authorized to inspect.`;

let client: Anthropic | null = null;

export function systemPrompt(toolsOn: boolean): string {
  const base = config.¶»§q«^