import Decimal from "decimal.js";

import type { Pool } from "@/lib/coingecko/types";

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
