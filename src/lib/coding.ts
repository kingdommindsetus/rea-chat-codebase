import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { sessionBinding } from "./auth";
import { config } from "./config";
import { captureGithubProposal, githubConfig, listGithubFiles, readGithubFile, validateFileChanges, type RepoFileChange } from "./github";
import { sealChangeApproval } from "./approval";

export type CodingTool = { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };

const tool = (name: string, description: string, parameters: Record<string, unknown>): CodingTool => ({ type: "function", function: { name, description, parameters } });

export function codingTools(): CodingTool[] {
  if (!config.coding.enabled) return [];
  return [
    tool("coding_get_repo_status", "Read the configured GitHub repository and branch status. Use before proposing a change.", { type: "object", properties: {}, additionalProperties: false }),
    tool("coding_list_files", "List source-controlled files in the configured GitHub repository. Use this to locate relevant code before reading it.", { type: "object", properties: {}, additionalProperties: false }),
    tool("coding_read_file", "Read one allowlisted text file from the configured GitHub repository.", { type: "object", properties: { path: { type: "string", description: "Repository-relative file path" } }, required: ["path"], additionalProperties: false }),
    tool("coding_propose_change", "Prepare a bounded change for explicit human approval. Never use this unless the user explicitly asks Astra to edit, fix, rebuild, commit, or deploy code. This tool creates no GitHub branch or commit.", {
      type: "object",
      properties: {
        message: { type: "string", description: "Short commit message" },
        summary: { type: "string", description: "Plain-English explanation of what will change and why" },
        files: { type: "array", maxItems: 8, items: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"], additionalProperties: false } },
      },
      required: ["message", "summary", "files"],
      additionalProperties: false,
    }),
  ];
}

const Change = z.object({
  message: z.string().trim().min(5).max(140),
  summary: z.string().trim().min(1).max(3000),
  files: z.array(z.object({ path: z.string(), content: z.string() })).min(1).max(8),
});

export type PendingChangeResult = {
  status: "awaiting_approval";
  approvalToken: string;
  repo: string;
  baseBranch: string;
  baseCommitSha: string;
  proposalBranch: string;
  message: string;
  summary: string;
  files: Array<{ path: string; bytes: number; before: string; content: string }>;
};

export function isCodingTool(name: string): boolean {
  return name.startsWith("coding_");
}

export async function callCodingTool(name: string, input: Record<string, unknown>): Promise<unknown> {
  if (!config.coding.enabled) throw new Error("GitHub coding mode is not configured");
  const github = githubConfig();
  if (name === "coding_get_repo_status") return { configured: true, repo: github.repo, branch: github.branch, writeMode: "approval_required", deployment: "A pull request may receive a Vercel preview; production requires merge" };
  if (name === "coding_list_files") return listGithubFiles();
  if (name === "coding_read_file") {
    const parsed = z.object({ path: z.string().min(1).max(300) }).parse(input);
    return readGithubFile(parsed.path);
  }
  if (name === "coding_propose_change") {
    const parsed = Change.parse(input);
    const files = validateFileChanges(parsed.files as RepoFileChange[]);
    const currentSession = await sessionBinding();
    if (!currentSession) throw new Error("A signed-in session is required for coding approvals");
    const snapshot = await captureGithubProposal(files);
    const proposalBranch = `astra/${parsed.message.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "change"}-${randomBytes(4).toString("hex")}`;
    const originalFileShas = Object.fromEntries(snapshot.files.map((file) => [file.path, file.sha]));
    const approvalToken = sealChangeApproval({ sessionBinding: createHash("sha256").update(currentSession).digest("hex"), repo: github.repo, baseBranch: github.branch, baseCommitSha: snapshot.baseCommitSha, proposalBranch, originalFileShas, message: parsed.message, summary: parsed.summary, files });
    return {
      status: "awaiting_approval",
      approvalToken,
      repo: github.repo,
      baseBranch: github.branch,
      baseCommitSha: snapshot.baseCommitSha,
      proposalBranch,
      message: parsed.message,
      summary: parsed.summary,
      files: files.map((file) => ({ path: file.path, bytes: Buffer.byteLength(file.content, "utf8"), before: snapshot.files.find((current) => current.path === file.path)?.content || "", content: file.content })),
    } satisfies PendingChangeResult;
  }
  throw new Error(`Unknown coding tool: ${name}`);
}

