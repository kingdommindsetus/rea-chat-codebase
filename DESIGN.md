# REA Chat design contract

## Goal

Provide a small, reliable chat surface for the Astra team model with authenticated REA inspection tools and a source-controlled build path.

## Boundaries

The deployed web app may call the configured Ollama endpoint and the focused REA MCP server. It must not accept arbitrary shell commands, write user-controlled paths, expose secrets, or describe REA inspection as code modification.

## Delivery path

1. Change source in this repository.
2. Run typecheck, build, audit, and the authenticated chat smoke test.
3. Deploy through Vercel with a rollback target recorded.

## Open capability

The app now has a design for a controlled coding mode, behind a separate GitHub credential and explicit approval:

1. Astra can list and read files from the fixed repository.
2. Astra can prepare a proposed change as a bounded set of existing UI-file replacements.
3. The UI shows the before/after contents and requires an explicit `Commit branch & open PR` action.
4. The server binds the short-lived approval to a unique signed-in session, the reviewed `main` commit, original file SHAs, and a one-time proposal branch. Creating the unpredictable proposal branch is the durable atomic claim; replaying the approval is rejected when that ref already exists.
5. The server creates one review branch, one Git commit, and one pull request without force-pushing or changing `main`.
6. The existing Vercel Git connection may create a preview for the pull request; production remains unchanged until the pull request passes the repository's review and CI policy and is merged.

The coding mode must never accept arbitrary shell commands, delete files, write secrets, modify the control plane, touch CI/dependency files, force-push, or treat model output as authorization. Writable scope is limited to `src/app/page.tsx`, `src/app/globals.css`, and `src/components/Chat.tsx`. It is disabled until `APP_PASSWORD`, `SESSION_SECRET`, `APPROVAL_SECRET`, `GITHUB_TOKEN`, and the fixed repository settings are present in the deployment environment. If the GitHub connection is absent, Astra remains read-only and can still inspect, explain, and draft changes.

