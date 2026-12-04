import Decimal from "decimal.js";

import type { CgSuccess } from "@/lib/coingecko/core";
import type { PagedTrades } from "@/lib/coingecko/endpoints";
import type { Envelope, Pool, Trade } from "@/lib/coingecko/types";

/** Highest USD reserve wins; pools without a reserve figure rank last. */
export function pickPrimaryPool(pools: Pool[]): Pool | null {
  let best: Pool | null = null;
  let bestReserve = new Decimal(-1);
  for (const p of pools) {
    const r = p.attributes.reserve_in_usd;
    const reserve = r ? new Decimal(r) : new Decimal(-1);
    if (best === null || reserve.gt(bestReserve)) {
      best = p;
      bestReserve = reserve;
    }
  }
  return best;
}

/**
 * Plan fallback: the deepest pool's trades (all paid plans, last 300 in 24h) in the shape of
 * paged token trades. Pool trades carry no pool_address, so it is filled in: the self-trading
 * signal groups same-transaction legs by pool.
 */
export function poolTradesAsPaged(r: CgSuccess<Envelope<Trade[]>>, poolAddress: string): CgSuccess<PagedTrades> {
  const trades = r.data.data.map((t) => ({ ...t, attributes: { ...t.attributes, pool_address: t.attributes.pool_address ?? poolAddress } }));
  return {
    ok: true,
    // 300 is the endpoint's cap: a full page means older trades in the 24h window were not returned.
    data: { trades, pages: 1, truncated: trades.length >= 300, urls: [r.url], fetchedAt: r.fetchedAt },
    url: r.url,
    fetchedAt: r.fetchedAt,
    fromCache: r.fromCache,
  };
}
