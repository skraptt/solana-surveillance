import type { NextRequest } from "next/server";

import { looksLikeSignature, resolveQuery, type AccountInfo } from "@/lib/search/resolve";
import { isSolanaAddress } from "@/lib/solana/address";
import { solanaRpc } from "@/lib/solana/client";

// Global search: one getAccountInfo call tells a wallet from a token mint, a token account or a pool.
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (looksLikeSignature(q) || !isSolanaAddress(q)) return Response.json(resolveQuery(q));

  try {
    const res = await solanaRpc().call<{ value: AccountInfo | null }>("getAccountInfo", [q, { encoding: "jsonParsed", commitment: "confirmed" }]);
    return Response.json(resolveQuery(q, res.value));
  } catch (e) {
    return Response.json({
      kind: "unresolved",
      message: `Could not look up the account on Solana (${(e as Error).message}).`,
      options: [
        { label: "Scan as a token or pool", href: `/token/${q}` },
        { label: "List tokens held by this wallet", href: `/wallet/${q}` },
      ],
    });
  }
}
