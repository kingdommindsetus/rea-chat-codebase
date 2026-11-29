"use client";

import { FormEvent, useState } from "react";

export default function LoginForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
    if (!response.ok) { setError((await response.json()).error || "Unable to sign in."); return; }
    window.location.href = "/";
  }
  return <main className="login-shell"><form className="login-card" onSubmit={submit}><p className="eyebrow">REA CHAT</p><h1>Sign in to Astra</h1><p>Private coding and reverse-engineering workspace.</p><input aria-label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" autoFocus /><button type="submit">Continue</button>{error && <p className="error">{error}</p>}</form></main>;
}

