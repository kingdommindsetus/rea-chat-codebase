# REA Chat

Source-controlled REA Chat for Kingdom Mindset. The app uses the Astra team Ollama model and a focused REA MCP tool allowlist; Claude is not a production dependency or fallback.

## Local development

```powershell
npm ci
Copy-Item .env.example .env.local
npm run typecheck
npm run build
npm run dev
```

The Ollama endpoint and credentials belong in local/Vercel environment variables. Never commit them.

## Operating model

- REA tools inspect and reconstruct authorized software; they do not silently modify arbitrary code.
- Optional controlled GitHub coding mode can read the fixed repository and prepare bounded UI-file changes. The user must press `Commit branch & open PR`; the server never accepts arbitrary shell commands, deletes, control-plane changes, dependency changes, or force-pushes. Vercel may create a preview, while production changes only after the pull request is reviewed and merged.
- Elephant Goldfish is used by the coding agent for design, drafting, drift reports, and fresh review. See [`docs/EGM-INTEGRATION.md`](docs/EGM-INTEGRATION.md).
- Production can be rolled back to the previous Vercel deployment if a smoke test fails.

## Enabling GitHub coding mode

Set these only as Vercel environment variables:

- `GITHUB_TOKEN`: a fine-grained GitHub token limited to this repository with Contents read/write access.
- `GITHUB_REPO`: `kingdommindsetus/rea-chat-codebase`.
- `GITHUB_BRANCH`: `main`.
- `APPROVAL_SECRET`: a separate random secret used to sign short-lived approval payloads.

`APP_PASSWORD` and `SESSION_SECRET` must also be present. The app remains read-only when any required credential is absent. Never put credentials in source control, chat prompts, or client-side code.

