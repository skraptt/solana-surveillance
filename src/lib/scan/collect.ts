import "server-only";

import { cg } from "@/lib/coingecko/client";
import { readPoolBalances } from "@/lib/solana/poolBalances";

import { gatherScanData, type CollectResult } from "./gather";

export type { CollectResult, ScanData } from "./gather";

/** `checkPools: false` skips the on-chain pool check, for callers that only need the trades. */
export function collectScanData(address: string, { checkPools = true } = {}): Promise<CollectResult> {
  return gatherScanData(cg(), address, checkPools ? readPoolBalances : undefined);
}
