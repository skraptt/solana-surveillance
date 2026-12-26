// Follow-up of the calibration run: what happened to the same tokens since. For each token it reads the
// deepest pool that existed at scan time: price just before the scan and now (pool candles), its largest
// liquidity removal, and what the pool's vaults hold on chain. Writes docs/calibration/followup.json and
// followup.md. The scans in results.json are not touched.
//
// Usage: npm run followup
// Needs COINGECKO_API_KEY (Analyst plan or higher) in .env.local. About 110 credits. Never writes the key or RPC URL.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import Decimal from "decimal.js";

import { buildFollowUp, renderFollowUp, type FollowUpRun, type FollowUpToken } from "../src/lib/calibration/followup";
import type { CalRun } from "../src/lib/calibration/summary";
import { createCgClient } from "../src/lib/coingecko/core";
import { getLiquidityEvents, getPoolOhlcv, getTokenPools } from "../src/lib/coingecko/endpoints";
import { readPoolVaults } from "../src/lib/solana/poolVaults";
import { createRpc } from "../src/lib/solana/rpc";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const dir = join("docs", "calibration");
const run = JSON.parse(readFileSync(join(dir, "results.json"), "utf8")) as CalRun;
let apiRequests = 0;
const cg = createCgClient({
  apiKey: process.env.COINGECKO_API_KEY?.trim() || undefined,
  fetchImpl: (input, init) => {
    apiRequests += 1;
    return fetch(input, init);
  },
});
const rpc = createRpc({ url: process.env.SOLANA_RPC_URL });
const iso = (s: number) => new Date(s * 1000).toISOString();

const startedAt = new Date().toISOString();
const tokens: FollowUpToken[] = [];
for (const t of run.tokens) {
  const row: FollowUpToken = {
    address: t.address, pool: null, dex: null, priceAtScan: null, priceNow: null, lastCandleAt: null, removal: null, vaults: null, errors: [],
  };
  tokens.push(row);
  const pools = await getTokenPools(cg, t.address);
  if (!pools.ok) {
    row.errors.push(`pools: ${pools.message}`);
    continue;
  }
  const scan = Date.parse(t.scannedAt);
  const p = pools.data.data.find((x) => x.attributes.pool_created_at && Date.parse(x.attributes.pool_created_at) < scan);
  if (!p) {
    row.errors.push("no listed pool existed at scan time");
    continue;
  }
  row.pool = p.attributes.address;
  row.dex = (p.relationships?.dex?.data as { id: string } | undefined)?.id ?? null;
  // Candles are priced in the pool's base token; if ours is the quote side they are not its price.
  const isBase = (p.relationships?.base_token?.data as { id: string } | undefined)?.id === `solana_${t.address}`;
  if (!isBase) row.errors.push("token is the pool's quote side: no price");
  else {
    const before = await getPoolOhlcv(cg, row.pool, "minute", { limit: 1, beforeTimestamp: Math.floor(scan / 1000) });
    const now = await getPoolOhlcv(cg, row.pool, "minute", { limit: 1 });
    if (before.ok) row.priceAtScan = before.data.data.attributes.ohlcv_list[0]?.[4]?.toString() ?? null;
    else row.errors.push(`price at scan: ${before.message}`);
    const last = now.ok ? now.data.data.attributes.ohlcv_list[0] : undefined;
    if (last) [row.priceNow, row.lastCandleAt] = [last[4].toString(), iso(last[0])];
    else row.errors.push(`latest price: ${now.ok ? "no candle" : now.message}`);
  }
  if (t.cohort === "long-tail") {
    const ev = await getLiquidityEvents(cg, row.pool);
    if (ev.ok) {
      const top = ev.data.data
        .filter((e) => e.attributes.kind === "remove")
        .sort((a, b) => new Decimal(b.attributes.volume_in_usd).cmp(a.attributes.volume_in_usd))[0]?.attributes;
      if (top) row.removal = { at: top.block_timestamp, usd: top.volume_in_usd, tx: top.tx_hash };
    } else row.errors.push(`liquidity events: ${ev.message}`);
    try {
      row.vaults = (await readPoolVaults(rpc, [row.pool])).get(row.pool) ?? null;
    } catch (e) {
      row.errors.push(`vaults: ${(e as Error).message}`);
    }
  }
  console.log(t.symbol, row.dex, row.priceAtScan, "→", row.priceNow, row.lastCandleAt, JSON.stringify(row.removal), JSON.stringify(row.vaults), row.errors.join("; "));
}

const out: FollowUpRun = { startedAt, finishedAt: new Date().toISOString(), apiRequests, tokens };
writeFileSync(join(dir, "followup.json"), JSON.stringify({ source: "CoinGecko onchain API (https://www.coingecko.com/en/api) and Solana RPC", ...out }, null, 2) + "\n");
writeFileSync(join(dir, "followup.md"), renderFollowUp(buildFollowUp(run, out)));
console.log(`\n${tokens.length} tokens, ${apiRequests} CoinGecko requests. Wrote ${dir}/followup.json and followup.md`);
