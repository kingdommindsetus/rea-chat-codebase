import { z } from "zod";
import { isAuthenticated } from "@/lib/auth";
import { openChangeApproval } from "@/lib/approval";
import { config } from "@/lib/config";
import { commitGithubProposal } from "@/lib/github";
import { createHash } from "node:crypto";
import { sessionBinding } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ approvalToken: z.string().min(1).max(600_000) });

export async function POST(request: Request) {
  if (!(await isAuthenticated())) return Response.json({ error: "Please sign in." }, { status: 401 });
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return Response.json({ error: "Origin not allowed." }, { status: 403 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid coding approval." }, { status: 400 });
  try {
    const approval = openChangeApproval(parsed.data.approvalToken);
    const currentSession = await sessionBinding();
    if (!config.coding.enabled || approval.repo !== config.coding.repo || approval.baseBranch !== config.coding.branch || approval.sessionBinding !== createHash("sha256").update(currentSession).digest("hex")) return Response.json({ error: "Coding approval does not match the signed-in session or configured repository." }, { status: 409 });
    const result = await commitGithubProposal(approval.files, approval.message, approval.baseCommitSha, approval.originalFileShas, approval.proposalBranch, approval.summary);
    return Response.json({ ok: true, commit: result, deployment: "A pull request was opened. Vercel deployment status must be checked separately; production is not changed until the pull request is merged." });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Commit failed." }, { status: 409 });
  }
}

