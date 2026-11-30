"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type Message = { role: "user" | "assistant"; content: string; tools?: string[] };
type Config = { model: string; provider: "ollama"; reaTools: boolean; codingTools: boolean; codingRepo: string | null; authRequired: boolean };
type PendingChange = { approvalToken: string; repo: string; baseBranch: string; baseCommitSha: string; proposalBranch: string; message: string; summary: string; files: Array<{ path: string; bytes: number; before: string; content: string }> };

export default function Chat() {
  const [config, setConfig] = useState<Config | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tools, setTools] = useState<string[]>([]);
  const [pendingChange, setPendingChange] = useState<PendingChange | null>(null);
  const [commitBusy, setCommitBusy] = useState(false);
  const [commitNotice, setCommitNotice] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { fetch("/api/config").then(async (response) => { if (response.status === 401) { window.location.href = "/login"; return; } setConfig(await response.json()); }).catch(() => setError("Could not load configuration.")); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const content = input.trim();
    if (!content || busy) return;
    const next = [...messages, { role: "user" as const, content }];
    setMessages([...next, { role: "assistant", content: "" }]); setInput(""); setTools([]); setBusy(true); setError("");
    try {
      const response = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: next }) });
      if (!response.ok) throw new Error((await response.json()).error || "Chat request failed.");
      const reader = response.body?.getReader(); if (!reader) throw new Error("Chat stream unavailable.");
      const decoder = new TextDecoder(); let pending = "";
      while (true) {
        const { value, done } = await reader.read(); if (done) break;
        pending += decoder.decode(value, { stream: true }); const lines = pending.split("\n"); pending = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as { type: string; text?: string; name?: string; message?: string; ok?: boolean; approvalToken?: string; repo?: string; baseBranch?: string; baseCommitSha?: string; proposalBranch?: string; summary?: string; files?: PendingChange["files"] };
          if (event.type === "text") setMessages((current) => { const copy = [...current]; copy[copy.length - 1] = { ...copy[copy.length - 1], content: copy[copy.length - 1].content + (event.text || "") }; return copy; });
          if (event.type === "tool_start" && event.name) setTools((current) => [...current, event.name!]);
          if (event.type === "change_proposed" && event.approvalToken && event.repo && event.baseBranch && event.baseCommitSha && event.proposalBranch && event.message && event.summary && event.files) setPendingChange({ approvalToken: event.approvalToken, repo: event.repo, baseBranch: event.baseBranch, baseCommitSha: event.baseCommitSha, proposalBranch: event.proposalBranch, message: event.message, summary: event.summary, files: event.files });
          if (event.type === "error") setError(event.message || "The model returned an error.");
        }
      }
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setBusy(false); }
  }

  async function commitChange() {
    if (!pendingChange || commitBusy) return;
    setCommitBusy(true); setCommitNotice(""); setError("");
    try {
      const response = await fetch("/api/coding/commit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ approvalToken: pendingChange.approvalToken }) });
      const body = await response.json() as { error?: string; commit?: { sha: string; url: string; proposalBranch: string; prNumber: number }; deployment?: string };
      if (!response.ok || !body.commit) throw new Error(body.error || "Commit failed.");
      setCommitNotice(`Committed ${body.commit.sha.slice(0, 7)} to ${body.commit.proposalBranch} and opened pull request #${body.commit.prNumber}. ${body.deployment || ""}`);
      setPendingChange(null);
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setCommitBusy(false); }
  }

  if (!config) return <main className="app-shell"><div className="loading">Loading Astra…</div></main>;
  return <main className="app-shell"><header className="topbar"><div><p className="eyebrow">REA CHAT</p><h1>Astra workspace</h1></div><div className="status"><span className="dot" />{config.model}<span className="divider">·</span>{config.reaTools ? "REA tools on" : "REA tools off"}<span className="divider">·</span>{config.codingTools ? "GitHub coding on" : "GitHub coding off"}</div></header><section className="notice"><strong>Ollama-only.</strong> Astra can inspect authorized software with REA tools. {config.codingTools ? <>GitHub coding is enabled for <code>{config.codingRepo}</code>; every write creates a review branch and requires your approval.</> : "GitHub coding is read-only until a repository credential is configured."}</section><section className="chat-panel"><div className="messages">{messages.length === 0 && <div className="empty"><h2>What are we building?</h2><p>Ask Astra to inspect an artifact, draft a change, or prepare a rebuild plan.</p></div>}{messages.map((message, index) => <article className={`message ${message.role}`} key={index}><div className="role">{message.role === "user" ? "You" : "Astra"}</div><div className="content">{message.role === "assistant" ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content || (busy && index === messages.length - 1 ? "Thinking…" : "")}</ReactMarkdown> : message.content}</div></article>)}{tools.length > 0 && <p className="tool-line">Using: {tools.join(", ")}</p>}{pendingChange && <section className="change-card" aria-live="polite"><div className="role">Proposed GitHub change</div><h2>{pendingChange.message}</h2><p>{pendingChange.summary}</p><p className="status">{pendingChange.repo} · base {pendingChange.baseCommitSha.slice(0, 7)} · proposed branch {pendingChange.proposalBranch} · {pendingChange.files.length} file{pendingChange.files.length === 1 ? "" : "s"}</p>{pendingChange.files.map((file) => <details key={file.path}><summary>{file.path} ({file.bytes} bytes)</summary><p>Before</p><pre>{file.before}</pre><p>After</p><pre>{file.content}</pre></details>)}<div className="change-actions"><button type="button" onClick={commitChange} disabled={commitBusy}>{commitBusy ? "Opening PR…" : "Commit branch & open PR"}</button><button type="button" className="secondary" onClick={() => setPendingChange(null)} disabled={commitBusy}>Cancel</button></div></section>}{commitNotice && <p className="success panel-error">{commitNotice}</p>}<div ref={endRef} /></div><form className="composer" onSubmit={submit}><textarea value={input} onChange={(event) => setInput(event.target.value)} placeholder="Describe the code or rebuild task…" rows={3} disabled={busy} /><button type="submit" disabled={busy || !input.trim()}>{busy ? "Working…" : "Send"}</button></form>{error && <p className="error panel-error">{error}</p>}</section></main>;
}

