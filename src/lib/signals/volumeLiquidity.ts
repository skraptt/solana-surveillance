// Signal 2: 24h trading volume far above the liquidity that backs it.
// MAR Annex I A(a): transactions that are a significant proportion of daily volume.
//
// Liquidity = the pools' `reserve_in_usd` (both sides of the pool), the figure CoinGecko and
// GeckoTerminal show as "liquidity". The token-level `total_reserve_in_usd` is NOT used for the
// score: it values only the token's own side of each pool (half the pool for 50/50 AMMs; checked
// on 2026-12-03 fixtures), which would double the turnover. It is shown as a separate metric.

import Decimal from "decimal.js";

import type { Pool, Token } from "@/lib/coingecko/types";
import type { AvailableSignal, Source, UnavailableSignal } from "./types";

export const VOLUME_LIQUIDITY = {
  /** score = log10(turnover) / 2, so 1x -> 0, 10x -> 0.5, 100x -> 1. */
  threshold: 0.5, // 10x daily turnover
  maxEvidenceRows: 10,
  /** Below this, a pool counts as drained: a ratio against near-zero liquidity means nothing. */
  minLiquidityUsd: 100,
} as const;

export interface VolumeLiquidityInput {
  token: Token;
  pools: Pool[];
  /** Pools read as almost empty on chain. CoinGecko's reserve for them is out of date and is not used. */
  emptyPools?: ReadonlySet<string>;
  fetchedAt: string;
  sources: Source[];
}

const TITLE = "Volume far above liquidity";
const LIMITATIONS = [
  "New and trending tokens often trade many times their liquidity without any wash trading.",
  "Reserve figures for concentrated-liquidity pools describe the whole position range, not the liquidity near the current price.",
  "Volume and reserves are CoinGecko's 24h rolling figures at the time of the scan, not a fixed calendar day.",
  "Turnover is computed over the token's top pools as returned by CoinGecko; smaller pools are not included.",
];

export function turnoverScore(turnover: Decimal): number {
  if (turnover.lte(1)) return 0;
  return Math.min(1, Decimal.log10(turnover).div(2).toNumber());
}

function dexId(p: Pool): string | null {
  const d = p.relationships?.dex?.data;
  return d && !Array.isArray(d) ? d.id : null;
}

function dec(v: string | null | undefined): Decimal | null {
  if (v === null || v === undefined || v === "") return null;
  return new Decimal(v);
}

export function volumeLiquiditySignal(input: VolumeLiquidityInput): AvailableSignal | UnavailableSignal {
  const a = input.token.attributes;
  const base = { id: "volume-liquidity" as const, title: TITLE, annex: ["A(a)"], limitations: LIMITATIONS, sources: input.sources };

  // Only pools that report both figures enter the ratio.
  let volume = new Decimal(0);
  let reserve = new Decimal(0);
  let counted = 0;
  let drained = 0;
  for (const p of input.pools) {
    const pv = dec(p.attributes.volume_usd?.h24);
    const pr = dec(p.attributes.reserve_in_usd);
    if (pv === null || pr === null) continue;
    if (pr.lt(VOLUME_LIQUIDITY.minLiquidityUsd) || input.emptyPools?.has(p.attributes.address)) {
      drained++;
      continue;
    }
    volume = volume.plus(pv);
    reserve = reserve.plus(pr);
    counted++;
  }
  if (counted === 0) {
    return {
      ...base,
      status: "unavailable",
      reason:
        drained > 0
          ? `The token's pools now hold almost no liquidity (under $${VOLUME_LIQUIDITY.minLiquidityUsd}${input.emptyPools?.size ? ", or almost empty when read on chain" : ""}), so a volume-to-liquidity ratio is not meaningful. Liquidity was likely taken out; see the run-up and liquidity pull signal.`
          : "CoinGecko reports no pool with both 24h volume and liquidity for this token.",
    };
  }

  const tokenVolume = dec(a.volume_usd?.h24);
  const tokenSideReserve = dec(a.total_reserve_in_usd);
  const turnover = volume.div(reserve);
  const scope = counted === 1 ? "top pool" : `top ${counted} pools`;
  const score = turnoverScore(turnover);
  const triggered = score >= VOLUME_LIQUIDITY.threshold;

  const rows = input.pools
    .map((p) => {
      const pa = p.attributes;
      const pv = dec(pa.volume_usd?.h24);
      const empty = input.emptyPools?.has(pa.address) ?? false;
      const pr = empty ? null : dec(pa.reserve_in_usd);
      const tx = pa.transactions?.h24;
      const txCount = tx ? tx.buys + tx.sells : null;
      return {
        pool: pa.address,
        name: empty ? `${pa.name} (almost empty on chain, not counted)` : pa.name,
        dex: dexId(p),
        reserve: pr?.toFixed(2) ?? null,
        volume: pv?.toFixed(2) ?? null,
        turnover: pv && pr && pr.gt(0) ? pv.div(pr).toFixed(2) : null,
        txCount,
        buyers: tx?.buyers ?? null,
        sellers: tx?.sellers ?? null,
        _sort: pv ?? new Decimal(0),
      };
    })
    .sort((x, y) => y._sort.cmp(x._sort))
    .slice(0, VOLUME_LIQUIDITY.maxEvidenceRows)
    .map(({ _sort, ...r }) => r); // eslint-disable-line @typescript-eslint/no-unused-vars

  const t = turnover.toFixed(1);
  return {
    ...base,
    status: "ok",
    score,
    threshold: VOLUME_LIQUIDITY.threshold,
    triggered,
    summary: triggered
      ? `24h volume is ${t}x the liquidity of the token's ${scope}. Turnover this high relative to liquidity is an indicator that a large share of volume may not reflect independent demand.`
      : `24h volume is ${t}x the liquidity of the token's ${scope}, below the 10x level this signal looks for.`,
    metrics: [
      { label: `24h volume (${scope})`, value: volume.toFixed(2), unit: "usd" },
      { label: `Liquidity (${scope})`, value: reserve.toFixed(2), unit: "usd" },
      { label: "Turnover (volume / liquidity)", value: turnover.toFixed(2), unit: "ratio" },
      { label: "24h volume, all pools", value: tokenVolume?.toFixed(2) ?? null, unit: "usd" },
      { label: "Value of the token's own reserves, all pools", value: tokenSideReserve?.toFixed(2) ?? null, unit: "usd" },
    ],
    evidenceColumns: [
      { key: "pool", label: "Pool", unit: "address" },
      { key: "name", label: "Pair", unit: "text" },
      { key: "dex", label: "DEX", unit: "text" },
      { key: "reserve", label: "Liquidity", unit: "usd" },
      { key: "volume", label: "24h volume", unit: "usd" },
      { key: "turnover", label: "Turnover", unit: "ratio" },
      { key: "txCount", label: "24h trades", unit: "count" },
      { key: "buyers", label: "Buyers", unit: "count" },
      { key: "sellers", label: "Sellers", unit: "count" },
    ],
    evidence: rows,
    dataWindow: {
      description: "CoinGecko 24h rolling volume and current liquidity",
      from: new Date(Date.parse(input.fetchedAt) - 86_400_000).toISOString(),
      to: input.fetchedAt,
      records: counted,
      truncated: false,
    },
  };
}
