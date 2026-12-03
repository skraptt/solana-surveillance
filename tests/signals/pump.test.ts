import { describe, expect, it } from "vitest";

import type { LiquidityEvent, OhlcvRow } from "@/lib/coingecko/types";
import { PUMP, pricePattern, pumpSignal } from "@/lib/signals/pump";

import { pumpInput } from "./load";

// [ts, o, h, l, c, v]; given newest first like the API.
const candles = (closes: number[]): OhlcvRow[] =>
  closes.map((c, i) => [1_800_000_000 + i * 300, c, c, c, c, 10] as OhlcvRow).reverse();

const liquidityOut = (from: string, usd: string): LiquidityEvent => ({
  id: "e1",
  type: "liquidity_event",
  attributes: {
    block_number: 1,
    block_timestamp: "2026-12-03T00:00:00Z",
    tx_hash: "TX",
    tx_from_address: from,
    kind: "remove",
    base_token_address: "T",
    base_token_amount: "1",
    quote_token_address: "Q",
    quote_token_amount: "1",
    volume_in_usd: usd,
  },
});

const empty = {
  ohlcv5m: null,
  ohlcv1h: null,
  topTraders: null,
  liquidityEvents: null,
  poolReserveUsd: null,
  developerAddress: null,
  sources: [],
};

describe("pricePattern", () => {
  it("measures run-up from the low before the peak, and the share given back", () => {
    const p = pricePattern(candles([2, 1, 3, 4, 2.5]), "5m")!;
    expect(p.base.toNumber()).toBe(1);
    expect(p.peak.toNumber()).toBe(4);
    expect(p.rise.toNumber()).toBe(3); // +300%
    expect(p.retrace.toNumber()).toBe(0.5); // gave back 1.5 of 3
    expect(p.score).toBe(1);
  });
  it("ignores lows after the peak when finding the base", () => {
    const p = pricePattern(candles([1, 2, 0.5]), "5m")!;
    expect(p.base.toNumber()).toBe(1);
    expect(p.retrace.toNumber()).toBe(1); // capped at 100%
  });
  it("scores a run-up without a reversal as 0", () => {
    expect(pricePattern(candles([1, 2, 3, 4]), "5m")!.score).toBe(0);
  });
});

describe("pump signal", () => {
  it("is unavailable, not zero, without candles or liquidity data", () => {
    expect(pumpSignal(empty).status).toBe("unavailable");
  });
  it("prefers hourly candles only with 2+ days of them", () => {
    const short = pumpSignal({ ...empty, ohlcv5m: candles([1, 2, 1]), ohlcv1h: candles([1, 2, 3]) });
    expect(short.status === "ok" && short.dataWindow.description).toContain("5m");
    const long = pumpSignal({ ...empty, ohlcv1h: candles(Array.from({ length: PUMP.minHourlyCandles }, (_, i) => i + 1)) });
    expect(long.status === "ok" && long.dataWindow.description).toContain("1h");
  });
  it("raises on a liquidity pull by the developer address", () => {
    const s = pumpSignal({ ...empty, liquidityEvents: [liquidityOut("DEV", "900")], poolReserveUsd: "1000", developerAddress: "DEV" });
    if (s.status !== "ok") throw new Error(s.reason);
    expect(s.score).toBeCloseTo(0.9, 12);
    expect(s.triggered).toBe(true);
    expect(s.evidence[0]).toMatchObject({ what: "Liquidity removed by developer address", tx: "TX" });
  });
});

describe("pump signal on real data", () => {
  it("QTC: developer address removed $178,238 of liquidity", () => {
    const s = pumpSignal(pumpInput("suspicious-qtc"));
    if (s.status !== "ok") throw new Error(s.reason);
    expect(s.triggered).toBe(true);
    expect(s.summary).toContain("$178,238");
    expect(s.evidence[0].what).toBe("Liquidity removed by developer address");
  });
  it("MARS: +1411% run-up with 35% given back; the top seller bought for $6,058", () => {
    const s = pumpSignal(pumpInput("pumpfun-mars"));
    if (s.status !== "ok") throw new Error(s.reason);
    expect(s.metrics.find((m) => m.label === "Run-up")?.value).toBe("1411.5");
    expect(s.metrics.find((m) => m.label === "Gain given back")?.value).toBe("35.0");
    expect(s.evidence.find((e) => e.what === "Top seller")?.detail).toContain("bought $6,058");
  });
  it("QTC: near-empty top-trader rows are not shown as sellers", () => {
    const s = pumpSignal(pumpInput("suspicious-qtc"));
    expect(s.status === "ok" && s.evidence.filter((e) => e.what === "Top seller")).toHaveLength(0);
  });
  it("JUP: no run-up; liquidity events reported as not tracked", () => {
    const s = pumpSignal(pumpInput("jup"));
    if (s.status !== "ok") throw new Error(s.reason);
    expect(s.triggered).toBe(false);
    expect(s.metrics.find((m) => m.label === "Liquidity events")?.value).toBe("not tracked by CoinGecko for this DEX");
  });
});
