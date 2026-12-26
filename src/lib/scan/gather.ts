// Gathers a scan's raw CoinGecko data with a given client. Framework-free, so the calibration
// script can run the same pipeline as the app; collect.ts wraps it with the server's client.

import type { CgClient, CgFailure } from "@/lib/coingecko/core";
import {
  getHoldersChart,
  getLiquidityEvents,
  getPool,
  getPoolOhlcv,
  getPoolTrades,
  getToken,
  getTokenInfo,
  getTokenPools,
  getTokenTrades,
  getTopHolders,
  getTopTraders,
} from "@/lib/coingecko/endpoints";
import type { Pool } from "@/lib/coingecko/types";
import { READABLE_DEXES, type PoolBalances } from "@/lib/solana/poolVaults";

import { pickPrimaryPool, poolTradesAsPaged } from "./pools";

type R<F extends (...a: never[]) => Promise<unknown>> = Awaited<ReturnType<F>>;

/** Everything the signals need, as raw CoinGecko results. Failed sections stay failures. */
export interface ScanData {
  input: { address: string; resolvedAs: "token" | "pool" };
  tokenAddress: string;
  primaryPool: { address: string; name: string; reserveUsd: string | null } | null;
  token: R<typeof getToken>;
  /** Pools from another endpoint, set when the token response lists none (CoinGecko drops inactive pools there). */
  otherPools: { pools: Pool[]; url: string; fetchedAt: string } | null;
  info: R<typeof getTokenInfo>;
  trades: R<typeof getTokenTrades>;
  /** "pool" when the plan lacks token-level trades and the deepest pool's trades were used instead. */
  tradeScope: "token" | "pool";
  ohlcv5m: R<typeof getPoolOhlcv> | null;
  ohlcv1h: R<typeof getPoolOhlcv> | null;
  topHolders: R<typeof getTopHolders>;
  holdersChart: R<typeof getHoldersChart>;
  topTraders: R<typeof getTopTraders>;
  liquidityEvents: R<typeof getLiquidityEvents> | null;
  /** What the token's pools hold on chain; null when not checked or the RPC gave no answer. */
  poolBalances: PoolBalances | null;
}

export type ReadBalances = (pools: string[]) => Promise<PoolBalances | null>;

/** The token's pools: from the token response, else from the fallback. */
export function scanPools(data: Pick<ScanData, "token" | "otherPools">): Pool[] {
  const listed = data.token.ok ? (data.token.data.included ?? []).filter((x): x is Pool => (x as Pool).type === "pool") : [];
  return listed.length > 0 ? listed : (data.otherPools?.pools ?? []);
}

export type CollectResult = { ok: true; data: ScanData } | { ok: false; error: CgFailure };

/** JSON:API ids look like "solana_<address>". */
function addressFromId(id: string): string {
  return id.startsWith("solana_") ? id.slice("solana_".length) : id;
}

export async function gatherScanData(c: CgClient, address: string, readBalances?: ReadBalances): Promise<CollectResult> {
  let resolvedAs: "token" | "pool" = "token";
  let tokenAddress = address;
  let token = await getToken(c, address);
  let otherPools: ScanData["otherPools"] = null;

  if (!token.ok && token.kind === "not_found") {
    // Maybe the user pasted a pool address: resolve its base token.
    const pool = await getPool(c, address);
    if (!pool.ok) return { ok: false, error: pool.kind === "not_found" ? token : pool };
    const rel = pool.data.data.relationships?.base_token?.data;
    if (!rel || Array.isArray(rel)) {
      return { ok: false, error: { ok: false, kind: "upstream", status: null, message: "Pool has no base token", url: pool.url } };
    }
    resolvedAs = "pool";
    tokenAddress = addressFromId(rel.id);
    token = await getToken(c, tokenAddress);
    otherPools = { pools: [pool.data.data], url: pool.url, fetchedAt: pool.fetchedAt };
  }
  if (!token.ok) return { ok: false, error: token };

  if (!otherPools && scanPools({ token, otherPools }).length === 0) {
    const r = await getTokenPools(c, tokenAddress);
    if (r.ok) otherPools = { pools: r.data.data, url: r.url, fetchedAt: r.fetchedAt };
  }
  const pools = scanPools({ token, otherPools });
  const primary = resolvedAs === "pool" ? (pools.find((p) => p.attributes.address === address) ?? pickPrimaryPool(pools)) : pickPrimaryPool(pools);

  const readable = pools.filter((p) => {
    const dex = p.relationships?.dex?.data;
    return dex && !Array.isArray(dex) && READABLE_DEXES.has(dex.id);
  });

  const [info, tokenTrades, ohlcv5m, ohlcv1h, topHolders, holdersChart, topTraders, liquidityEvents, poolBalances] = await Promise.all([
    getTokenInfo(c, tokenAddress),
    getTokenTrades(c, tokenAddress, { period: "1d", maxPages: 5 }),
    primary ? getPoolOhlcv(c, primary.attributes.address, "minute", { aggregate: 5, limit: 288 }) : null, // 24h
    primary ? getPoolOhlcv(c, primary.attributes.address, "hour", { aggregate: 1, limit: 168 }) : null, // 7d
    getTopHolders(c, tokenAddress),
    getHoldersChart(c, tokenAddress, "30"),
    getTopTraders(c, tokenAddress),
    primary ? getLiquidityEvents(c, primary.attributes.address) : null,
    readBalances && readable.length > 0 ? readBalances(readable.map((p) => p.attributes.address)) : null,
  ]);

  // Plans below Analyst have no token-level trades: fall back to the deepest pool's last 300.
  let trades = tokenTrades;
  let tradeScope: ScanData["tradeScope"] = "token";
  if (!tokenTrades.ok && tokenTrades.kind === "plan" && primary) {
    const pt = await getPoolTrades(c, primary.attributes.address);
    if (pt.ok) {
      trades = poolTradesAsPaged(pt, primary.attributes.address);
      tradeScope = "pool";
    }
  }

  return {
    ok: true,
    data: {
      input: { address, resolvedAs },
      tokenAddress,
      primaryPool: primary
        ? { address: primary.attributes.address, name: primary.attributes.name, reserveUsd: primary.attributes.reserve_in_usd }
        : null,
      token,
      otherPools,
      info,
      trades,
      tradeScope,
      ohlcv5m,
      ohlcv1h,
      topHolders,
      holdersChart,
      topTraders,
      liquidityEvents,
      poolBalances,
    },
  };
}
