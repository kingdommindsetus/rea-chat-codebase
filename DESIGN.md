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

Persistent remote code editing/build execution is intentionally a separate workspace service. Until that service is configured, the chat can plan and inspect code, while the coding agent owns repository edits and rebuilds.

