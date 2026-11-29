import "server-only";

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
const EFFORTS: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

function bool(v: string | undefined): boolean {
  return /^(1|true|yes|on)$/i.test(v?.trim() ?? "");
}

function int(v: string | undefined, fallback: number): number {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function splitArgs(v: string): string[] {
  const trimmed = v.trim();
  if (trimmed.startsWith("[")) {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed) && parsed.every((a) => typeof a === "string")) return parsed;
    throw new Error("REA_MCP_ARGS JSON must be an array of strings");
  }
  return trimmed.split(/\s+/).filter(Boolean);
}

const reaEnabled = bool(process.env.REA_TOOLS_ENABLED);
const effortEnv = process.env.CHAT_EFFORT?.trim() as Effort | undefined;

// "ollama" runs on a local model; "anthropic" uses Claude. Default: Claude when a key is set, else Ollama.
const providerEnv = process.env.CHAT_PROVIDER?.trim().toLowerCase();
const provider: "anthropic" | "ollama" =
  providerEnv === "ollama" || providerEnv === "anthropic"
    ? providerEnv
    : process.env.ANTHROPIC_API_KEY
      ? "anthropic"
      : "ollama";

export const config = {
  provider,
  model: process.env.CHAT_MODEL?.trim() || "claude-sonnet-5-5",
  ollama: {
    baseUrl: (process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434").replace(¶»§q«^