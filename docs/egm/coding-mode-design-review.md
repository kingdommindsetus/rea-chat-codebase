# Controlled coding mode — prioritized design review

**Decision: BLOCKED. Do not enable GitHub coding mode in Vercel yet.**

Scope reviewed: `DESIGN.md`, `AGENTS.md`, the current coding-mode files under `src/`, `README.md`, `.env.example`, and `package.json`.

EGM limitation: this session exposes no native fresh-context subagent tool. An independent Goldfish review could not be performed. The findings below are a same-context repository audit, not an independent Goldfish result.

## P0 — security blockers

### 1. The approval is a bearer token, not a session-bound one-time approval

`src/lib/approval.ts:15-39` creates an encrypted token containing the entire change, but it has no actor, session, proposal ID, repository head, nonce/consumption record, or one-time-use check. `src/app/api/coding/commit/route.ts:12-21` accepts only that token after the optional shared-password check. `src/lib/auth.ts:21-24` treats every request as authenticated when `APP_PASSWORD` is unset.

Impact: a copied token can be replayed for 15 minutes, used from another session, or submitted directly without the UI. The UI button is therefore a client convention, not an authorization boundary.

Correction: require authentication and non-default secrets before enabling coding mode; create a server-side proposal record with a short-lived opaque ID; bind it to the authenticated session/actor, fixed repository, `main`, proposal hash, and expected head; require CSRF/origin protection; consume it atomically exactly once.

### 2. A stale proposal can be applied to newer `main`

The approval payload contains files but no proposal-time head or per-file source SHA (`src/lib/approval.ts:5-13`). `commitGithubFiles()` reads the current head when the button is pressed (`src/lib/github.ts:128-132`) and only checks for a race during its own short transaction (`src/lib/github.ts:145-147`). It does not verify that `main` is still the revision the user reviewed.

Impact: the approved text can be committed on top of unrelated changes made after the proposal, without the user seeing those changes.

Correction: capture `baseCommitSha` and each original blob SHA when proposing; reject approval if either the branch head or any target file changed. Keep the final ref update `force: false` and treat 409/422 as a conflict with no automatic retry.

### 3. The write allowlist can modify the control plane, CI, and dependencies

`src/lib/github.ts:43-50` allows all `src/**`, `package.json`, `package-lock.json`, configuration files, and `.github/workflows/**`. That includes the authentication, approval, GitHub, and commit routes themselves, as well as workflow files that can access repository/CI secrets. It also permits dependency and build-policy changes.

Correction: use an explicit safe-file allowlist; deny `.github/**`, auth/coding/GitHub/configuration files, package manifests, lockfiles, and deployment files unless a separate manual-review path is used. Reject new files, deletes, renames, symlinks, submodules, binary/NUL/invalid-UTF-8 content, oversized bodies, and secret-like content. Verify the target file exists and its original blob SHA matches the proposal.

### 4. Direct push to `main` has no defined release gate

The design promises one direct commit to `main` and then Vercel deployment (`DESIGN.md:19-25`). The implementation uses a configurable branch rather than enforcing `main` (`src/lib/config.ts:49-53`). Protected branches may require pull requests/status checks, while bypassing those protections would let an approved UI action put untested code into production. GitHub’s ref API supports non-force fast-forward updates, but that does not provide CI or review gating ([Git references](https://docs.github.com/en/rest/git/refs?apiVersion=2022-11-28), [protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)).

Correction: decide explicitly between a safer branch/PR flow and the requested direct-`main` flow. If direct `main` is mandatory, enforce the fixed repository/branch, document the branch-protection policy, run candidate checks before the ref update, and make the deployment a separately observed asynchronous state. Never treat a successful GitHub commit as a successful deployment.

## P1 — approval and operational gaps

- The UI shows replacement file contents but not an old/new diff, original hashes, target commit, protected-file warning, or test result (`src/components/Chat.tsx:45-60`). Show the exact diff and require a confirmation that names the fixed repository and `main`.
- The commit response says “Vercel will build” without a deployment ID or status (`src/app/api/coding/commit/route.ts:21-22`). Return the commit SHA, correlate the Vercel deployment by commit, and expose `pending`, `ready`, `error`, and `canceled`; Vercel Git pushes trigger builds but deployment success remains separate ([Vercel Git deployments](https://vercel.com/docs/git), [deployment checks](https://vercel.com/docs/deployment-checks)).
- `listGithubFiles()` passes a branch name where the Git tree API is defined around a tree SHA, truncates to 500 files without reporting truncation, and does not reject symlinks or binary content (`src/lib/github.ts:84-102`). Resolve ref → commit → tree, enforce response budgets, and fail closed on incomplete listings.
- There is no durable proposal/idempotency/audit record. A lost response after the ref update can cause a retry to create a duplicate commit. Record actor, proposal hash, base SHA, result SHA, and deployment status in durable storage.
- `DESIGN.md` lacks the API schema, state machine, alternatives, limits, rollback behavior, and test matrix required for implementation. The current package also has no test script (`package.json:7-11`).

## Minimum safe next actions

1. Amend `DESIGN.md` with the proposal schema, approval/session semantics, path policy, head-SHA race rule, direct-main/PR decision, deployment-status contract, and audit record.
2. Disable coding mode unless authentication, `APPROVAL_SECRET`, fixed repo/`main`, least-privilege GitHub credentials, and the safe-file policy all validate at startup.
3. Implement and test the proposal/approval transaction before allowing any production branch write.

Current verification: typecheck passed; a clean `next build` passed. No Git metadata was present in this checkout, so a reviewed commit SHA cannot be recorded as required by `docs/EGM-INTEGRATION.md:7-10`.

