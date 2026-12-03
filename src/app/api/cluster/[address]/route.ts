import type { NextRequest } from "next/server";

import { CG_ATTRIBUTION_URL } from "@/lib/coingecko/client";
import { collectScanData } from "@/lib/scan/collect";
import { buildTradeSignals, traceCandidates } from "@/lib/scan/signals";
import { walletClusterSignal } from "@/lib/signals/walletCluster";
import { isSolanaAddress } from "@/lib/solana/address";
import { solanaRpc } from "@/lib/solana/client";
import { traceWallets } from "@/lib/solana/trace";

// Separate from /api/scan because tracing wallets over RPC takes several seconds.
// The trade data comes from the same server cache, so this does not re-spend CoinGecko credits within a minute.
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/cluster/[address]">) {
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) {
    return Response.json({ error: { kind: "invalid_address", message: "Not a Solana address" } }, { status: 400 });
  }

  const scan = await collectScanData(address);
  if (!scan.ok) {
    return Response.json({ error: { kind: scan.error.kind, message: scan.error.message } }, { status: 502 });
  }

  const candidates = traceCandidates(buildTradeSignals(scan.data));
  const rpc = solanaRpc();
  const trace = await traceWallets(rpc, candidates);
  const signal = walletClusterSignal({
    trace,
    sources: [{ label: `Solana RPC (${rpc.label === "public" ? "public endpoint" : "configured endpoint"})`, url: "https://solana.com/docs/rpc", fetchedAt: trace.fetchedAt }],
  });

  return Response.json({ attribution: { text: "Data: CoinGecko", url: CG_ATTRIBUTION_URL }, signal, rpcErrors: trace.errors.length });
}
