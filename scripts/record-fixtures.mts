// Records REAL CoinGecko responses into tests/fixtures/<label>/ for signal unit tests.
// Each file keeps the capture time and the source URL(s), never the API key.
//
// Usage: npm run record-fixtures -- <label> <token-address> [<label> <token-address> ...]
// Needs COINGECKO_API_KEY in .env.local. Costs roughly 15 credits per token.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { createCgClient, type CgResult } from "../src/lib/coingecko/core";
import {
  getHoldersChart,
  getLiquidityEvents,
  getPoolOhlcv,
  getPoolTrades,
  getToken,
  getTokenInfo,
  getTokenTrades,
  getTopHolders,
  getTopTraders,
} from "../src/lib/coingecko/endpoints";
import type { Pool } from "../src/lib/coingecko/types";
import { pickPrimaryPool } from "../src/lib/scan/pools";
import { isSolanaAddress } from "../src/lib/solana/address";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const args = process.argv.slice(2);
if (args.length === 0 || args.length % 2 !== 0) {
  console.error("Usage: npm run record-fixtures -- <label> <token-address> [...]");
  process.exit(1);
}

const client = createCgClient({ apiKey: process.env.COINGECKO_API_KEY?.trim() || undefined });

function save(dir: string, name: string, r: CgResult<unknown>) {
  const file = join(dir, `${name}.json`);
  if (!r.ok) {
    console.warn(`  ${name}: FAILED (${r.kind}${r.status ? ` ${r.status}` : ""}: ${r.message}) - not saved`);
    return;
  }
  const sourceUrls = (r.data as { urls?: string[] }).urls ?? [r.url];
  writeFileSync(file, JSON.stringify({ capturedAt: r.fetchedAt, sourceUrls, response: r.data }, null, 2) + "\n");
  console.log(`  ${name}: saved`);
}

for (let i = 0; i < args.length; i += 2) {
  const [label, address] = [args[i], args[i + 1]];
  if (!/^[a-z0-9-]+$/.test(label) || !isSolanaAddress(address)) {
    console.error(`Skipping "${label}" "${address}": label must be [a-z0-9-], address must be base58`);
    continue;
  }
  const dir = join("tests", "fixtures", label);
  console.log(`${label} (${address})`);

  const token = await getToken(client, address);
  if (token.ok) mkdirSync(dir, { recursive: true });
  save(dir, "token", token);
  if (!token.ok) continue;

  const pools = (token.data.included ?? []).filter((x): x is Pool => (x as Pool).type === "pool");
  const pool = pickPrimaryPool(pools)?.attributes.address;

  const results = await Promise.all([
    getTokenInfo(client, address).then((r) => ["info", r] as const),
    getTokenTrades(client, address, { maxPages: 5 }).then((r) => ["token-trades", r] as const),
    getTopHolders(client, address).then((r) => ["top-holders", r] as const),
    getHoldersChart(client, address, "30").then((r) => ["holders-chart", r] as const),
    getTopTraders(client, address).then((r) => ["top-traders", r] as const),
    ...(pool
      ? [
          getPoolTrades(client, pool).then((r) => ["pool-trades", r] as const),
          getPoolOhlcv(client, pool, "minute", { aggregate: 5, limit: 288 }).then((r) => ["ohlcv-5m", r] as const),
          getPoolOhlcv(client, pool, "hour", { aggregate: 1, limit: 168 }).then((r) => ["ohlcv-1h", r] as const),
          getLiquidityEvents(client, pool).then((r) => ["liquidity-events", r] as const),
        ]
      : []),
  ]);
  for (const [name, r] of results) save(dir, name, r);
}
