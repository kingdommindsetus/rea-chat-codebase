import "server-only";

type GithubTreeEntry = { path?: string; type?: string };

export type RepoFileChange = { path: string; content: string };
export type RepoFileSnapshot = { path: string; content: string; sha: string };
export type GithubProposalSnapshot = { repo: string; baseBranch: string; baseCommitSha: string; files: RepoFileSnapshot[] };
export type GithubCommitResult = { sha: string; url: string; repo: string; baseBranch: string; proposalBranch: string; prUrl: string; prNumber: number; files: string[] };

const API = "https://api.github.com";
const FIXED_REPO = "kingdommindsetus/rea-chat-codebase";
const FIXED_BRANCH = "main";
const MAX_FILE_BYTES = 120_000;
const MAX_TOTAL_BYTES = 400_000;
const MAX_FILES = 8;

function setting(name: string): string { return process.env[name]?.trim() || ""; }

function repository(): string {
  const repo = setting("GITHUB_REPO");
  if (repo !== FIXED_REPO) throw new Error("GITHUB_REPO must be the fixed REA Chat repository");
  return repo;
}

export function githubConfig(): { repo: string; branch: string; configured: boolean } {
  const repo = setting("GITHUB_REPO");
  const branch = setting("GITHUB_BRANCH") || FIXED_BRANCH;
  return { repo, branch, configured: Boolean(setting("GITHUB_TOKEN") && repo === FIXED_REPO && branch === FIXED_BRANCH) };
}

function requireConfigured(): { repo: string; branch: string; token: string } {
  const token = setting("GITHUB_TOKEN");
  const { repo, branch, configured } = githubConfig();
  if (!token || !configured) throw new Error("GitHub coding mode is not configured");
  return { repo: repository(), branch, token };
}

function assertSafePathShape(raw: string): string {
  const path = raw.trim().replace(/\\/g, "/");
  if (!path || path.startsWith("/") || path.includes("\0") || path.split("/").some((part) => part === ".." || part === ".")) throw new Error(`Unsafe repository path: ${raw}`);
  if (path.startsWith(".env") && path !== ".env.example") throw new Error("Environment secrets cannot be edited");
  return path;
}

export function assertSafeRepoPath(raw: string): string {
  const path = assertSafePathShape(raw);
  const allowedExact = new Set(["AGENTS.md", "DESIGN.md", "README.md", ".env.example", "package.json", "package-lock.json", "next.config.ts", "next.config.js", "tsconfig.json"]);
  const allowedPrefix = ["src/", "docs/"];
  if (!allowedExact.has(path) && !allowedPrefix.some((prefix) => path.startsWith(prefix))) throw new Error(`Repository path is outside the read allowlist: ${path}`);
  return path;
}

export function assertWritableRepoPath(raw: string): string {
  const path = assertSafePathShape(raw);
  if (path.startsWith("src/app/api/") || path.startsWith("src/lib/") || path.startsWith(".github/") || path === "package.json" || path === "package-lock.json" || path === "next.config.ts" || path === "next.config.js" || path === "tsconfig.json" || path === "AGENTS.md" || path === "DESIGN.md") throw new Error(`Protected control-plane path cannot be changed by Astra: ${path}`);
  const allowedUiFiles = new Set(["src/app/page.tsx", "src/app/globals.css", "src/components/Chat.tsx"]);
  if (!allowedUiFiles.has(path)) throw new Error(`Writable coding paths are limited to the approved UI files: ${path}`);
  return path;
}

function encodePath(path: string): string { return path.split("/").map(encodeURIComponent).join("/"); }
function base64(value: string): string { return Buffer.from(value).toString("base64"); }
function containsSecretLikeContent(content: string): boolean { return content.includes("-----BEGIN ") || /(?:GITHUB_TOKEN|VERCEL_TOKEN|SESSION_SECRET|APP_PASSWORD|APPROVAL_SECRET)\s*[:=]/i.test(content); }

async function githubRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { token } = requireConfigured();
  const response = await fetch(`${API}${path}`, { ...init, headers: { accept: "application/vnd.github+json", authorization: `Bearer ${token}`, "x-github-api-version": "2022-11-28", ...(init.body ? { "content-type": "application/json" } : {}), ...(init.headers || {}) }, cache: "no-store" });
  const text = await response.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!response.ok) {
    const message = body && typeof body === "object" && "message" in body ? String((body as { message?: unknown }).message) : "GitHub request failed";
    throw new Error(`${message} (${response.status})`);
  }
  return body as T;
}

async function branchHead(repo: string, branch: string): Promise<string> {
  const ref = await githubRequest<{ object?: { sha?: string } }>(`/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`);
  if (!ref.object?.sha) throw new Error("GitHub did not return the branch head");
  return ref.object.sha;
}

export async function listGithubFiles(): Promise<{ repo: string; branch: string; baseCommitSha: string; files: string[] }> {
  const { repo, branch } = requireConfigured();
  const baseCommitSha = await branchHead(repo, branch);
  const commit = await githubRequest<{ tree?: { sha?: string } }>(`/repos/${repo}/git/commits/${baseCommitSha}`);
  if (!commit.tree?.sha) throw new Error("GitHub did not return the repository tree");
  const data = await githubRequest<{ tree?: GithubTreeEntry[]; truncated?: boolean }>(`/repos/${repo}/git/trees/${commit.tree.sha}?recursive=1`);
  if (data.truncated) throw new Error("GitHub returned an incomplete file listing; inspect a narrower path");
  const files = (data.tree || []).filter((entry) => entry.type === "blob" && entry.path).map((entry) => entry.path as string).filter((path) => { try { assertSafeRepoPath(path); return true; } catch { return false; } }).slice(0, 500);
  return { repo, branch, baseCommitSha, files };
}

export async function readGithubFile(rawPath: string): Promise<{ repo: string; branch: string; path: string; content: string; sha: string }> {
  const { repo, branch } = requireConfigured();
  const path = assertSafeRepoPath(rawPath);
  const data = await githubRequest<{ content?: string; encoding?: string; sha?: string }>(`/repos/${repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(branch)}`);
  if (data.encoding !== "base64" || !data.content || !data.sha) throw new Error(`GitHub did not return a text file for ${path}`);
  const content = Buffer.from(data.content.replace(/\s/g, ""), "base64").toString("utf8");
  if (content.includes("\0") || Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) throw new Error(`File is not a supported text file: ${path}`);
  return { repo, branch, path, content, sha: data.sha };
}

export async function captureGithubProposal(files: RepoFileChange[]): Promise<GithubProposalSnapshot> {
  const { repo, branch } = requireConfigured();
  const changes = validateFileChanges(files);
  const baseCommitSha = await branchHead(repo, branch);
  const snapshots = await Promise.all(changes.map(async (change) => {
    const current = await readGithubFile(change.path);
    return { path: current.path, content: current.content, sha: current.sha };
  }));
  return { repo, baseBranch: branch, baseCommitSha, files: snapshots };
}

export function validateFileChanges(files: RepoFileChange[]): RepoFileChange[] {
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_FILES) throw new Error(`A coding change must contain 1-${MAX_FILES} files`);
  const seen = new Set<string>();
  let total = 0;
  return files.map((file) => {
    const path = assertWritableRepoPath(file.path);
    if (seen.has(path)) throw new Error(`Duplicate repository path: ${path}`);
    seen.add(path);
    if (typeof file.content !== "string" || file.content.includes("\0") || containsSecretLikeContent(file.content)) throw new Error(`File content is not allowed: ${path}`);
    const bytes = Buffer.byteLength(file.content, "utf8");
    if (bytes > MAX_FILE_BYTES) throw new Error(`File is too large: ${path}`);
    total += bytes;
    if (total > MAX_TOTAL_BYTES) throw new Error("The proposed change is too large");
    return { path, content: file.content };
  });
}

export async function commitGithubProposal(files: RepoFileChange[], message: string, baseCommitSha: string, originalFileShas: Record<string, string>, proposalBranch: string, summary: string): Promise<GithubCommitResult> {
  const { repo, branch } = requireConfigured();
  const changes = validateFileChanges(files);
  if (!/^astra\/[a-z0-9-]{8,80}$/.test(proposalBranch)) throw new Error("Invalid proposal branch");
  const commitMessage = message.trim().replace(/[\r\n]+/g, " ").slice(0, 140);
  if (commitMessage.length < 5) throw new Error("Commit message is too short");
  if (await branchHead(repo, branch) !== baseCommitSha) throw new Error("The repository changed after this proposal was prepared. Read the files again and retry.");
  const baseCommit = await githubRequest<{ tree?: { sha?: string } }>(`/repos/${repo}/git/commits/${baseCommitSha}`);
  if (!baseCommit.tree?.sha) throw new Error("GitHub did not return the base tree");
  const originals = await Promise.all(changes.map((change) => readGithubFile(change.path)));
  for (const original of originals) if (original.sha !== originalFileShas[original.path]) throw new Error(`The reviewed file changed: ${original.path}`);
  // The review branch is also the durable, atomic one-time claim for this approval.
  // A replay cannot recreate the ref after the first successful claim.
  try {
    await githubRequest(`/repos/${repo}/git/refs`, { method: "POST", body: JSON.stringify({ ref: `refs/heads/${proposalBranch}`, sha: baseCommitSha }) });
  } catch (error) {
    if (String(error).includes("422") || String(error).toLowerCase().includes("reference already exists")) throw new Error("This coding approval has already been used or claimed");
    throw error;
  }
  const blobs = await Promise.all(changes.map(async (change) => {
    const blob = await githubRequest<{ sha?: string }>(`/repos/${repo}/git/blobs`, { method: "POST", body: JSON.stringify({ content: base64(change.content), encoding: "base64" }) });
    if (!blob.sha) throw new Error(`GitHub did not create a blob for ${change.path}`);
    return { path: change.path, mode: "100644", type: "blob", sha: blob.sha };
  }));
  const tree = await githubRequest<{ sha?: string }>(`/repos/${repo}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree: blobs }) });
  if (!tree.sha) throw new Error("GitHub did not create a tree");
  const commit = await githubRequest<{ sha?: string }>(`/repos/${repo}/git/commits`, { method: "POST", body: JSON.stringify({ message: commitMessage, tree: tree.sha, parents: [baseCommitSha] }) });
  if (!commit.sha) throw new Error("GitHub did not create a commit");
  await githubRequest(`/repos/${repo}/git/refs/heads/${encodeURIComponent(proposalBranch)}`, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }) });
  const pr = await githubRequest<{ html_url?: string; number?: number }>(`/repos/${repo}/pulls`, { method: "POST", body: JSON.stringify({ title: commitMessage, head: proposalBranch, base: branch, body: `${summary}\n\nPrepared by Astra REA Chat. Base commit: ${baseCommitSha}.` }) });
  if (!pr.html_url || !pr.number) throw new Error("GitHub did not create the pull request");
  return { sha: commit.sha, url: `https://github.com/${repo}/commit/${commit.sha}`, repo, baseBranch: branch, proposalBranch, prUrl: pr.html_url, prNumber: pr.number, files: changes.map((change) => change.path) };
}

