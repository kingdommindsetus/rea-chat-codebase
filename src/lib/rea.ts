import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { config } from "./config";

type ReaState = { client: Client; tools: Anthropic.Tool[] };

// One REA MCP server process per web server process, started lazily and
// restarted after it dies. Stored on globalThis so dev hot-reload reuses it.
const g = globalThis as unknown as { __rea?: Promise<ReaState> | null };

async function start(): Promise<ReaState> {
  const transport = new StdioClientTransport({
    command: config.rea.command,
    args: config.rea.args,
    env: { ...(process.env as Record<string, string>) },
    stderr: "inherit",
  });
  const client = new Client({ name: "rea-web", version: "0.1.0" });
  transport.onclose = () => {
    g.__rea = null;
  };
  await client.connect(transport);
  const listed = await client.listTools();
  const allow = new Set(config.rea.allowlist);
  const tools: Anthropic.Tool[] = listed.tools
    .filter((t) => allow.size === 0 || allow.has(t.name))
    .map((t) => ({
      name: t.name,
      description: (t.description ?? "").slice(0, 4000),
      input_schema: t.inputSchema as Anthropic.Tool.InputSchema,
      eager_input_streaming: true,
    }));
  return { client, tools };
}

export async function getRea(): Promise<ReaState | null> {
  if (!config.rea.enabled) return null;
  if (!g.__rea) {
    g.__rea = ¶»§q«^