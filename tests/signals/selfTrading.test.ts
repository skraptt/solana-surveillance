import { describe, expect, it } from "vitest";

import { SELF_TRADING, selfTradingSignal, walletStats } from "@/lib/signals/selfTrading";
import { normalizeTrades } from "@/lib/signals/trades";

import { tradesInput } from "./load";
import { TOKEN, trade } from "./synthetic";

const run = (trades: ReturnType<typeof trade>[]) => selfTradingSignal({ tokenAddress: TOKEN, trades, truncated: false, sources: [] });
const statsOf = (trades: ReturnType<typeof trade>[]) => walletStats("W", normalizeTrades(trades, TOKEN).trades);

describe("self-trading logic", () => {
  it("derives buy/sell from token addresses, not from CoinGecko's kind", () => {
    const { trades } = normalizeTrades([trade({ wallet: "W", side: "buy", t: 0, token: "5", kind: "sell" })], TOKEN);
    expect(trades[0].side).toBe("buy");
  });

  it("counts a buy and sell in the same tx and pool as an atomic round trip", () => {
    const s = statsOf([trade({ wallet: "W", side: "buy", t: 0, token: "10", tx: "X" }), trade({ wallet: "W", side: "sell", t: 0, token: "10", tx: "X" })]);
    expect(s.atomicRoundTrips).toBe(1);
  });

  it("does not count same-tx trades through two different pools (routing)", () => {
    const s = statsOf([
      trade({ wallet: "W", side: "buy", t: 0, token: "10", tx: "X", pool: "A" }),
      trade({ wallet: "W", side: "sell", t: 0, token: "10", tx: "X", pool: "B" }),
    ]);
    expect(s.atomicRoundTrips).toBe(0);
    expect(s.roundTrips).toBe(0);
  });

  it("only pairs legs inside the window", () => {
    const w = SELF_TRADING.windowSeconds;
    expect(statsOf([trade({ wallet: "W", side: "buy", t: 0, token: "10" }), trade({ wallet: "W", side: "sell", t: w, token: "10" })]).roundTrips).toBe(1);
    expect(statsOf([trade({ wallet: "W", side: "buy", t: 0, token: "10" }), trade({ wallet: "W", side: "sell", t: w + 1, token: "10" })]).roundTrips).toBe(0);
  });

  it("flags a flat round-tripper and scores by its share of USD volume", () => {
    const flat = [0, 60, 120].flatMap((t) => [
      trade({ wallet: "W", side: "buy", t, token: "10", usd: "100" }),
      trade({ wallet: "W", side: "sell", t: t + 10, token: "10", usd: "100" }),
    ]);
    const organic = [trade({ wallet: "O", side: "buy", t: 5, token: "20", usd: "200" })];
    const s = run([...flat, ...organic]);
    expect(s.evidence).toHaveLength(1);
    expect(s.evidence[0]).toMatchObject({ wallet: "W", roundTrips: 3, netPct: "0.00" });
    expect(s.score).toBeCloseTo(600 / 800, 10);
    expect(s.triggered).toBe(true);
  });

  it("does not flag a wallet that accumulates", () => {
    const acc = [0, 60, 120].flatMap((t) => [
      trade({ wallet: "W", side: "buy", t, token: "10" }),
      trade({ wallet: "W", side: "sell", t: t + 10, token: "5" }),
    ]);
    expect(run(acc).evidence).toHaveLength(0);
  });
});

// Regression on recorded real CoinGecko responses (2026-12-03).
describe("self-trading on real data", () => {
  it("QTC: 8 wallets, all volume, 749 same-transaction buy+sell pairs", () => {
    const s = selfTradingSignal(tradesInput("suspicious-qtc"));
    expect(s.triggered).toBe(true);
    expect(s.evidence).toHaveLength(8);
    expect(s.metrics.find((m) => m.label === "Single-transaction buy+sell pairs")?.value).toBe(749);
    expect(s.dataWindow.truncated).toBe(true);
  });
  it("JUP and MARS stay below the threshold", () => {
    expect(selfTradingSignal(tradesInput("jup")).triggered).toBe(false);
    expect(selfTradingSignal(tradesInput("pumpfun-mars")).triggered).toBe(false);
  });
  it("every evidence row links to real transactions", () => {
    for (const row of selfTradingSignal(tradesInput("suspicious-qtc")).evidence) {
      expect((row.sampleTxs as string[]).length).toBeGreaterThan(0);
    }
  });
});
