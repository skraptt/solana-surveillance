// Signal 3: wallets that trade the same size again and again.
// MAR Annex I A(d): repeated position reversals; scripted equal-size orders are a common way to
// manufacture volume. Sizes are compared in the quote token (e.g. SOL), the unit a bot is set in.
// Measured as the share of a wallet's trades inside its densest ±2% size cluster: scripted wallets
// often mix in other sizes, so a spread measure such as the coefficient of variation misses them.

import Decimal from "decimal.js";

import type { Trade } from "@/lib/coingecko/types";
import { groupByWallet, normalizeTrades, quoteSymbol, share, sumUsd, tradeWindow, txRecords, type NormTrade, POOL_SCOPE_LIMITATION, type TradeScope } from "./trades";
import type { AvailableSignal, Source } from "./types";

export const UNIFORM_SIZES = {
  /** A wallet needs at least this many trades in one quote token to be assessed. */
  minTrades: 6,
  /** Trades within this relative distance of a size count as "the same size". */
  tolerance: 0.02,
  /** Flagged when at least this share of a wallet's trades fall in one same-size cluster. */
  minClusterShare: 0.5,
  threshold: 0.25,
  maxEvidenceRows: 25,
  maxSampleTxs: 5,
} as const;

export interface UniformSizesInput {
  tokenAddress: string;
  trades: Trade[];
  truncated: boolean;
  sources: Source[];
  /** Defaults to "token". */
  scope?: TradeScope;
}

export interface SizeCluster {
  /** Median size of the trades in the cluster. */
  center: Decimal;
  /** Trades in the cluster. */
  count: number;
  total: number;
  share: number;
}

/** Densest group of sizes within ±tolerance of one trade's size (sliding window over sorted sizes). */
export function densestSizeCluster(sizes: Decimal[], tolerance: number = UNIFORM_SIZES.tolerance): SizeCluster {
  const sorted = [...sizes].sort((a, b) => a.cmp(b));
  let best = { lo: 0, hi: 0 };
  let hi = 0;
  for (let lo = 0; lo < sorted.length; lo++) {
    // window: sizes in [x, x * (1 + 2·tol)], i.e. within ±tol of its midpoint
    const limit = sorted[lo].times(1 + 2 * tolerance);
    if (hi < lo) hi = lo;
    while (hi + 1 < sorted.length && sorted[hi + 1].lte(limit)) hi++;
    if (hi - lo > best.hi - best.lo) best = { lo, hi };
  }
  const members = sorted.slice(best.lo, best.hi + 1);
  const m = members.length;
  const center = m % 2 ? members[(m - 1) / 2] : members[m / 2 - 1].plus(members[m / 2]).div(2);
  return { center, count: m, total: sorted.length, share: m / sorted.length };
}

/** The wallet's trades in the quote token it used most. */
function mainQuoteGroup(trades: NormTrade[]): { quote: string; trades: NormTrade[] } {
  const byQuote = new Map<string, NormTrade[]>();
  for (const t of trades) {
    const l = byQuote.get(t.quoteToken);
    if (l) l.push(t);
    else byQuote.set(t.quoteToken, [t]);
  }
  let best: { quote: string; trades: NormTrade[] } = { quote: "", trades: [] };
  for (const [quote, list] of byQuote) if (list.length > best.trades.length) best = { quote, trades: list };
  return best;
}

export function uniformSizesSignal(input: UniformSizesInput): AvailableSignal {
  const { trades } = normalizeTrades(input.trades, input.tokenAddress);
  const totalUsd = sumUsd(trades);

  const assessed: { wallet: string; quote: string; trades: NormTrade[]; all: NormTrade[]; cluster: SizeCluster }[] = [];
  for (const [wallet, list] of groupByWallet(trades)) {
    const g = mainQuoteGroup(list);
    const sized = g.trades.filter((t) => t.quoteAmount.gt(0));
    if (sized.length < UNIFORM_SIZES.minTrades) continue;
    assessed.push({ wallet, quote: g.quote, trades: sized, all: list, cluster: densestSizeCluster(sized.map((t) => t.quoteAmount)) });
  }
  const flagged = assessed
    .filter((w) => w.cluster.share >= UNIFORM_SIZES.minClusterShare)
    .sort((a, b) => sumUsd(b.all).cmp(sumUsd(a.all)));
  // How many flagged wallets use (about) the same size in the same quote token.
  const sameSizeWallets = (w: (typeof flagged)[number]) =>
    flagged.filter(
      (o) => o.quote === w.quote && o.cluster.center.minus(w.cluster.center).abs().lte(w.cluster.center.times(UNIFORM_SIZES.tolerance)),
    ).length;
  const maxShared = flagged.reduce((m, w) => Math.max(m, sameSizeWallets(w)), 0);
  const flaggedUsd = flagged.reduce((s, w) => s.plus(sumUsd(w.all)), new Decimal(0));
  const score = share(flaggedUsd, totalUsd);
  const triggered = flagged.length > 0 && score >= UNIFORM_SIZES.threshold;
  const tolPct = UNIFORM_SIZES.tolerance * 100;
  const minSharePct = UNIFORM_SIZES.minClusterShare * 100;
  const thresholdPct = UNIFORM_SIZES.threshold * 100;

  const limitations = [
    "Trading bots and DCA tools also use fixed sizes for ordinary purposes.",
    `Only wallets with at least ${UNIFORM_SIZES.minTrades} trades in the window are assessed.`,
    "Sizes are compared in the quote token; a wallet trading in several quote tokens is assessed on the one it used most.",
    "Trades are grouped by the transaction's first signer as CoinGecko reports it; in multi-signer transactions a leg can belong to a co-signer.",
  ];
  if (input.truncated) limitations.push("Only the most recent trades were fetched; older activity in the 24h window is not included.");
  if (input.scope === "pool") limitations.push(POOL_SCOPE_LIMITATION);

  const evidence = flagged.slice(0, UNIFORM_SIZES.maxEvidenceRows).map((w) => ({
    wallet: w.wallet,
    trades: w.cluster.total,
    quote: quoteSymbol(w.quote),
    size: w.cluster.center.toSignificantDigits(6).toString(),
    clusterSharePct: (w.cluster.share * 100).toFixed(1),
    sameSizeWallets: sameSizeWallets(w),
    volumeSharePct: totalUsd.isZero() ? "0" : sumUsd(w.all).div(totalUsd).times(100).toFixed(2),
    sampleTxs: [
      ...new Set(
        w.trades
          .filter((t) => t.quoteAmount.minus(w.cluster.center).abs().lte(w.cluster.center.times(UNIFORM_SIZES.tolerance)))
          .map((t) => t.tx),
      ),
    ].slice(0, UNIFORM_SIZES.maxSampleTxs),
  }));

  return {
    id: "uniform-sizes",
    title: "Repeated near-identical trade sizes",
    annex: ["A(d)"],
    status: "ok",
    score,
    threshold: UNIFORM_SIZES.threshold,
    triggered,
    summary:
      flagged.length === 0
        ? `No wallet with ${UNIFORM_SIZES.minTrades}+ trades made most of its trades at one repeated size.`
        : triggered
          ? `${flagged.length} wallet${flagged.length > 1 ? "s" : ""} made at least ${minSharePct}% of their trades at one repeated size (±${tolPct}%), accounting for ${(score * 100).toFixed(1)}% of USD volume${maxShared > 1 ? `; ${maxShared} of them used the same size` : ""}. Uniform, repeated sizes are consistent with scripted trading.`
          : `${flagged.length} wallet${flagged.length > 1 ? "s" : ""} traded mostly at one repeated size, but only ${(score * 100).toFixed(1)}% of USD volume, below the ${thresholdPct}% level this signal looks for.`,
    metrics: [
      { label: "Flagged wallets", value: flagged.length, unit: "count" },
      { label: "Share of USD volume from flagged wallets", value: (score * 100).toFixed(2), unit: "pct" },
      { label: "Most flagged wallets sharing one size", value: maxShared, unit: "count" },
      { label: "Wallets assessed", value: assessed.length, unit: "count" },
      { label: "Total volume in window", value: totalUsd.toFixed(2), unit: "usd" },
    ],
    evidenceColumns: [
      { key: "wallet", label: "Wallet", unit: "address" },
      { key: "trades", label: "Trades", unit: "count" },
      { key: "quote", label: "Size unit", unit: "text" },
      { key: "size", label: "Repeated size", unit: "token" },
      { key: "clusterSharePct", label: `Trades at that size (±${tolPct}%)`, unit: "pct" },
      { key: "sameSizeWallets", label: "Flagged wallets using this size", unit: "count" },
      { key: "volumeSharePct", label: "Share of volume", unit: "pct" },
      { key: "sampleTxs", label: "Sample transactions", unit: "txs" },
    ],
    evidence,
    transactions: txRecords(trades, evidence.flatMap((r) => r.sampleTxs)),
    dataWindow: tradeWindow(trades, input.truncated, input.scope),
    sources: input.sources,
    limitations,
  };
}
