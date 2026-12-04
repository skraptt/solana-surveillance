import { describe, expect, it } from "vitest";

import type { TopHolder } from "@/lib/coingecko/types";
import { holderTrend, holdersSignal, isPoolAccount, isTrading } from "@/lib/signals/holders";

import { holdersInput } from "./load";

const holder = (rank: number, pct: string, label: string | null = null, trades: number | null = 1): TopHolder => ({
  rank,
  address: `H${rank}`,
  label,
  amount: "1",
  percentage: pct,
  value: "1",
  total_buy_count: trades,
  total_sell_count: trades,
});
const metric = (s: ReturnType<typeof holdersSignal>, start: string) => (s.status === "ok" ? s.metrics.find((m) => m.label.startsWith(start))?.value : undefined);
const day = (n: number) => new Date(Date.UTC(2026, 10, 1 + n)).toISOString();

describe("holders logic", () => {
  it("excludes pool accounts from concentration", () => {
    expect(isPoolAccount(holder(1, "80", "LP"))).toBe(true);
    expect(isPoolAccount(holder(1, "80", "Raydium Pool"))).toBe(true);
    expect(isPoolAccount(holder(1, "80", "Binance"))).toBe(false);
    const s = holdersSignal({ info: null, topHolders: [holder(1, "80", "LP"), holder(2, "5"), holder(3, "5")], holdersChart: null, sources: [] });
    expect(metric(s, "Top 10 trading holders")).toBe("10.00");
  });
  it("scores only holders with DEX trades on record; the rest is context", () => {
    expect(isTrading(holder(1, "1", null, null))).toBe(false);
    expect(isTrading(holder(1, "1", null, 0))).toBe(false);
    const s = holdersSignal({ info: null, topHolders: [holder(1, "50", null, null), holder(2, "30"), holder(3, "5")], holdersChart: null, sources: [] });
    if (s.status !== "ok") throw new Error(s.reason);
    expect(metric(s, "Top 10 trading holders")).toBe("35.00");
    expect(metric(s, "Top 10 holders' share")).toBe("85.00");
    expect(s.score).toBeCloseTo(0.375, 12); // (35 - 20) / (60 - 20)
    expect(s.triggered).toBe(false);
  });
  it("does not score concentration when no holder has a trade record, and needs a trend instead", () => {
    const passive = [holder(1, "50", null, null), holder(2, "30", null, null)];
    const none = holdersSignal({ info: null, topHolders: passive, holdersChart: null, sources: [] });
    expect(none.status).toBe("unavailable");
    expect(none.status === "unavailable" && none.reason).toContain("top 10 hold 80.0% of supply");
    const withTrend = holdersSignal({ info: null, topHolders: passive, holdersChart: [[day(0), 100], [day(7), 99]], sources: [] });
    if (withTrend.status !== "ok") throw new Error(withTrend.reason);
    expect(withTrend.score).toBeCloseTo(0.05, 12);
    expect(metric(withTrend, "Top 10 trading holders")).toBe("no trades on record");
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
    expect(metric(s, "Supply held by liquidity pool")).toBe("82.26");
    expect(metric(s, "Top 10 holders' share")).toBe("8.99");
    expect(metric(s, "Top 10 trading holders")).toBe("2.91"); // the two round-tripping wallets
    expect(s.triggered).toBe(false);
  });
  it("JUP: the two ~24.7% wallets have no DEX trades, so 64.6% concentration is context, not scored", () => {
    const s = holdersSignal(holdersInput("jup"));
    if (s.status !== "ok") throw new Error(s.reason);
    expect(metric(s, "Top 10 holders' share")).toBe("64.64");
    expect(metric(s, "Top 10 trading holders")).toBe("0.00");
    expect(s.triggered).toBe(false);
    expect(s.summary).toContain("often treasury, vesting or exchange wallets");
  });
  it("MARS: every top holder trades, so the trading share equals the whole top 10", () => {
    const s = holdersSignal(holdersInput("pumpfun-mars"));
    if (s.status !== "ok") throw new Error(s.reason);
    expect(metric(s, "Top 10 trading holders")).toBe(metric(s, "Top 10 holders' share"));
  });
  it("new tokens say there is not enough history instead of scoring a trend", () => {
    const s = holdersSignal(holdersInput("pumpfun-mars"));
    expect(s.status === "ok" && s.summary).toContain("not yet enough holder history");
  });
});
