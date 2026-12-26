import type { NextRequest } from "next/server";

import { CG_ATTRIBUTION_URL } from "@/lib/coingecko/client";
import { collectScanData } from "@/lib/scan/collect";
import { buildTradeSignals, traceCandidates } from "@/lib/scan/signals";
import { walletClusterSignal } from "@/lib/signals/walletCluster";
import { checkRequestLimit, limitedResponse } from "@/lib/limit/guard";
import { isSolanaAddress } from "@/lib/solana/address";
import { solanaRpc } from "@/lib/solana/client";
import { traceWallets, type TraceData } from "@/lib/solana/trace";
import { singleFlight } from "@/lib/cache/singleFlight";

// One trace per token at a time, reused for 60s (same lifetime as the cached trades it is built from).
const traces = singleFlight<TraceData>(60_000);

// Tracing over the public RPC (concurrency 1) takes ~30s; leave headroom on the host.
export const maxDuration = 90;

// Separate from /api/scan because tracing wallets over RPC takes several seconds.
// The trade data comes from the same server cache, so this does not re-spend CoinGecko credits within a minute.
export async function GET(req: NextRequest, ctx: RouteContext<"/api/cluster/[address]">) {
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) {
    return Response.json({ error: { kind: "invalid_address", message: "Not a Solana address" } }, { status: 400 });
  }
  const limited = checkRequestLimit(req.headers);
  if (limited) return limitedResponse(limited);

  const scan = await collectScanData(address, { checkPools: false });
  if (!scan.ok) {
    return Response.json({ error: { kind: scan.error.kind, message: scan.error.message } }, { status: scan.error.kind === "budget" ? 429 : 502 });
  }

  const candidates = traceCandidates(buildTradeSignals(scan.data));
  const rpc = solanaRpc();
  const trace = await traces(address, () => traceWallets(rpc, candidates));
  const signal = walletClusterSignal({
    trace,
    sources: [{ label: `Solana RPC (${rpc.label === "public" ? "public endpoint" : "configured endpoint"})`, url: "https://solana.com/docs/rpc", fetchedAt: trace.fetchedAt }],
  });

  return Response.json({ attribution: { text: "Powered by Coingecko API", url: CG_ATTRIBUTION_URL }, signal, rpcErrors: trace.errors.length });
}
