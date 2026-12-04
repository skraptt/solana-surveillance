// Typed CoinGecko onchain endpoints for network "solana".
// Every function returns a CgResult: callers must handle failure and show the signal as
// "unavailable" with the reason. Never substitute a default value.

import type { CgClient, CgResult } from "./core";
import type {
  Envelope,
  HoldersChartAttributes,
  IncludedToken,
  LiquidityEvent,
  MegafilterPool,
  OhlcvAttributes,
  Pool,
  Resource,
  TokenInfo,
  Token,
  TopHoldersAttributes,
  TopTradersAttributes,
  Trade,
} from "./types";

export const NETWORK = "solana";
const N = `/networks/${NETWORK}`;

// Cache lifetimes (seconds), per CLAUDE.md.
const TTL_TRADES = 60;
const TTL_MARKET = 60;
const TTL_SLOW = 300;

const enc = encodeURIComponent;

export function getToken(c: CgClient, address: string) {
  return c.get<Envelope<Token, Pool>>(`${N}/tokens/${enc(address)}`, { include: "top_pools" }, { ttlSeconds: TTL_MARKET });
}

/** Market data for up to 30 tokens in one call (one credit). Tokens CoinGecko does not know are simply absent. */
export const MULTI_MAX = 30;
export function getTokensMulti(c: CgClient, addresses: string[]) {
  if (addresses.length === 0 || addresses.length > MULTI_MAX) throw new Error(`getTokensMulti takes 1 to ${MULTI_MAX} addresses`);
  return c.get<Envelope<Token[]>>(`${N}/tokens/multi/${addresses.map(enc).join(",")}`, {}, { ttlSeconds: TTL_MARKET });
}

export function getTokenInfo(c: CgClient, address: string) {
  return c.get<Envelope<TokenInfo>>(`${N}/tokens/${enc(address)}/info`, {}, { ttlSeconds: TTL_SLOW });
}

export function getTokenPools(c: CgClient, address: string) {
  return c.get<Envelope<Pool[]>>(`${N}/tokens/${enc(address)}/pools`, {}, { ttlSeconds: TTL_MARKET });
}

export function getPool(c: CgClient, pool: string) {
  return c.get<Envelope<Pool>>(`${N}/pools/${enc(pool)}`, {}, { ttlSeconds: TTL_MARKET });
}

export type TradingPeriod = "1d" | "7d" | "30d";
export type OhlcvTimeframe = "day" | "hour" | "minute" | "second";

export interface PagedTrades {
  trades: Trade[];
  pages: number;
  /** true if more pages existed but we stopped at maxPages (credit budget). */
  truncated: boolean;
  urls: string[];
  fetchedAt: string;
}

/** Follows meta.next_cursor up to maxPages. Fails if the first page fails; a later failed page ends paging and marks truncated. */
async function paged(
  c: CgClient,
  path: string,
  query: Record<string, string | number | boolean | undefined>,
  maxPages: number,
): Promise<CgResult<PagedTrades>> {
  const trades: Trade[] = [];
  const urls: string[] = [];
  let cursor: string | undefined;
  let fetchedAt = "";
  for (let page = 0; page < maxPages; page++) {
    const r = await c.get<Envelope<Trade[]>>(path, { ...query, cursor }, { ttlSeconds: TTL_TRADES });
    if (!r.ok) {
      if (page === 0) return r;
      return { ok: true, data: { trades, pages: page, truncated: true, urls, fetchedAt }, url: urls[0], fetchedAt, fromCache: false };
    }
    if (page === 0) fetchedAt = r.fetchedAt;
    urls.push(r.url);
    trades.push(...r.data.data);
    const next = r.data.meta?.next_cursor;
    if (!next) {
      return { ok: true, data: { trades, pages: page + 1, truncated: false, urls, fetchedAt }, url: urls[0], fetchedAt, fromCache: r.fromCache };
    }
    cursor = next;
  }
  return { ok: true, data: { trades, pages: maxPages, truncated: true, urls, fetchedAt }, url: urls[0], fetchedAt, fromCache: false };
}

/** Basic plan: last 300 trades in 24h. Anomalous trades are included on purpose. */
export function getPoolTrades(c: CgClient, pool: string) {
  return c.get<Envelope<Trade[]>>(`${N}/pools/${enc(pool)}/trades`, { include_anomalous: true }, { ttlSeconds: TTL_TRADES });
}

/** Analyst+: trades across all pools of a token, paged. */
export function getTokenTrades(c: CgClient, token: string, opts: { period?: TradingPeriod; maxPages?: number } = {}) {
  return paged(
    c,
    `${N}/tokens/${enc(token)}/trades`,
    { include_anomalous: true, trading_period: opts.period ?? "1d", per_page: 300 },
    opts.maxPages ?? 5,
  );
}

/** Analyst+: one wallet's trades, optionally filtered to a token (last 7 days by default). */
export function getWalletTrades(c: CgClient, wallet: string, opts: { token?: string; maxPages?: number } = {}) {
  return paged(
    c,
    `${N}/wallets/${enc(wallet)}/trades`,
    { include_anomalous: true, token: opts.token, per_page: 300 },
    opts.maxPages ?? 1,
  );
}

/** Rows come back newest first. */
export function getPoolOhlcv(
  c: CgClient,
  pool: string,
  timeframe: OhlcvTimeframe,
  opts: { aggregate?: number; limit?: number; beforeTimestamp?: number } = {},
) {
  return c.get<Envelope<Resource<"ohlcv_request_response", OhlcvAttributes>>>(
    `${N}/pools/${enc(pool)}/ohlcv/${timeframe}`,
    { aggregate: opts.aggregate ?? 1, limit: opts.limit ?? 300, before_timestamp: opts.beforeTimestamp, currency: "usd", token: "base" },
    { ttlSeconds: TTL_TRADES },
  );
}

/** Analyst+, beta. Solana caps this at 40. `holders=max` returns only 10 on Solana (checked 2026-12-03), so ask for 40 explicitly. */
export function getTopHolders(c: CgClient, token: string) {
  return c.get<Envelope<Resource<"top_holder", TopHoldersAttributes>>>(
    `${N}/tokens/${enc(token)}/top_holders`,
    { holders: 40, include_pnl_details: true },
    { ttlSeconds: TTL_SLOW },
  );
}

/** Analyst+, beta. */
export function getHoldersChart(c: CgClient, token: string, days: "7" | "30" | "max" = "30") {
  return c.get<Envelope<Resource<"token_holders_snapshot", HoldersChartAttributes>>>(
    `${N}/tokens/${enc(token)}/holders_chart`,
    { days },
    { ttlSeconds: TTL_SLOW },
  );
}

/** Analyst+, beta. Only tokens created after Sep 2023. */
export function getTopTraders(c: CgClient, token: string, sort: "realized_pnl_usd_desc" | "total_sell_usd_desc" = "total_sell_usd_desc") {
  return c.get<Envelope<Resource<"top_trader", TopTradersAttributes>>>(
    `${N}/tokens/${enc(token)}/top_traders`,
    { traders: "max", sort, include_address_label: true },
    { ttlSeconds: TTL_SLOW },
  );
}

/** Analyst+. Only PumpSwap and Meteora DAMM v2 pools; others return 400. */
export function getLiquidityEvents(c: CgClient, pool: string) {
  return c.get<Envelope<LiquidityEvent[]>>(`${N}/pools/${enc(pool)}/liquidity_events`, { per_page: 50 }, { ttlSeconds: TTL_TRADES });
}

/** The screener's filter: long-tail Solana pools with real activity. Shown verbatim in the UI. */
export const SCREEN_FILTER = {
  networks: NETWORK,
  include: "base_token,quote_token,dex",
  fdv_usd_max: 50_000_000,
  reserve_in_usd_min: 5_000,
  reserve_in_usd_max: 1_000_000,
  h24_volume_usd_min: 50_000,
} as const;

export type ScreenSort = "h24_volume_usd_desc" | "pool_created_at_desc";

/** Analyst+: 20 pools per page, one credit per page. */
export function getMegafilter(c: CgClient, sort: ScreenSort, page: number) {
  return c.get<Envelope<MegafilterPool[], IncludedToken>>(`/pools/megafilter`, { ...SCREEN_FILTER, sort, page }, { ttlSeconds: TTL_SLOW });
}
