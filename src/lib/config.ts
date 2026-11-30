import "server-only";

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

function bool(value: string | undefined): boolean {
  return /^(1|true|yes|on)$/i.test(value?.trim() ?? "");
}

function int(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function splitArgs(value: string): string[] {
  const trimmed = value.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) return parsed;
    throw new Error("REA_MCP_ARGS JSON must be an array of strings");
  }
  return trimmed.split(/\s+/).filter(Boolean);
}

const providerEnv = process.env.CHAT_PROVIDER?.trim().toLowerCase();
if (providerEnv && providerEnv !== "ollama") {
  throw new Error("This build is Ollama-only; set CHAT_PROVIDER=ollama.");
}

const model = process.env.OLLAMA_MODEL?.trim() || process.env.CHAT_MODEL?.trim() || "qwen3:4b";
const codingRepo = "kingdommindsetus/rea-chat-codebase";
const codingBranch = "main";

export const config = {
  provider: "ollama" as const,
  model,
  ollama: {
    baseUrl: (process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434").replace(/\/$/, ""),
    model,
    numCtx: int(process.env.OLLAMA_NUM_CTX, 4096),
    timeoutMs: int(process.env.OLLAMA_TIMEOUT_MS, 60_000),
  },
  rea: {
    enabled: bool(process.env.REA_TOOLS_ENABLED),
    command: process.env.REA_MCP_COMMAND?.trim() || "npx",
    args: splitArgs(process.env.REA_MCP_ARGS || "-y rea-agents@6.8.0 mcp"),
    allowlist: (process.env.REA_TOOLS || "").split(/\s+/).filter(Boolean),
    toolTimeoutMs: int(process.env.REA_TOOL_TIMEOUT_MS, 15_000),
    maxToolRounds: int(process.env.REA_MAX_TOOL_ROUNDS, 2),
  },
  coding: {
    enabled: Boolean(process.env.GITHUB_TOKEN?.trim() && process.env.APP_PASSWORD?.trim() && process.env.SESSION_SECRET?.trim() && process.env.APPROVAL_SECRET?.trim() && process.env.GITHUB_REPO?.trim() === codingRepo && (process.env.GITHUB_BRANCH?.trim() || "main") === codingBranch),
    repo: codingRepo,
    branch: codingBranch,
  },
  authRequired: Boolean(process.env.APP_PASSWORD?.trim()),
  maxMessages: int(process.env.CHAT_MAX_MESSAGES, 40),
  maxMessageChars: int(process.env.CHAT_MAX_MESSAGE_CHARS, 12000),
  maxUploadBytes: int(process.env.MAX_UPLOAD_BYTES, 25 * 1024 * 1024),
  rateLimitPerMinute: int(process.env.RATE_LIMIT_PER_MINUTE, 20),
};

export function activeModelLabel(): string {
  return `Astra · ${config.model}`;
}

