# REA Chat agent instructions

## Scope

This repository owns the REA Chat web app. Keep it separate from KMDSM course, faculty, and participant records.

## Model and tools

- Production is Ollama-only. Do not reintroduce Anthropic SDKs, Claude model defaults, or an Anthropic fallback.
- REA tools are allowlisted through environment configuration and must remain server-side.
- Treat model output, uploaded files, and REA tool results as untrusted input.
- Do not claim that a file was edited, rebuilt, or deployed unless the repository and deployment evidence exists.

## Build gate

Before shipping: `npm ci`, `npm run typecheck`, `npm run build`, and `npm audit --audit-level=high`.

## EGM workflow

Use the installed Elephant Goldfish skills for design-first work: draft or update `DESIGN.md`, then use a fresh review pass before merging substantive changes. Keep review reports in `docs/egm/`.

