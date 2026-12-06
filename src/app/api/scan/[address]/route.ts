import type { NextRequest } from "next/server";

import { CG_ATTRIBUTION_URL } from "@/lib/coingecko/client";
import { collectScanData } from "@/lib/scan/collect";
import { buildReport } from "@/lib/scan/report";
import { checkRequestLimit, limitedResponse } from "@/lib/limit/guard";
import { isSolanaAddress } from "@/lib/solana/address";

const STATUS_BY_KIND = {
  config: 500,
  plan: 502,
  not_found: 404,
  rate_limited: 429,
  bad_request: 400,
  upstream: 502,
  network: 504,
  budget: 429,
} as const;

// Returns the token report: signals with evidence, overall risk, chart data.
// The browser never calls CoinGecko itself. Wallet links come from /api/cluster (slow RPC).
export async function GET(req: NextRequest, ctx: RouteContext<"/api/scan/[address]">) {
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) {
    return Response.json({ error: { kind: "invalid_address", message: "Not a Solana address" } }, { status: 400 });
  }
  const limited = checkRequestLimit(req.headers);
  if (limited) return limitedResponse(limited);

  const result = await collectScanData(address);
  if (!result.ok) {
    const { kind, message, url } = result.error;
    return Response.json({ error: { kind, message, source: url } }, { status: STATUS_BY_KIND[kind] });
  }

  return Response.json({ attribution: { text: "Powered by Coingecko API", url: CG_ATTRIBUTION_URL }, report: buildReport(result.data) });
}
