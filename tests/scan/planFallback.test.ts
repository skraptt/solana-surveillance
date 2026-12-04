import { describe, expect, it } from "vitest";

import type { CgSuccess } from "@/lib/coingecko/core";
import type { Envelope, Trade } from "@/lib/coingecko/types";
import { poolTradesAsPaged } from "@/lib/scan/pools";
import { buildTradeSignals } from "@/lib/scan/signals";
import { POOL_SCOPE_LIMITATION } from "@/lib/signals/trades";

import { fixture, scanData } from "../signals/load";

// Recorded JUP/SOL pool trades: what a key below the Analyst plan can still get.
const f = fixture<Envelope<Trade[]>>("jup", "pool-trades");
const poolTrades: CgSuccess<Envelope<Trade[]>> = { ok: true, data: f.response, url: f.sourceUrls[0], fetchedAt: f.capturedAt, fromCache: false };
const POOL = "C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg";

describe("plan fallback to the deepest pool's trades", () => {
  it("keeps every trade, fills in the pool and marks a full 300-trade page as truncated", () => {
    const r = poolTradesAsPaged(poolTrades, POOL);
    expect(r.data.trades).toHaveLength(300);
    expect(r.data.trades.every((t) => t.attributes.pool_address === POOL)).toBe(true);
    expect(r.data.truncated).toBe(true);
    expect(r.data.urls).toEqual([f.sourceUrls[0]]);
  });

  it("computes the trade signals from pool trades and says so on the card", () => {
    const data = { ...scanData("jup"), trades: poolTradesAsPaged(poolTrades, POOL), tradeScope: "pool" as const };
    for (const s of buildTradeSignals(data).filter((x) => x.id === "self-trading" || x.id === "uniform-sizes")) {
      if (s.status !== "ok") throw new Error(s.reason);
      expect(s.dataWindow.description).toContain("in the deepest pool");
      expect(s.limitations).toContain(POOL_SCOPE_LIMITATION);
      expect(s.sources[0].label).toBe("Pool trades (deepest pool)");
    }
  });

  it("token-level trades keep the all-pools wording", () => {
    const s = buildTradeSignals(scanData("jup")).find((x) => x.id === "self-trading")!;
    if (s.status !== "ok") throw new Error(s.reason);
    expect(s.dataWindow.description).toContain("across all pools");
    expect(s.limitations).not.toContain(POOL_SCOPE_LIMITATION);
  });
});
