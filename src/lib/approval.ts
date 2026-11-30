import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { RepoFileChange } from "./github";

export type ChangeApproval = {
  version: 1;
  expiresAt: number;
  sessionBinding: string;
  repo: string;
  baseBranch: string;
  baseCommitSha: string;
  proposalBranch: string;
  originalFileShas: Record<string, string>;
  message: string;
  summary: string;
  files: RepoFileChange[];
};

function key(): Buffer {
  const secret = process.env.APPROVAL_SECRET?.trim();
  if (!secret) throw new Error("APPROVAL_SECRET is required for coding approvals");
  return createHash("sha256").update(secret).digest();
}

export function sealChangeApproval(value: Omit<ChangeApproval, "version" | "expiresAt">): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const payload: ChangeApproval = { ...value, version: 1, expiresAt: Date.now() + 15 * 60 * 1000 };
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${ciphertext.toString("base64url")}`;
}

export function openChangeApproval(token: string): ChangeApproval {
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") throw new Error("Invalid or expired coding approval");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(parts[1], "base64url"));
    decipher.setAuthTag(Buffer.from(parts[2], "base64url"));
    const plaintext = Buffer.concat([decipher.update(Buffer.from(parts[3], "base64url")), decipher.final()]).toString("utf8");
    const value = JSON.parse(plaintext) as ChangeApproval;
    if (value.version !== 1 || !Number.isFinite(value.expiresAt) || value.expiresAt < Date.now()) throw new Error("Coding approval expired");
    return value;
  } catch {
    throw new Error("Invalid or expired coding approval");
  }
}

