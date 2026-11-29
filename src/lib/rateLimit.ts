import "server-only";

// Simple in-memory sliding window. Good for a single server instance; use a
// shared store (e.g. Redis) if you run several replicas.
const hits = new Map<string, number[]>();

export function rateLimit(key: string, perMinute: number): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  const windowStart = now - 60_000;
  const list = (hits.get(key) ?? []).filter((t) => t > windowStart);
  if (list.length >= perMinute) {
    hits.set(key, list);
    return { ok: false, retryAfter: Math.ceil((list[0] + 60_000 - now) / 1000) };
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 10_000) {
    for (const [k, v] of hits) if (!v.some((t) => t > windowStart)) hits.delete(k);
  }
  return { ok: true, retryAfter: 0 };
}

export function clientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local"
  );
}
