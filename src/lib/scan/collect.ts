import "server-only";

import { cg } from "@/lib/coingecko/client";

import { gatherScanData, type CollectResult } from "./gather";

export type { CollectResult, ScanData } from "./gather";

export function collectScanData(address: string): Promise<CollectResult> {
  return gatherScanData(cg(), address);
}
