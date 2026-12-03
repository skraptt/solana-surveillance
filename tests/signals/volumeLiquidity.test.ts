import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";

import { turnoverScore, volumeLiquiditySignal } from "@/lib/signals/volumeLiquidity";

import { tokenInput } from "./load";

describe("turnoverScore", () => {
  it("maps 1x, 10x and 100x+ to 0, 0.5 and 1", () => {
    expect(turnoverScore(new Decimal("0.5"))).toBe(0);
    expect(turnoverScore(new Decimal(1))).toBe(0);
    expect(turnoverScore(new Decimal(10))).toBeCloseTo(0.5, 12);
    expect(turnoverScore(new Decimal(100))).toBe(1);
    expect(turnoverScore(new Decimal(5000))).toBe(1);
  });
});

describe("volume / liquidity on real data", () => {
  it("QTC: turnover on pool liquidity (both sides), not on token-side reserves", () => {
    const s = volumeLiquiditySignal(tokenInput("suspicious-qtc"));
    if (s.status !== "ok") throw new Error(s.reason);
    expect(s.metrics.find((m) => m.label.startsWith("Turnover"))?.value).toBe("111.73");
    expect(s.triggered).toBe(true);
  });
  it("JUP stays below 10x", () => {
    const s = volumeLiquiditySignal(tokenInput("jup"));
    expect(s.status === "ok" && s.triggered).toBe(false);
  });
  it("is unavailable instead of printing a ratio against near-zero liquidity", () => {
    const input = tokenInput("suspicious-qtc");
    const pools = input.pools.map((p) => ({ ...p, attributes: { ...p.attributes, reserve_in_usd: "0.0000008309" } }));
    const s = volumeLiquiditySignal({ ...input, pools });
    expect(s.status).toBe("unavailable");
    expect(s.status === "unavailable" && s.reason).toContain("almost no liquidity");
  });
  it("is unavailable, not zero, when no pool reports liquidity", () => {
    const input = tokenInput("jup");
    const s = volumeLiquiditySignal({ ...input, pools: [] });
    expect(s.status).toBe("unavailable");
  });
});
