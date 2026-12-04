import { describe, expect, it, vi } from "vitest";

import { createDailyBudget } from "@/lib/coingecko/budget";
import { DEFAULT_DAILY_CREDIT_BUDGET, dailyCreditBudget } from "@/lib/coingecko/budgetConfig";
import { createCgClient } from "@/lib/coingecko/core";

const at = (iso: string) => Date.parse(iso);

describe("createDailyBudget", () => {
  it("allows the limit per UTC day and resets at midnight UTC", () => {
    const b = createDailyBudget(2);
    expect(b.take(at("2026-12-04T10:00:00Z")).ok).toBe(true);
    expect(b.take(at("2026-12-04T11:00:00Z")).ok).toBe(true);
    expect(b.take(at("2026-12-04T23:59:59Z"))).toEqual({ ok: false, limit: 2, resetsAt: "2026-12-05T00:00:00.000Z" });
    expect(b.take(at("2026-12-05T00:00:00Z")).ok).toBe(true);
  });
});

describe("dailyCreditBudget", () => {
  it("takes a positive whole number and falls back to the default otherwise", () => {
    expect(dailyCreditBudget("1200")).toBe(1200);
    for (const raw of [undefined, "", "0", "-5", "1.5", "lots"]) expect(dailyCreditBudget(raw)).toBe(DEFAULT_DAILY_CREDIT_BUDGET);
  });
});

describe("createCgClient with a budget", () => {
  it("stops calling the API once the budget is used up, and cache hits do not count", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: 1 }), { status: 200 }));
    const t = at("2026-12-04T12:00:00Z");
    const c = createCgClient({ apiKey: "k", fetchImpl, now: () => t, budget: createDailyBudget(1) });
    expect(await c.get("/a", {}, { ttlSeconds: 60 })).toMatchObject({ ok: true, fromCache: false });
    expect(await c.get("/a", {}, { ttlSeconds: 60 })).toMatchObject({ ok: true, fromCache: true });
    const r = await c.get("/b");
    expect(r).toMatchObject({ ok: false, kind: "budget", status: null });
    expect(!r.ok && r.message).toContain("resets at 2026-12-05T00:00:00.000Z");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
