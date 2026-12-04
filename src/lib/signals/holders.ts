// Signal 6: supply concentrated in a few wallets, or a falling holder count.
// MAR Annex I A(b): persons with a significant buying or selling position.

import Decimal from "decimal.js";

import type { TokenInfoAttributes, TopHolder } from "@/lib/coingecko/types";
import type { AvailableSignal, Metric, Source, UnavailableSignal } from "./types";

export const HOLDERS = {
  topN: 10,
  /** Concentration part: 0 at 20% of supply in the top 10 (excluding pools), 1 at 60%. */
  concentrationFloorPct: 20,
  concentrationFullPct: 60,
  /** Decline part: full marks when the holder count fell 20% in 7 days. */
  trendDays: 7,
  fullDecline: 0.2,
  /** Need at least this much history to measure a 7-day trend. */
  minHistoryDays: 6,
  threshold: 0.5,
} as const;

export interface HoldersInput {
  info: TokenInfoAttributes | null;
  topHolders: TopHolder[] | null;
  /** [timestamp, holder count] */
  holdersChart: [string, number][] | null;
  sources: Source[];
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Pool vaults hold the liquidity, not a position: CoinGecko labels them (seen: "LP"). */
export function isPoolAccount(h: TopHolder): boolean {
  return !!h.label && /\b(lp|pool|amm|liquidity)\b/i.test(h.label);
}

export interface HolderTrend {
  fromTs: string;
  fromCount: number;
  toTs: string;
  toCount: number;
  change: number; // relative, negative = decline
}

export function holderTrend(chart: [string, number][], days: number = HOLDERS.trendDays): HolderTrend | null {
  const pts = [...chart].map(([t, c]) => [Date.parse(t), c] as const).sort((a, b) => a[0] - b[0]);
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  if (last[0] - pts[0][0] < HOLDERS.minHistoryDays * 86_400_000) return null;
  const target = last[0] - days * 86_400_000;
  // latest point at or before the target; if history is between minHistoryDays and days, the earliest point
  let from = pts[0];
  for (const p of pts) if (p[0] <= target) from = p;
  if (from[1] <= 0) return null;
  return {
    fromTs: new Date(from[0]).toISOString(),
    fromCount: from[1],
    toTs: new Date(last[0]).toISOString(),
    toCount: last[1],
    change: (last[1] - from[1]) / from[1],
  };
}

export function holdersSignal(input: HoldersInput): AvailableSignal | UnavailableSignal {
  const base = {
    id: "holders" as const,
    title: "Holder concentration and holder trend",
    annex: ["A(b)"],
    sources: input.sources,
    limitations: [
      "Team, treasury, vesting and exchange wallets are often unlabeled; a large holder is not necessarily one person or a seller.",
      "Accounts CoinGecko labels as liquidity pools are excluded, since they hold liquidity, not a position.",
      "Holder data is in beta at CoinGecko and covers at most the top 40 holders on Solana.",
      "CoinGecko's holder balances are a snapshot that can lag the chain on actively traded tokens: on 2026-12-04, 7 of MARS's top-10 balances differed from on-chain balances read minutes later, while wallets that had not traded matched exactly (docs/accuracy).",
    ],
  };

  const nonPool = input.topHolders?.filter((h) => !isPoolAccount(h)) ?? null;
  const poolPct = input.topHolders?.filter(isPoolAccount).reduce((s, h) => s.plus(h.percentage || "0"), new Decimal(0)) ?? null;
  const top = nonPool?.slice(0, HOLDERS.topN) ?? null;
  const fallbackTop10 = input.info?.holders?.distribution_percentage?.top_10 ?? null;

  let concentrationPct: Decimal | null = null;
  let concentrationSource: "top_holders" | "distribution" | null = null;
  if (top && top.length > 0) {
    concentrationPct = top.reduce((s, h) => s.plus(h.percentage || "0"), new Decimal(0));
    concentrationSource = "top_holders";
  } else if (fallbackTop10) {
    concentrationPct = new Decimal(fallbackTop10);
    concentrationSource = "distribution";
  }

  const trend = input.holdersChart ? holderTrend(input.holdersChart) : null;

  if (concentrationPct === null && trend === null) {
    return { ...base, status: "unavailable", reason: "CoinGecko returned no holder data for this token." };
  }

  const concScore =
    concentrationPct === null
      ? 0
      : clamp01(
          concentrationPct.minus(HOLDERS.concentrationFloorPct).div(HOLDERS.concentrationFullPct - HOLDERS.concentrationFloorPct).toNumber(),
        );
  const declineScore = trend ? clamp01(-trend.change / HOLDERS.fullDecline) : 0;
  const score = Math.max(concScore, declineScore);
  const triggered = score >= HOLDERS.threshold;

  const parts: string[] = [];
  if (concentrationPct !== null) {
    parts.push(
      `the top ${HOLDERS.topN} holders${concentrationSource === "top_holders" ? " outside liquidity pools" : " (including pool accounts)"} hold ${concentrationPct.toFixed(1)}% of supply`,
    );
  }
  if (trend) {
    parts.push(`the holder count ${trend.change < 0 ? "fell" : "rose"} ${Math.abs(trend.change * 100).toFixed(1)}% over the last ${HOLDERS.trendDays} days`);
  } else {
    parts.push("there is not yet enough holder history to measure a trend");
  }
  const summary = `${parts.join("; ").replace(/^./, (c) => c.toUpperCase())}. ${
    triggered
      ? "Concentrated holdings mean a few wallets can move the price; a falling holder count can indicate distribution."
      : "This stays below the level this signal looks for."
  }`;

  const metrics: Metric[] = [
    { label: `Top ${HOLDERS.topN} holders' share of supply${concentrationSource === "distribution" ? " (incl. pools)" : " (excl. pools)"}`, value: concentrationPct?.toFixed(2) ?? null, unit: "pct" },
    { label: "Supply held by liquidity pool accounts", value: poolPct?.toFixed(2) ?? null, unit: "pct" },
    { label: "Holders", value: input.info?.holders?.count ?? null, unit: "count" },
    { label: "Developer holding", value: input.info?.developer_holding_percentage ?? null, unit: "pct" },
    {
      label: `Holder count change (${HOLDERS.trendDays}d)`,
      value: trend ? (trend.change * 100).toFixed(2) : "not enough history",
      unit: trend ? "pct" : "text",
    },
  ];

  return {
    ...base,
    status: "ok",
    score,
    threshold: HOLDERS.threshold,
    triggered,
    summary,
    metrics,
    evidenceColumns: [
      { key: "rank", label: "Rank", unit: "count" },
      { key: "address", label: "Holder", unit: "address" },
      { key: "label", label: "Label", unit: "text" },
      { key: "percentage", label: "Share of supply", unit: "pct" },
      { key: "value", label: "Value", unit: "usd" },
      { key: "buys", label: "Buys", unit: "count" },
      { key: "sells", label: "Sells", unit: "count" },
      { key: "realizedPnl", label: "Realized PnL", unit: "usd" },
    ],
    evidence: (top ?? []).map((h) => ({
      rank: h.rank,
      address: h.address,
      label: h.label,
      percentage: new Decimal(h.percentage || "0").toFixed(3),
      value: new Decimal(h.value || "0").toFixed(2),
      buys: h.total_buy_count ?? null,
      sells: h.total_sell_count ?? null,
      realizedPnl: h.realized_pnl_usd ? new Decimal(h.realized_pnl_usd).toFixed(2) : null,
    })),
    dataWindow: {
      description: trend
        ? `top ${input.topHolders?.length ?? 0} holders now, holder count from ${trend.fromTs.slice(0, 10)} to ${trend.toTs.slice(0, 10)}`
        : `top ${input.topHolders?.length ?? 0} holders now`,
      from: trend?.fromTs ?? null,
      to: trend?.toTs ?? input.info?.holders?.last_updated ?? null,
      records: input.topHolders?.length ?? 0,
      truncated: false,
    },
  };
}
