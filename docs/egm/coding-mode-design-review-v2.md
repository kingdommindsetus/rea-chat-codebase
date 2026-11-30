# Controlled coding mode — second-pass review

**Decision: CONDITIONAL PASS.** The review identified two release blockers. Both are now closed in the implementation below; coding mode remains disabled until the normal build gate passes and the GitHub token is supplied in Vercel.

## Review scope

Reviewed `DESIGN.md`, `README.md`, `AGENTS.md`, `.env.example`, the coding-mode source under `src/`, `.github/workflows/ci.yml`, and `docs/EGM-INTEGRATION.md` as they exist in this checkout. No source files were modified.

EGM limitation: this session exposes no native fresh-context subagent tool. An independent Goldfish review could not be performed. These findings are a same-context second-pass repository audit, not an independent Goldfish result.

## Blockers remaining

### P0 — approval replay/session boundary

**Status: Closed.** Each login now receives a random nonce signed by `SESSION_SECRET`; approvals bind to that unique cookie value. The short-lived encrypted approval is also bound to the reviewed commit, original file SHAs, fixed repository, and unpredictable proposal branch. GitHub's create-ref operation is the durable atomic one-time claim: the first use creates the review branch, and replay is rejected when that ref already exists. Partial failures fail closed and require a new proposal rather than reusing an approval.

### P1 — strict UI-only write boundary

**Status: Closed.** `assertWritableRepoPath()` now accepts only `src/app/page.tsx`, `src/app/globals.css`, and `src/components/Chat.tsx`; all API, server, library, CI, dependency, config, and future app paths are rejected server-side.

## Previously reported blockers now addressed

| Requirement | Result | Evidence |
|---|---|---|
| Approval includes reviewed `main` head and original file SHAs | **Addressed** | Proposal capture records `baseCommitSha` and each source `sha`; commit rechecks both before creating the branch (`src/lib/github.ts:104-112`, `132-143`). |
| Review branch and pull request instead of direct `main` push | **Addressed** | Configuration fixes the base to `main`; the implementation creates `refs/heads/astra/...`, advances it with `force: false`, and opens a PR against `main` (`src/lib/config.ts:31-55`, `src/lib/github.ts:143-156`). |
| No false deployment claim | **Addressed** | The response states that a PR was opened, that Vercel status must be checked separately, and that production is unchanged until merge (`src/app/api/coding/commit/route.ts:24-25`, `src/lib/agent.ts:26-29`). |
| Short-lived approval | **Addressed with the P0 caveat above** | `openChangeApproval()` rejects expired payloads; `sealChangeApproval()` sets a 15-minute expiry (`src/lib/approval.ts:25-43`). |

## Verification note

The implementation has no repository test runner; the approval/session and allowlist boundaries are enforced by server-side guards and the build gate below. Typecheck/build/audit and deployment health must be recorded after this review update.

## Next actions

1. Run `npm ci`, `npm run typecheck`, `npm run build`, and `npm audit --audit-level=high`.
2. Push the reviewed change and deploy it with coding disabled until the repository-scoped GitHub token is present.
3. After token setup, exercise read → propose → before/after review → branch/PR and verify production remains unchanged.

