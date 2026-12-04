// Fixed-window request limiter keyed by client (IP). Pure apart from its own map; framework-free so
// it is unit-testable. State lives in memory, so on a serverless host each instance counts on its own:
// it slows down one heavy client, and the daily credit budget (coingecko/budget.ts) caps the total.

export interface RateLimiterOptions {
  limit: number;
  windowMs: number;
  /** Map size above which expired windows are dropped (then the oldest, if still too big). */
  maxKeys?: number;
}

export type RateLimitResult = { ok: true; remaining: number } | { ok: false; retryAfterSeconds: number };

export interface RateLimiter {
  hit(key: string, nowMs: number): RateLimitResult;
}

export function createRateLimiter({ limit, windowMs, maxKeys = 10_000 }: RateLimiterOptions): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();

  function prune(nowMs: number) {
    for (const [k, w] of windows) if (nowMs - w.start >= windowMs) windows.delete(k);
    while (windows.size >= maxKeys) {
      const oldest = windows.keys().next().value;
      if (oldest === undefined) break;
      windows.delete(oldest);
    }
  }

  return {
    hit(key, nowMs) {
      let w = windows.get(key);
      if (!w || nowMs - w.start >= windowMs) {
        if (!w && windows.size >= maxKeys) prune(nowMs);
        windows.delete(key); // re-insert so map order follows window start
        w = { start: nowMs, count: 0 };
        windows.set(key, w);
      }
      if (w.count >= limit) {
        return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((w.start + windowMs - nowMs) / 1000)) };
      }
      w.count += 1;
      return { ok: true, remaining: limit - w.count };
    },
  };
}
