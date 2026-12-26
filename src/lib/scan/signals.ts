// Turns a scan's raw CoinGecko data into signals. Pure: no I/O, so it is testable and reusable.
// A failed or missing input makes the signal "unavailable" with the reason, never a default score.

import type { CgFailure, CgResult } from "@/lib/coingecko/core";
import { holdersSignal } from "@/lib/signals/holders";
import { pumpSignal } from "@/lib/signals/pump";
import { selfTradingSignal } from "@/lib/signals/selfTrading";
import { normalizeTrades } from "@/lib/signals/trades";
import type { AvailableSignal, Signal, SignalId, Source, UnavailableSignal } from "@/lib/signals/types";
import { uniformSizesSignal } from "@/lib/signals/uniformSizes";
import { volumeLiquiditySignal } from "@/lib/signals/volumeLiquidity";
import { emptyVault } from "@/lib/solana/poolVaults";
import type { TraceCandidate } from "@/lib/solana/trace";

import { scanPools, type ScanData } from "./gather";

export const SIGNAL_META: Record<SignalId, { title: string; annex: string[] }> = {
  "self-trading": { title: "Self-trading round trips", annex: ["A(c)", "A(d)"] },
  "volume-liquidity": { title: "Volume far above liquidity", annex: ["A(a)"] },
  "uniform-sizes": { title: "Repeated near-identical trade sizes", annex: ["A(d)"] },
  "wallet-cluster": { title: "Linked wallets", annex: ["A(c)"] },
  pump: { title: "Run-up followed by reversal or liquidity pull", annex: ["A(e)", "A(b)"] },
  holders: { title: "Trading-holder concentration and holder trend", annex: ["A(b)"] },
};

export function failureReason(f: CgFailure): string {
  switch (f.kind) {
    case "plan":
      return "This CoinGecko endpoint is not included in the configured API plan.";
    case "config":
      return "No CoinGecko API key is configured on the server.";
    case "rate_limited":
      return "CoinGecko rate limit reached; try again in a minute.";
    case "budget":
      return `${f.message}.`;
    case "not_found":
      return "CoinGecko has no data for this token on this endpoint.";
    default:
      return `CoinGecko request failed (${f.message}).`;
  }
}

export function unavailable(id: SignalId, reason: string, sources: Source[] = []): UnavailableSignal {
  return { id, ...SIGNAL_META[id], status: "unavailable", reason, limitations: [], sources };
}

const src = (r: CgResult<unknown>, label: string): Source[] => (r.ok ? [{ label, url: r.url, fetchedAt: r.fetchedAt }] : []);

/** Pools the chain shows to be almost empty, whatever CoinGecko's reserve figure says. */
export function emptyPools(data: ScanData): Set<string> {
  return new Set(Object.entries(data.poolBalances?.byPool ?? {}).flatMap(([pool, v]) => (emptyVault(v) ? [pool] : [])));
}

export function buildTradeSignals(data: ScanData): Signal[] {
  const out: Signal[] = [];
  const { trades, token } = data;

  if (trades.ok) {
    const input = {
      tokenAddress: data.tokenAddress,
      trades: trades.data.trades,
      truncated: trades.data.truncated,
      scope: data.tradeScope,
      sources: trades.data.urls.map((url) => ({
        label: data.tradeScope === "pool" ? "Pool trades (deepest pool)" : "Token trades",
        url,
        fetchedAt: trades.data.fetchedAt,
      })),
    };
    if (normalizeTrades(input.trades, input.tokenAddress).trades.length > 0) {
      out.push(selfTradingSignal(input), uniformSizesSignal(input));
    } else {
      // A score of 0 would read as "assessed and quiet".
      const reason = "CoinGecko lists no trades of this token in the last 24 hours, so there is nothing to assess.";
      out.push(unavailable("self-trading", reason, input.sources), unavailable("uniform-sizes", reason, input.sources));
    }
  } else {
    out.push(unavailable("self-trading", failureReason(trades)), unavailable("uniform-sizes", failureReason(trades)));
  }

  if (token.ok) {
    const pools = scanPools(data);
    const empty = emptyPools(data);
    const sources = src(token, "Token and top pools");
    if (data.otherPools && pools === data.otherPools.pools) sources.push({ label: "Token's pools", url: data.otherPools.url, fetchedAt: data.otherPools.fetchedAt });
    if (empty.size > 0) sources.push({ label: "Solana RPC (pool balances)", url: "https://solana.com/docs/rpc", fetchedAt: data.poolBalances!.checkedAt });
    out.push(volumeLiquiditySignal({ token: token.data.data, pools, emptyPools: empty, fetchedAt: token.fetchedAt, sources }));
  } else {
    out.push(unavailable("volume-liquidity", failureReason(token)));
  }
  return out;
}

export function buildMarketSignals(data: ScanData): Signal[] {
  const { ohlcv5m, ohlcv1h, topTraders, liquidityEvents, info, topHolders, holdersChart } = data;
  const sources = [
    ...(ohlcv5m ? src(ohlcv5m, "Pool OHLCV (5m)") : []),
    ...(ohlcv1h ? src(ohlcv1h, "Pool OHLCV (1h)") : []),
    ...(liquidityEvents ? src(liquidityEvents, "Liquidity events") : []),
    ...src(topTraders, "Top traders"),
  ];
  const pump = pumpSignal({
    ohlcv5m: ohlcv5m?.ok ? ohlcv5m.data.data.attributes.ohlcv_list : null,
    ohlcv1h: ohlcv1h?.ok ? ohlcv1h.data.data.attributes.ohlcv_list : null,
    topTraders: topTraders.ok ? topTraders.data.data.attributes.traders : null,
    // CoinGecko answers 400 for pools on DEXes it does not track liquidity events for.
    liquidityEvents: !liquidityEvents ? null : liquidityEvents.ok ? liquidityEvents.data.data : liquidityEvents.kind === "bad_request" ? "unsupported" : null,
    poolReserveUsd: data.primaryPool?.reserveUsd ?? null,
    poolEmpty: data.primaryPool ? emptyPools(data).has(data.primaryPool.address) : false,
    developerAddress: info.ok ? info.data.data.attributes.developer_address : null,
    sources,
  });

  const holders = holdersSignal({
    info: info.ok ? info.data.data.attributes : null,
    topHolders: topHolders.ok ? topHolders.data.data.attributes.holders : null,
    holdersChart: holdersChart.ok ? holdersChart.data.data.attributes.token_holders_list : null,
    sources: [...src(info, "Token info"), ...src(topHolders, "Top holders"), ...src(holdersChart, "Holders chart")],
  });
  return [pump, holders];
}

/** Wallets the trading signals flagged, strongest first, with their sample transactions. */
export function traceCandidates(signals: Signal[]): TraceCandidate[] {
  const byWallet = new Map<string, { share: number; txs: string[] }>();
  for (const s of signals) {
    if (s.status !== "ok" || (s.id !== "self-trading" && s.id !== "uniform-sizes")) continue;
    for (const row of (s as AvailableSignal).evidence) {
      const wallet = row.wallet as string;
      const share = Number(row.volumeSharePct ?? 0);
      const prev = byWallet.get(wallet) ?? { share: 0, txs: [] };
      byWallet.set(wallet, { share: Math.max(prev.share, share), txs: [...new Set([...prev.txs, ...((row.sampleTxs as string[]) ?? [])])] });
    }
  }
  return [...byWallet]
    .sort((a, b) => b[1].share - a[1].share)
    .map(([wallet, v]) => ({ wallet, sampleTxs: v.txs }));
}
