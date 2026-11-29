# REA Chat (web)

A production-ready chat web app for REA. It follows the standard three-part setup:

1. **Frontend** (`components/Chat.tsx`): chat window, message list, input box, streaming replies,
   Markdown and code rendering, saved conversations (in the browser), stop/retry, file attachments, mobile layout.
2. **Backend** (`app/api/*`, `lib/*`): Next.js API routes that hold the Anthropic API key, check the login,
   rate-limit requests, call Claude with streaming, and (optionally) run REA's MCP tools in a loop.
3. **Anthropic API**: `claude-sonnet-5-5` by default (change with `CHAT_MODEL`).

The browser never sees the API key. It only talks to `/api/chat`, which streams newline-delimited JSON events.

## Run it locally

```bash
cd web
cp .env.example .env.local      # then put your key in ANTHROPIC_API_KEY
npm install
npm run dev                     # http://localhost:3000
```

## Inside Astra on Windows (click to open)

The app lives at `Documents\OpenAstra\addons\rea-chat`. Double-click **`REA Chat.cmd`** there. The launcher
(`Launch-REAChat.ps1`) starts Ollama if needed, installs and builds the app the first time (a setup window
shows progress, a few minutes), runs it on http://127.0.0.1:4230 and opens it in its own Chrome/Edge app window.
It also puts a **REA Chat** shortcut with the Astra icon on your desktop. Later starts take a few seconds.

It uses your local `astra-main` model by default. Settings are in `.env.local` (made from `env.astra.txt`
on first start). ¶»§q«^