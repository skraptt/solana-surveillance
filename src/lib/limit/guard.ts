import "server-only";

import { createRateLimiter, type RateLimiter } from "./rateLimit";

// Per-client limit on the entry points that spend CoinGecko credits: token, wallet and screener pages,
// and /api/scan, /api/cluster, /api/holdings. Cached responses still count as a request here.
export const REQUEST_LIMIT = { limit: 30, windowMinutes: 10 } as const;

// Next.js loads pages and route handlers as separate module instances; keep one limiter per process.
const shared = globalThis as typeof globalThis & { __ltsRequestLimiter?: RateLimiter };
const limiter = (shared.__ltsRequestLimiter ??= createRateLimiter({
  limit: REQUEST_LIMIT.limit,
  windowMs: REQUEST_LIMIT.windowMinutes * 60_000,
}));

/** Client IP as set by the host (Vercel sets x-real-ip and x-forwarded-for). */
export function clientKey(h: Headers): string {
  return h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export interface Limited {
  retryAfterSeconds: number;
  message: string;
}

/** Null when the request may go ahead; otherwise why not and for how long. */
export function checkRequestLimit(h: Headers): Limited | null {
  const r = limiter.hit(clientKey(h), Date.now());
  if (r.ok) return null;
  const minutes = Math.ceil(r.retryAfterSeconds / 60);
  return {
    retryAfterSeconds: r.retryAfterSeconds,
    message: `Too many scans from your connection: this public demo allows ${REQUEST_LIMIT.limit} per ${REQUEST_LIMIT.windowMinutes} minutes to protect its CoinGecko credits. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`,
  };
}

// On-chain checks cost no CoinGecko credits but do hit the Solana RPC: a looser, separate limit.
export const VERIFY_LIMIT = { limit: 60, windowMinutes: 10 } as const;
const shared2 = globalThis as typeof globalThis & { __ltsVerifyLimiter?: RateLimiter };
const verifyLimiter = (shared2.__ltsVerifyLimiter ??= createRateLimiter({ limit: VERIFY_LIMIT.limit, windowMs: VERIFY_LIMIT.windowMinutes * 60_000 }));

export function checkVerifyLimit(h: Headers): Limited | null {
  const r = verifyLimiter.hit(clientKey(h), Date.now());
  if (r.ok) return null;
  const minutes = Math.ceil(r.retryAfterSeconds / 60);
  return {
    retryAfterSeconds: r.retryAfterSeconds,
    message: `Too many on-chain checks from your connection: this public demo allows ${VERIFY_LIMIT.limit} per ${VERIFY_LIMIT.windowMinutes} minutes. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`,
  };
}

/** JSON 429 response for route handlers. */
export function limitedResponse(l: Limited): Response {
  return Response.json(
    { error: { kind: "request_limit", message: l.message } },
    { status: 429, headers: { "retry-after": String(l.retryAfterSeconds) } },
  );
}
