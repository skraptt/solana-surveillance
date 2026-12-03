import { describe, expect, it } from "vitest";

import type { TopHolder } from "@/lib/coingecko/types";
import { holderTrend, holdersSignal, isPoolAccount } from "@/lib/signals/holders";

import { holdersInput } from "./load";

const holder = (rank: number, pct: string, label: string | null = null): TopHolder => ({
  rank,
  address: `H${rank}`,
  label,
  amount: "1",
  percentage: pct,
  value: "1",
});
const day = (n: number) => new Date(Date.UTC(2026, 10, 1 + n)).toISOString();

describe("holders logic", () => {
  it("excludes pool accounts from concentration", () => {
    expect(isPoolAccount(holder(1, "80", "LP"))).toBe(true);
    expect(isPoolAccount(holder(1, "80", "Raydium Pool"))).toBe(true);
    expect(isPoolAccount(holder(1, "80", "Binance"))).toBe(false);
    const s = holdersSignal({ info: null, topHolders: [holder(1, "80", "LP"), holder(2, "5"), holder(3, "5")], holdersChart: null, sources: [] });
    expect(s.status === "ok" && s.metrics[0].value).toBe("10.00");
  });
  it("measures the 7-day change and needs 6+ days of history", () => {
    expect(holderTrend([[day(0), 100], [day(3), 90]])).toBeNull();
    const t = holderTrend([[day(0), 200], [day(3), 100], [day(10), 80]])!;
    expect(t.fromCount).toBe(100); // latest point at or before 7 days ago
    expect(t.change).toBeCloseTo(-0.2, 12);
  });
  it("raises on a 20% holder decline even with low concentration", () => {
    const s = holdersSignal({ info: null, topHolders: [holder(1, "1")], holdersChart: [[day(0), 100], [day(7), 80]], sources: [] });
    expect(s.status === "ok" && s.score).toBeCloseTo(1, 12);
  });
  it("is unavailable, not zero, with no holder data", () => {
    expect(holdersSignal({ info: null, topHolders: null, holdersChart: null, sources: [] }).status).toBe("unavailable");
  });
});

describe("holders on real data", () => {
  it("QTC: the 82% top account is the pool, so concentration outside pools is 9%", () => {
    const s = holdersSignal(holdersInput("suspicious-qtc"));
    if (s.status !== "ok") throw new Error(s.reason);
    expect(s.metrics.find((m) => m.label.startsWith("Supply held by liquidity pool"))?.value).toBe("82.26");
    expect(s.metrics[0].value).toBe("8.99");
    expect(s.triggered).toBe(false);
  });
  it("JUP: two unlabeled wallets of ~24.7% each make supply concentrated", () => {
    const s = holdersSignal(holdersInput("jup"));
    if (s.status !== "ok") throw new Error(s.reason);
    expect(s.metrics[0].value).toBe("64.64");
    expect(s.triggered).toBe(true);
  });
  it("new tokens say there is not enough history instead of scoring a trend", () => {
    const s = holdersSignal(holdersInput("pumpfun-mars"));
    expect(s.status === "ok" && s.summary).toContain("not yet enough holder history");
  });
});
