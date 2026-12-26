// Loads recorded REAL CoinGecko responses (see scripts/record-fixtures.mts).
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { PagedTrades } from "@/lib/coingecko/endpoints";
import type { Envelope, Pool, Token } from "@/lib/coingecko/types";
import type { Source } from "@/lib/signals/types";

export const TOKENS = {
  jup: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  "pumpfun-mars": "DunRxusqQj6xrqyaTEQ55hPVNPxpzYVobpGU5JFYpump",
  "suspicious-qtc": "BBKiikVgRGe4SMdekKUGQ3AKqwJ8xdM1nfD2gtHDANbr",
} as const;
export type FixtureName = keyof typeof TOKENS;

interface Fixture<T> {
  capturedAt: string;
  sourceUrls: string[];
  response: T;
}

export function fixture<T>(name: FixtureName | "megafilter", file: string): Fixture<T> {
  return JSON.parse(readFileSync(join(__dirname, "..", "fixtures", name, `${file}.json`), "utf8"));
}

export function sourcesOf(f: Fixture<unknown>, label: string): Source[] {
  return f.sourceUrls.map((url) => ({ label, url, fetchedAt: f.capturedAt }));
}

export function tradesInput(name: FixtureName) {
  const f = fixture<PagedTrades>(name, "token-trades");
  return { tokenAddress: TOKENS[name], trades: f.response.trades, truncated: f.response.truncated, sources: sourcesOf(f, "Token trades") };
}

export function tokenInput(name: FixtureName) {
  const f = fixture<Envelope<Token, Pool>>(name, "token");
  const pools = (f.response.included ?? []).filter((x): x is Pool => (x as Pool).type === "pool");
  return { token: f.response.data, pools, fetchedAt: f.capturedAt, sources: sourcesOf(f, "Token and top pools") };
}

import { existsSync } from "node:fs";

import type { LiquidityEvent, OhlcvAttributes, Resource, TokenInfo, TopHoldersAttributes, TopTradersAttributes, HoldersChartAttributes } from "@/lib/coingecko/types";

function has(name: FixtureName, file: string) {
  return existsSync(join(__dirname, "..", "fixtures", name, `${file}.json`));
}

export function pumpInput(name: FixtureName) {
  const ohlcv = (f: string) => fixture<Envelope<Resource<string, OhlcvAttributes>>>(name, f).response.data.attributes.ohlcv_list;
  const tok = tokenInput(name);
  const pool = [...tok.pools].sort((a, b) => Number(b.attributes.reserve_in_usd) - Number(a.attributes.reserve_in_usd))[0];
  const info = fixture<Envelope<TokenInfo>>(name, "info").response.data.attributes;
  return {
    ohlcv5m: ohlcv("ohlcv-5m"),
    ohlcv1h: ohlcv("ohlcv-1h"),
    topTraders: fixture<Envelope<Resource<string, TopTradersAttributes>>>(name, "top-traders").response.data.attributes.traders,
    // JUP's pool is not on a DEX CoinGecko tracks liquidity events for (the API returned 400).
    liquidityEvents: has(name, "liquidity-events")
      ? fixture<Envelope<LiquidityEvent[]>>(name, "liquidity-events").response.data
      : ("unsupported" as const),
    poolReserveUsd: pool.attributes.reserve_in_usd,
    developerAddress: info.developer_address,
    sources: [],
  };
}

export function holdersInput(name: FixtureName) {
  return {
    info: fixture<Envelope<TokenInfo>>(name, "info").response.data.attributes,
    topHolders: fixture<Envelope<Resource<string, TopHoldersAttributes>>>(name, "top-holders").response.data.attributes.holders,
    holdersChart: fixture<Envelope<Resource<string, HoldersChartAttributes>>>(name, "holders-chart").response.data.attributes.token_holders_list,
    sources: [],
  };
}

import type { CgResult } from "@/lib/coingecko/core";
import type { ScanData } from "@/lib/scan/gather";

/** Rebuilds the ScanData the app would have collected, from the recorded responses. */
export function scanData(name: FixtureName): ScanData {
  const ok = <T,>(file: string): CgResult<T> => {
    if (!has(name, file)) return { ok: false, kind: "bad_request", status: 400, message: "not tracked", url: `fixture:${file}` };
    const f = fixture<T>(name, file);
    return { ok: true, data: f.response, url: f.sourceUrls[0], fetchedAt: f.capturedAt, fromCache: false };
  };
  const tok = tokenInput(name);
  const pool = [...tok.pools].sort((a, b) => Number(b.attributes.reserve_in_usd) - Number(a.attributes.reserve_in_usd))[0];
  return {
    input: { address: TOKENS[name], resolvedAs: "token" },
    tokenAddress: TOKENS[name],
    primaryPool: { address: pool.attributes.address, name: pool.attributes.name, reserveUsd: pool.attributes.reserve_in_usd },
    token: ok("token"),
    otherPools: null,
    info: ok("info"),
    trades: ok("token-trades"),
    tradeScope: "token",
    ohlcv5m: ok("ohlcv-5m"),
    ohlcv1h: ok("ohlcv-1h"),
    topHolders: ok("top-holders"),
    holdersChart: ok("holders-chart"),
    topTraders: ok("top-traders"),
    liquidityEvents: ok("liquidity-events"),
    poolBalances: null,
  } as ScanData;
}
