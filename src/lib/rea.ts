import "server-only";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { config } from "./config";

export type ReaTool = { name: string; description?: string; inputSchema: Record<string, unknown> };
type ReaState = { client: Client; tools: ReaTool[] };

const globalState = globalThis as typeof globalThis & { __reaState?: Promise<ReaState> | null };

async function start(): Promise<ReaState> {
  // Vercel functions do not provide the default npm home used by npx.
  // Keep the package cache in the writable temp volume so the MCP process can
  // bootstrap without requiring a persistent home directory or secrets.
  const runtimeEnv: Record<string, string> = process.env.VERCEL
    ? {
        HOME: "/tmp",
        NPM_CONFIG_CACHE: "/tmp/npm-cache",
        NPM_CONFIG_UPDATE_NOTIFIER: "false",
      }
    : {};
  const transport = new StdioClientTransport({
    command: config.rea.command,
    args: config.rea.args,
    env: { ...(process.env as Record<string, string>), ...runtimeEnv },
    stderr: "inherit",
  });
  const client = new Client({ name: "rea-chat", version: "0.2.0" });
  transport.onclose = () => { globalState.__reaState = null; };
  await client.connect(transport);
  const listed = await client.listTools();
  const allowed = new Set(config.rea.allowlist);
  const tools = (listed.tools as Array<{ name: string; description?: string; inputSchema?: Record<string, unknown> }>)
    .filter((tool) => allowed.size === 0 || allowed.has(tool.name))
    .map((tool) => ({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema || { type: "object" } }));
  return { client, tools };
}

export async function getRea(): Promise<ReaState | null> {
  if (!config.rea.enabled) return null;
  if (!globalState.__reaState) globalState.__reaState = start().catch((error) => { globalState.__reaState = null; throw error; });
  return globalState.__reaState;
}

export async function callReaTool(name: string, input: Record<string, unknown>): Promise<unknown> {
  const rea = await getRea();
  if (!rea || !rea.tools.some((tool) => tool.name === name)) throw new Error(`REA tool is not allowlisted: ${name}`);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      rea.client.callTool({ name, arguments: input }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`REA tool timed out after ${config.rea.toolTimeoutMs}ms`)), config.rea.toolTimeoutMs);
      }),
    ]);
  } catch (error) {
    // Drop a stuck client so the next request can start a clean MCP process.
    globalState.__reaState = null;
    void rea.client.close().catch(() => undefined);
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

