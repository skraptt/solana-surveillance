// The token report the UI renders. Pure: built from ScanData, no I/O.

import Decimal from "decimal.js";

import type { OhlcvRow } from "@/lib/coingecko/types";
import { normalizeTrades } from "@/lib/signals/trades";
import type { AvailableSignal, Signal, Source } from "@/lib/signals/types";

import { emptyVault } from "@/lib/solana/poolVaults";

import { scanPools, type ScanData } from "./gather";
import { overallRisk, type Overall } from "./overall";
import { buildMarketSignals, buildTradeSignals } from "./signals";

export interface TokenFacts {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: string | null;
  fdvUsd: string | null;
  marketCapUsd: string | null;
  volume24hUsd: string | null;
  gtScore: number | null;
  gtVerified: boolean | null;
  coingeckoCoinId: string | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
}

export interface ChartMarker {
  /** Candle start, unix seconds. */
  time: number;
  side: "buy" | "sell";
  trades: number;
  usd: string;
  wallets: number;
  firstTx: string;
}

export interface ChartData {
  timeframe: "5m" | "1h";
  /** Oldest first. */
  candles: OhlcvRow[];
  markers: ChartMarker[];
  source: Source | null;
}

/** The deepest pool's balance on chain, against CoinGecko's reserve figure. */
export type PoolCheck =
  | { status: "empty"; amount: string; unit: string; checkedAt: string }
  | { status: "funded"; checkedAt: string }
  | { status: "not-checked" };

export interface ScanReport {
  input: ScanData["input"];
  token: TokenFacts;
  pool: { address: string; name: string; dex: string | null; reserveUsd: string | null; onChain: PoolCheck } | null;
  /** All signals except wallet links, which load separately (slow RPC). */
  signals: Signal[];
  overall: Overall;
  charts: ChartData[];
  /** Wallets the trading signals flagged; the chart marks their trades. */
  flaggedWallets: string[];
  generatedAt: string;
}

const CANDLE_SECONDS = { "5m": 300, "1h": 3600 } as const;

export function flaggedWallets(signals: Signal[]): string[] {
  const set = new Set<string>();
  for (const s of signals) {
    if (s.status !== "ok" || (s.id !== "self-trading" && s.id !== "uniform-sizes")) continue;
    for (const row of (s as AvailableSignal).evidence) set.add(row.wallet as string);
  }
  return [...set];
}

/** Flagged wallets' trades, bucketed per candle and side. */
export function chartMarkers(data: ScanData, wallets: Set<string>, timeframe: "5m" | "1h"): ChartMarker[] {
  if (!data.trades.ok || wallets.size === 0) return [];
  const step = CANDLE_SECONDS[timeframe];
  const { trades } = normalizeTrades(data.trades.data.trades, data.tokenAddress);
  const buckets = new Map<string, { time: number; side: "buy" | "sell"; trades: number; usd: Decimal; wallets: Set<string>; firstTx: string }>();
  for (const t of trades) {
    if (!wallets.has(t.wallet)) continue;
    const time = Math.floor(t.ts / 1000 / step) * step;
    const key = `${time}|${t.side}`;
    const b = buckets.get(key) ?? { time, side: t.side, trades: 0, usd: new Decimal(0), wallets: new Set<string>(), firstTx: t.tx };
    b.trades++;
    b.usd = b.usd.plus(t.usd);
    b.wallets.add(t.wallet);
    buckets.set(key, b);
  }
  return [...buckets.values()]
    .sort((a, b) => a.time - b.time || (a.side === "buy" ? -1 : 1))
    .map((b) => ({ time: b.time, side: b.side, trades: b.trades, usd: b.usd.toFixed(2), wallets: b.wallets.size, firstTx: b.firstTx }));
}

function chart(data: ScanData, timeframe: "5m" | "1h", wallets: Set<string>): ChartData | null {
  const r = timeframe === "5m" ? data.ohlcv5m : data.ohlcv1h;
  if (!r?.ok) return null;
  const candles = [...r.data.data.attributes.ohlcv_list].sort((a, b) => a[0] - b[0]);
  if (candles.length === 0) return null;
  const first = candles[0][0];
  return {
    timeframe,
    candles,
    // Markers outside the candle range cannot be placed.
    markers: chartMarkers(data, wallets, timeframe).filter((m) => m.time >= first),
    source: { label: `Pool OHLCV (${timeframe})`, url: r.url, fetchedAt: r.fetchedAt },
  };
}

function poolCheck(data: ScanData): PoolCheck {
  const vaults = data.primaryPool ? data.poolBalances?.byPool[data.primaryPool.address] : undefined;
  if (!vaults) return { status: "not-checked" };
  const checkedAt = data.poolBalances!.checkedAt;
  const empty = emptyVault(vaults);
  return empty ? { status: "empty", ...empty, checkedAt } : { status: "funded", checkedAt };
}

export function buildReport(data: ScanData, now: () => number = Date.now): ScanReport {
  const signals = [...buildTradeSignals(data), ...buildMarketSignals(data)];
  const wallets = flaggedWallets(signals);
  const walletSet = new Set(wallets);

  const t = data.token.ok ? data.token.data.data.attributes : null;
  const info = data.info.ok ? data.info.data.data.attributes : null;
  const primary = data.primaryPool ? scanPools(data).find((p) => p.attributes.address === data.primaryPool!.address) : undefined;
  const onChain = poolCheck(data);
  const dex = primary?.relationships?.dex?.data;

  return {
    input: data.input,
    token: {
      address: data.tokenAddress,
      name: t?.name ?? info?.name ?? "Unknown token",
      symbol: t?.symbol ?? info?.symbol ?? "?",
      imageUrl: t?.image_url && !t.image_url.includes("missing") ? t.image_url : null,
      priceUsd: t?.price_usd ?? null,
      fdvUsd: t?.fdv_usd ?? null,
      marketCapUsd: t?.market_cap_usd ?? null,
      volume24hUsd: t?.volume_usd?.h24 ?? null,
      gtScore: info?.gt_score ?? null,
      gtVerified: info?.gt_verified ?? null,
      coingeckoCoinId: t?.coingecko_coin_id ?? null,
      mintAuthority: info?.mint_authority ?? null,
      freezeAuthority: info?.freeze_authority ?? null,
    },
    pool: data.primaryPool ? { ...data.primaryPool, dex: dex && !Array.isArray(dex) ? dex.id : null, onChain } : null,
    signals,
    overall: overallRisk(signals, onChain.status === "empty"),
    charts: [chart(data, "5m", walletSet), chart(data, "1h", walletSet)].filter((c): c is ChartData => c !== null),
    flaggedWallets: wallets,
    generatedAt: new Date(now()).toISOString(),
  };
}
