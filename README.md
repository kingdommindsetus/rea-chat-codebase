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
- Code changes are made in this source-controlled repository, reviewed, and shipped through the CI build gate.
- Elephant Goldfish is used by the coding agent for design, drafting, drift reports, and fresh review. See [`docs/EGM-INTEGRATION.md`](docs/EGM-INTEGRATION.md).
- Production can be rolled back to the previous Vercel deployment if a smoke test fails.

