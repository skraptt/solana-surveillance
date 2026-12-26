// Market screener: ranks long-tail Solana tokens from one CoinGecko megafilter response,
// with no extra calls. These are screening indicators that say which tokens deserve a full
// scan. They are not risk signals: no evidence records, only pool-level aggregates. Pure.

import Decimal from "decimal.js";

import type { IncludedToken, MegafilterPool } from "@/lib/coingecko/types";
import { emptyVault, type PoolBalances } from "@/lib/solana/poolVaults";

export const SCREEN = {
  /** Same level as the volume / liquidity signal: 10x daily turnover. */
  turnover: 10,
  /** Average trades per trader in 24h. */
  tradesPerTrader: 10,
  /** Same level as the run-up signal's full price part: +100%. */
  priceChangePct: 100,
  /** Below this a pool counts as drained and turnover is not computed. */
  minReserveUsd: 100,
} as const;

export type ScreenFlag = "turnover" | "repetition" | "run-up";

export interface ScreenRow {
  token: { address: string; symbol: string | null; name: string | null; imageUrl: string | null };
  pool: { address: string; name: string; dex: string | null };
  /** Pools of this token in the screened results; the row shows the most traded one. */
  poolsInResults: number;
  reserveUsd: string | null;
  volume24hUsd: string | null;
  fdvUsd: string | null;
  /** 24h volume / reserve of the shown pool. */
  turnover: string | null;
  trades24h: number;
  /** Unique buyers + unique sellers (a wallet that did both counts twice). */
  traders24h: number;
  tradesPerTrader: string | null;
  priceChange24hPct: string | null;
  poolAgeHours: number | null;
  flags: ScreenFlag[];
  /** Set when the shown pool was read as almost empty on chain; its turnover is then not computed. */
  empty?: { amount: string; unit: string };
}

const rel = (p: MegafilterPool, key: string) => {
  const d = p.relationships?.[key]?.data;
  return d && !Array.isArray(d) ? d.id : null;
};
const stripNetwork = (id: string) => (id.startsWith("solana_") ? id.slice("solana_".length) : id);

export function screenPools(pools: MegafilterPool[], included: IncludedToken[], now: number): ScreenRow[] {
  const tokens = new Map(included.filter((x) => x.type === "token").map((t) => [t.id, t.attributes]));
  const byToken = new Map<string, MegafilterPool[]>();
  for (const p of pools) {
    const id = rel(p, "base_token");
    if (!id) continue;
    byToken.set(id, [...(byToken.get(id) ?? []), p]);
  }

  const rows: ScreenRow[] = [];
  for (const [tokenId, list] of byToken) {
    const vol = (p: MegafilterPool) => new Decimal(p.attributes.volume_usd.h24 ?? "0");
    const p = list.reduce((a, b) => (vol(b).gt(vol(a)) ? b : a));
    const a = p.attributes;
    const t = tokens.get(tokenId);
    const tx = a.transactions.h24;
    const trades = tx.buys + tx.sells;
    const traders = tx.buyers + tx.sellers;
    const reserve = a.reserve_in_usd ? new Decimal(a.reserve_in_usd) : null;
    const turnover = reserve && reserve.gte(SCREEN.minReserveUsd) && a.volume_usd.h24 ? new Decimal(a.volume_usd.h24).div(reserve) : null;
    const tpt = traders > 0 ? new Decimal(trades).div(traders) : null;
    const change = a.price_change_percentage.h24;
    const created = a.pool_created_at ? Date.parse(a.pool_created_at) : NaN;

    const flags: ScreenFlag[] = [];
    if (turnover?.gte(SCREEN.turnover)) flags.push("turnover");
    if (tpt?.gte(SCREEN.tradesPerTrader)) flags.push("repetition");
    if (change !== null && change !== undefined && new Decimal(change).gte(SCREEN.priceChangePct)) flags.push("run-up");

    rows.push({
      token: { address: t?.address ?? stripNetwork(tokenId), symbol: t?.symbol ?? null, name: t?.name ?? null, imageUrl: t?.image_url ?? null },
      pool: { address: a.address, name: a.name, dex: rel(p, "dex") },
      poolsInResults: list.length,
      reserveUsd: a.reserve_in_usd,
      volume24hUsd: a.volume_usd.h24,
      fdvUsd: a.fdv_usd,
      turnover: turnover?.toDecimalPlaces(2).toString() ?? null,
      trades24h: trades,
      traders24h: traders,
      tradesPerTrader: tpt?.toDecimalPlaces(2).toString() ?? null,
      priceChange24hPct: change ?? null,
      poolAgeHours: Number.isNaN(created) ? null : Math.max(0, Math.round((now - created) / 3_600_000)),
      flags,
    });
  }

  return rank(rows);
}

const num = (s: string | null) => (s === null ? new Decimal(-1) : new Decimal(s));
const rank = (rows: ScreenRow[]) =>
  [...rows].sort((x, y) => y.flags.length - x.flags.length || num(y.turnover).cmp(num(x.turnover)) || x.token.address.localeCompare(y.token.address));

/** Marks rows whose pool is almost empty on chain and drops the turnover computed from the outdated reserve. */
export function markEmptyPools(rows: ScreenRow[], balances: PoolBalances | null): ScreenRow[] {
  if (!balances) return rows;
  return rank(
    rows.map((r) => {
      const empty = emptyVault(balances.byPool[r.pool.address]);
      return empty ? { ...r, empty, turnover: null, flags: r.flags.filter((f) => f !== "turnover") } : r;
    }),
  );
}
