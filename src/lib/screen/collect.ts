import "server-only";

import { cg, getMegafilter, type CgFailure, type ScreenSort } from "@/lib/coingecko/client";
import type { IncludedToken, MegafilterPool } from "@/lib/coingecko/types";

import { readPoolBalances } from "@/lib/solana/poolBalances";
import { READABLE_DEXES } from "@/lib/solana/poolVaults";

import { markEmptyPools, screenPools, type ScreenRow } from "./screen";

/** Two pages of 20 pools: 2 credits, cached for 5 minutes. */
export const SCREEN_PAGES = 2;

export type ScreenResult =
  | { ok: true; rows: ScreenRow[]; pools: number; sources: { url: string; fetchedAt: string }[]; incomplete: string | null; fetchedAt: string; poolsChecked: boolean }
  | { ok: false; error: CgFailure };

export async function collectScreen(sort: ScreenSort): Promise<ScreenResult> {
  const c = cg();
  const pools: MegafilterPool[] = [];
  const included: IncludedToken[] = [];
  const sources: { url: string; fetchedAt: string }[] = [];
  let incomplete: string | null = null;
  for (let page = 1; page <= SCREEN_PAGES; page++) {
    const r = await getMegafilter(c, sort, page);
    if (!r.ok) {
      if (page === 1) return { ok: false, error: r };
      incomplete = `Page ${page} failed (${r.message}); showing the first ${pools.length} pools.`;
      break;
    }
    pools.push(...r.data.data);
    included.push(...(r.data.included ?? []));
    sources.push({ url: r.url, fetchedAt: r.fetchedAt });
    if (r.data.data.length < 20) break;
  }
  const fetchedAt = sources[0].fetchedAt;
  const rows = screenPools(pools, included, Date.parse(fetchedAt));
  const balances = await readPoolBalances(rows.filter((r) => r.pool.dex && READABLE_DEXES.has(r.pool.dex)).map((r) => r.pool.address));
  return { ok: true, rows: markEmptyPools(rows, balances), pools: pools.length, sources, incomplete, fetchedAt, poolsChecked: balances !== null };
}
