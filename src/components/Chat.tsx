"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type ToolCall = { id: string; name: string; input: unknown; status: "running" | "ok" | "error"; preview?: string };
type UIMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  tools?: ToolCall[];
  notices?: string[];
  error?: string;
};
type Conversation = { id: string; title: string; messages: UIMessage[]; updatedAt: number };
type ServerConfig = { model: string; provider: "anthropic" | "ollama"; reaTools: boolean; uploads: boolean; maxUploadMb: number; authRequired: boolean };
type Attachment = { name: string; path: string; size: number };

const STORAGE_KEY = "rea-chat:conversations:v1";
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Conversation[]) : [];
  } catch {
    return [];
  }
}

function saveConversations(list: Conversation[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 100)));
  } catch {
    /* storage full or blocked: history just isn't kept */
  }
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const SUGGESTIONS_R¶»§q«^