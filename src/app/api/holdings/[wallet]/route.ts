import type { NextRequest } from "next/server";

import { CG_ATTRIBUTION_URL } from "@/lib/coingecko/client";
import { collectHoldings } from "@/lib/scan/collectHoldings";
import { checkRequestLimit, limitedResponse } from "@/lib/limit/guard";
import { isSolanaAddress } from "@/lib/solana/address";

// Token balances of a wallet (Solana RPC) joined with CoinGecko prices. Read-only: no signature is ever requested.
export async function GET(req: NextRequest, ctx: RouteContext<"/api/holdings/[wallet]">) {
  const { wallet } = await ctx.params;
  if (!isSolanaAddress(wallet)) {
    return Response.json({ error: { kind: "invalid_address", message: "Not a Solana address" } }, { status: 400 });
  }
  const limited = checkRequestLimit(req.headers);
  if (limited) return limitedResponse(limited);
  const report = await collectHoldings(wallet);
  return Response.json({ attribution: { text: "Powered by Coingecko API", url: CG_ATTRIBUTION_URL }, report });
}
