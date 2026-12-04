import type { NextRequest } from "next/server";

import { checkVerifyLimit, limitedResponse } from "@/lib/limit/guard";
import { looksLikeSignature } from "@/lib/search/resolve";
import { isSolanaAddress } from "@/lib/solana/address";
import { solanaRpc } from "@/lib/solana/client";
import { RpcError } from "@/lib/solana/rpc";
import { chainSummary, type TxWithBalances } from "@/lib/verify/onchain";

// Reads one transaction from the Solana ledger and returns the scanned token's balance changes,
// the signers and the block time. The browser compares them with CoinGecko's trade legs.
// Read-only, no CoinGecko call.
export async function GET(req: NextRequest, ctx: RouteContext<"/api/verify/[tx]">) {
  const { tx } = await ctx.params;
  const mint = req.nextUrl.searchParams.get("mint") ?? "";
  if (!looksLikeSignature(tx) || !isSolanaAddress(mint)) {
    return Response.json({ error: { kind: "invalid_input", message: "Expected a transaction signature and ?mint=<token address>" } }, { status: 400 });
  }
  const limited = checkVerifyLimit(req.headers);
  if (limited) return limitedResponse(limited);

  const rpc = solanaRpc();
  try {
    const t = await rpc.call<TxWithBalances | null>("getTransaction", [tx, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]);
    if (!t) return Response.json({ error: { kind: "not_found", message: "The RPC node returned no transaction for this signature." } }, { status: 404 });
    return Response.json({
      chain: chainSummary(tx, t, mint),
      source: { label: `Solana RPC getTransaction (${rpc.label === "public" ? "public endpoint" : "configured endpoint"})`, fetchedAt: new Date().toISOString() },
    });
  } catch (e) {
    const message = e instanceof RpcError ? e.message : "getTransaction failed";
    return Response.json({ error: { kind: "rpc", message } }, { status: e instanceof RpcError && e.kind === "rate_limited" ? 429 : 502 });
  }
}
