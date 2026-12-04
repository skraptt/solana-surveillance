import { describe, expect, it } from "vitest";

import { createRateLimiter } from "@/lib/limit/rateLimit";

describe("createRateLimiter", () => {
  it("allows up to the limit per key and window, then says when to retry", () => {
    const l = createRateLimiter({ limit: 2, windowMs: 60_000 });
    expect(l.hit("a", 0)).toEqual({ ok: true, remaining: 1 });
    expect(l.hit("a", 1_000)).toEqual({ ok: true, remaining: 0 });
    expect(l.hit("a", 10_000)).toEqual({ ok: false, retryAfterSeconds: 50 });
    expect(l.hit("b", 10_000)).toEqual({ ok: true, remaining: 1 });
  });

  it("opens a new window once the old one has passed", () => {
    const l = createRateLimiter({ limit: 1, windowMs: 60_000 });
    l.hit("a", 0);
    expect(l.hit("a", 59_999).ok).toBe(false);
    expect(l.hit("a", 60_000)).toEqual({ ok: true, remaining: 0 });
  });

  it("keeps its map bounded", () => {
    const l = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 3 });
    for (const k of ["a", "b", "c", "d"]) l.hit(k, 0);
    // "a" was dropped to make room, so it starts a fresh window.
    expect(l.hit("a", 1).ok).toBe(true);
  });
});
