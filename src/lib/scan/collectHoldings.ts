import "server-only";

import { cg, getTokensMulti, MULTI_MAX } from "@/lib/coingecko/client";
import { solanaRpc } from "@/lib/solana/client";
import { getHoldings } from "@/lib/solana/holdings";

import { buildHoldingsReport, type HoldingsReport } from "./holdings";

/** Credit budget: at most this many tokens per wallet are priced (one credit per 30). */
export const HOLDINGS_LOOKUP_MAX = 90;

export async function collectHoldings(wallet: string): Promise<HoldingsReport> {
  const rpc = solanaRpc();
  const data = await getHoldings(rpc, wallet);
  const mints = data.holdings.map((h) => h.mint).slice(0, HOLDINGS_LOOKUP_MAX);
  const batches: string[][] = [];
  for (let i = 0; i < mints.length; i += MULTI_MAX) batches.push(mints.slice(i, i + MULTI_MAX));
  const lookups = await Promise.all(batches.map(async (b) => ({ mints: b, result: await getTokensMulti(cg(), b) })));
  return buildHoldingsReport(data, lookups, rpc.label);
}
