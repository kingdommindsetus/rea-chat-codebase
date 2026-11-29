# Elephant Goldfish integration

Elephant Goldfish (EGM) is a coding-agent workflow, not a runtime MCP tool. It gives the coding agent a durable design context and fresh Goldfish review passes. The live REA Chat app remains responsible for chat, authentication, Ollama calls, and REA tool execution.

## Repository contract

- `DESIGN.md` is the Elephant design document.
- `AGENTS.md` contains the repository operating constraints.
- Future EGM review reports belong in `docs/egm/` and must identify the reviewed commit.
- A substantive change is not complete until typecheck and build pass.

## Local agent setup

Install the official EGM skills in the coding-agent environment, then run the bootstrap/draft/review workflow against this repository. Do not copy secrets or production uploads into review context.

Official project: https://github.com/google/elephant-goldfish-model

