// Signal 1: self-trading / round trips with no change in beneficial ownership.
// MAR Annex I A(c) (no change in beneficial ownership) and A(d) (position reversals in a short period).

import Decimal from "decimal.js";

import type { Trade } from "@/lib/coingecko/types";
import { groupByWallet, normalizeTrades, share, sumUsd, tradeWindow, txRecords, type NormTrade, POOL_SCOPE_LIMITATION, type TradeScope } from "./trades";
import type { AvailableSignal, Source } from "./types";

export const SELF_TRADING = {
  /** A buy and a sell by the same wallet this close together form a round trip. */
  windowSeconds: 300,
  /** A wallet is flagged with at least this many round trips... */
  minRoundTrips: 3,
  /** ...and a net position change of at most this share of what it traded. */
  maxNetRatio: 0.1,
  /** Signal raised when flagged wallets make up at least this share of USD volume. */
  threshold: 0.25,
  maxEvidenceRows: 25,
  maxSampleTxs: 5,
} as const;

export interface SelfTradingInput {
  tokenAddress: string;
  trades: Trade[];
  truncated: boolean;
  sources: Source[];
  /** Defaults to "token". */
  scope?: TradeScope;
}

interface WalletStats {
  wallet: string;
  buys: number;
  sells: number;
  buyUsd: Decimal;
  sellUsd: Decimal;
  bought: Decimal;
  sold: Decimal;
  roundTrips: number;
  atomicRoundTrips: number;
  anomalous: number;
  sampleTxs: string[];
}

interface OpenLeg {
  side: "buy" | "sell";
  original: Decimal;
  remaining: Decimal;
  ts: number;
  tx: string;
  pool: string | null;
}

/** Exported for tests. Trades must be one wallet's, oldest first. */
export function walletStats(wallet: string, trades: NormTrade[]): WalletStats {
  const s: WalletStats = {
    wallet,
    buys: 0,
    sells: 0,
    buyUsd: new Decimal(0),
    sellUsd: new Decimal(0),
    bought: new Decimal(0),
    sold: new Decimal(0),
    roundTrips: 0,
    atomicRoundTrips: 0,
    anomalous: 0,
    sampleTxs: [],
  };
  const addSample = (tx: string) => {
    if (s.sampleTxs.length < SELF_TRADING.maxSampleTxs && !s.sampleTxs.includes(tx)) s.sampleTxs.push(tx);
  };

  // Atomic round trips: buy and sell of the token in the same transaction and the same pool.
  // (Same tx but different pools is aggregator routing or arbitrage, not counted.)
  const byTxPool = new Map<string, { buys: number; sells: number; tx: string }>();
  for (const t of trades) {
    const key = `${t.tx}|${t.pool ?? ""}`;
    const g = byTxPool.get(key) ?? { buys: 0, sells: 0, tx: t.tx };
    if (t.side === "buy") g.buys++;
    else g.sells++;
    byTxPool.set(key, g);
  }
  for (const g of byTxPool.values()) {
    const n = Math.min(g.buys, g.sells);
    if (n > 0) {
      s.atomicRoundTrips += n;
      addSample(g.tx);
    }
  }

  // Short-window round trips: opposite legs within windowSeconds, matched on token amount.
  const windowMs = SELF_TRADING.windowSeconds * 1000;
  let open: OpenLeg[] = [];
  for (const t of trades) {
    if (t.side === "buy") {
      s.buys++;
      s.buyUsd = s.buyUsd.plus(t.usd);
      s.bought = s.bought.plus(t.tokenAmount);
    } else {
      s.sells++;
      s.sellUsd = s.sellUsd.plus(t.usd);
      s.sold = s.sold.plus(t.tokenAmount);
    }
    if (t.anomalous) s.anomalous++;

    open = open.filter((l) => l.ts >= t.ts - windowMs && l.remaining.gt(0));
    let remaining = t.tokenAmount;
    for (const leg of open) {
      if (remaining.lte(0)) break;
      if (leg.side === t.side) continue;
      if (leg.tx === t.tx && leg.pool !== t.pool) continue; // routing through two pools
      const matched = Decimal.min(leg.remaining, remaining);
      leg.remaining = leg.remaining.minus(matched);
      remaining = remaining.minus(matched);
      // Ignore dust left over from fees: a round trip must reverse at least half of a leg.
      const smaller = Decimal.min(leg.original, t.tokenAmount);
      if (smaller.gt(0) && matched.gte(smaller.div(2))) {
        s.roundTrips++;
        addSample(t.tx);
      }
    }
    if (remaining.gt(0)) {
      open.push({ side: t.side, original: t.tokenAmount, remaining, ts: t.ts, tx: t.tx, pool: t.pool });
    }
  }
  return s;
}

export function netRatio(s: Pick<WalletStats, "bought" | "sold">): Decimal {
  const max = Decimal.max(s.bought, s.sold);
  return max.isZero() ? new Decimal(1) : s.bought.minus(s.sold).abs().div(max);
}

export function isFlagged(s: WalletStats): boolean {
  return (
    s.buys >= 2 &&
    s.sells >= 2 &&
    s.roundTrips >= SELF_TRADING.minRoundTrips &&
    netRatio(s).lte(SELF_TRADING.maxNetRatio)
  );
}

export function selfTradingSignal(input: SelfTradingInput): AvailableSignal {
  const { trades, skipped } = normalizeTrades(input.trades, input.tokenAddress);
  const totalUsd = sumUsd(trades);
  const stats = [...groupByWallet(trades)].map(([w, list]) => walletStats(w, list));
  const flagged = stats.filter(isFlagged).sort((a, b) => b.buyUsd.plus(b.sellUsd).cmp(a.buyUsd.plus(a.sellUsd)));
  const flaggedUsd = flagged.reduce((acc, s) => acc.plus(s.buyUsd).plus(s.sellUsd), new Decimal(0));
  const score = share(flaggedUsd, totalUsd);
  const triggered = flagged.length > 0 && score >= SELF_TRADING.threshold;
  const atomic = flagged.reduce((n, s) => n + s.atomicRoundTrips, 0);
  const pct = (score * 100).toFixed(1);

  const summary =
    trades.length === 0
      ? "No trades in the window, so there is nothing to assess."
      : flagged.length === 0
        ? "No wallet in the window bought and sold back to a near-flat position repeatedly."
        : triggered
          ? `${flagged.length} wallet${flagged.length > 1 ? "s" : ""} repeatedly bought and sold back to a near-flat position, accounting for ${pct}% of USD volume${atomic > 0 ? `, including ${atomic} buy-and-sell pairs inside a single transaction, whose legs can come from different co-signing wallets` : ""}. This pattern is consistent with volume that involves no change in beneficial ownership.`
          : `${flagged.length} wallet${flagged.length > 1 ? "s" : ""} bought and sold back to a near-flat position, but only ${pct}% of USD volume, below the ${SELF_TRADING.threshold * 100}% level this signal looks for.`;

  const limitations = [
    "One wallet is one signer address. The data cannot show who controls a wallet, or whether separate wallets share an owner (see the wallet cluster signal).",
    "Market makers and arbitrage bots also buy and sell repeatedly; a flat position alone does not show intent.",
    "Same-transaction trades through two different pools are treated as routing and not counted.",
    "CoinGecko attributes every trade to the transaction's first signer (tx_from_address). When several wallets sign one transaction, a leg can move through a co-signer's account instead: on-chain checks of QTC on 2026-12-04 found the sell leg of 10 of 11 sampled same-transaction pairs in a co-signer's account (see Linked wallets and docs/accuracy).",
  ];
  if (input.truncated) limitations.push("Only the most recent trades were fetched; older activity in the 24h window is not included.");
  if (input.scope === "pool") limitations.push(POOL_SCOPE_LIMITATION);
  if (skipped > 0) limitations.push(`${skipped} trades did not involve the token directly and were skipped.`);

  return {
    id: "self-trading",
    title: "Self-trading round trips",
    annex: ["A(c)", "A(d)"],
    status: "ok",
    score,
    threshold: SELF_TRADING.threshold,
    triggered,
    summary,
    metrics: [
      { label: "Flagged wallets", value: flagged.length, unit: "count" },
      { label: "Share of USD volume from flagged wallets", value: (score * 100).toFixed(2), unit: "pct" },
      { label: "Flagged volume", value: flaggedUsd.toFixed(2), unit: "usd" },
      { label: "Total volume in window", value: totalUsd.toFixed(2), unit: "usd" },
      { label: "Single-transaction buy+sell pairs", value: atomic, unit: "count" },
      { label: "Wallets in window", value: stats.length, unit: "count" },
    ],
    evidenceColumns: [
      { key: "wallet", label: "Wallet", unit: "address" },
      { key: "buys", label: "Buys", unit: "count" },
      { key: "sells", label: "Sells", unit: "count" },
      { key: "buyUsd", label: "Bought", unit: "usd" },
      { key: "sellUsd", label: "Sold", unit: "usd" },
      { key: "netPct", label: "Net position change", unit: "pct" },
      { key: "roundTrips", label: `Round trips (≤${SELF_TRADING.windowSeconds / 60} min)`, unit: "count" },
      { key: "atomicRoundTrips", label: "Same-tx buy+sell", unit: "count" },
      { key: "volumeSharePct", label: "Share of volume", unit: "pct" },
      { key: "sampleTxs", label: "Sample transactions", unit: "txs" },
    ],
    evidence: flagged.slice(0, SELF_TRADING.maxEvidenceRows).map((s) => ({
      wallet: s.wallet,
      buys: s.buys,
      sells: s.sells,
      buyUsd: s.buyUsd.toFixed(2),
      sellUsd: s.sellUsd.toFixed(2),
      netPct: netRatio(s).times(100).toFixed(2),
      roundTrips: s.roundTrips,
      atomicRoundTrips: s.atomicRoundTrips,
      volumeSharePct: totalUsd.isZero() ? "0" : s.buyUsd.plus(s.sellUsd).div(totalUsd).times(100).toFixed(2),
      sampleTxs: s.sampleTxs,
    })),
    transactions: txRecords(trades, flagged.slice(0, SELF_TRADING.maxEvidenceRows).flatMap((s) => s.sampleTxs)),
    dataWindow: tradeWindow(trades, input.truncated, input.scope),
    sources: input.sources,
    limitations,
  };
}
