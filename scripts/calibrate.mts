// Calibration run: scans two cohorts of real Solana tokens with the app's own pipeline and records
// how often each signal is raised. Writes docs/calibration/results.json and docs/calibration/README.md.
//
// Usage: npm run calibrate -- [long-tail count, default 18]
// Needs COINGECKO_API_KEY (Analyst plan or higher) in .env.local. Costs about 13 credits per token
// plus 2 for the screener pages: ~400 for the default 30 tokens. The key is never written.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { renderCalibration, type CalRun, type CalToken } from "../src/lib/calibration/summary";
import { createCgClient } from "../src/lib/coingecko/core";
import { getMegafilter } from "../src/lib/coingecko/endpoints";
import type { IncludedToken, MegafilterPool } from "../src/lib/coingecko/types";
import { gatherScanData } from "../src/lib/scan/gather";
import { buildReport } from "../src/lib/scan/report";
import { screenPools } from "../src/lib/screen/screen";
import { readPoolVaults } from "../src/lib/solana/poolVaults";
import { createRpc } from "../src/lib/solana/rpc";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const longTailCount = Number(process.argv[2] ?? 18);

// Deep, widely held Solana tokens. Chosen before the run, not after seeing results.
const ESTABLISHED: [string, string][] = [
  ["JUP", "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"],
  ["BONK", "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"],
  ["WIF", "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"],
  ["RAY", "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R"],
  ["PYTH", "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3"],
  ["JTO", "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL"],
  ["ORCA", "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE"],
  ["W", "85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ"],
  ["POPCAT", "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr"],
  ["RENDER", "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof"],
  ["MEW", "MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5"],
  ["TNSR", "TNSRxcUxoT9xBG3de7PiJyTDYu7kskLqcpddxnEJAS6"],
];

// Quote and wrapped assets the screener may list as a base token; they are not long-tail tokens.
const SKIP = new Set([
  "So11111111111111111111111111111111111111112", // wSOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

let apiRequests = 0;
const client = createCgClient({
  apiKey: process.env.COINGECKO_API_KEY?.trim() || undefined,
  fetchImpl: (input, init) => {
    apiRequests += 1;
    return fetch(input, init);
  },
});

const rpc = createRpc({ url: process.env.SOLANA_RPC_URL });
const readBalances = async (pools: string[]) => {
  try {
    return { checkedAt: new Date().toISOString(), byPool: Object.fromEntries(await readPoolVaults(rpc, pools)) };
  } catch {
    return null;
  }
};

const startedAt = new Date().toISOString();

// Long-tail cohort: the screener's population (megafilter, most traded first, FDV cap), first N tokens.
const pools: MegafilterPool[] = [];
const included: IncludedToken[] = [];
for (const page of [1, 2]) {
  const r = await getMegafilter(client, "h24_volume_usd_desc", page);
  if (!r.ok) {
    console.error(`megafilter page ${page} failed (${r.kind}: ${r.message})`);
    process.exit(1);
  }
  pools.push(...r.data.data);
  included.push(...(r.data.included ?? []));
}
const establishedSet = new Set(ESTABLISHED.map(([, a]) => a));
const longTail = screenPools(pools, included, Date.now())
  .filter((r) => !SKIP.has(r.token.address) && !establishedSet.has(r.token.address))
  .slice(0, longTailCount)
  .map((r) => [r.token.symbol ?? "?", r.token.address] as [string, string]);

const targets: { cohort: string; symbol: string; address: string }[] = [
  ...ESTABLISHED.map(([symbol, address]) => ({ cohort: "established", symbol, address })),
  ...longTail.map(([symbol, address]) => ({ cohort: "long-tail", symbol, address })),
];

const tokens: CalToken[] = [];
for (const t of targets) {
  const scannedAt = new Date().toISOString();
  const r = await gatherScanData(client, t.address, readBalances);
  if (!r.ok) {
    console.log(`${t.cohort.padEnd(11)} ${t.symbol.padEnd(10)} scan failed: ${r.error.kind} ${r.error.message}`);
    tokens.push({ ...t, scannedAt, fdvUsd: null, volume24hUsd: null, poolReserveUsd: null, error: `${r.error.kind}: ${r.error.message}`, signals: [], overall: null });
    continue;
  }
  const rep = buildReport(r.data);
  tokens.push({
    cohort: t.cohort,
    address: t.address,
    symbol: rep.token.symbol || t.symbol,
    scannedAt,
    fdvUsd: rep.token.fdvUsd,
    volume24hUsd: rep.token.volume24hUsd,
    poolReserveUsd: rep.pool?.reserveUsd ?? null,
    error: null,
    signals: rep.signals.map((s) =>
      s.status === "ok"
        ? { id: s.id, status: "ok", score: s.score, threshold: s.threshold, triggered: s.triggered, reason: null, window: s.dataWindow.description }
        : { id: s.id, status: "unavailable", score: null, threshold: null, triggered: false, reason: s.reason, window: null },
    ),
    overall: { score: rep.overall.score, level: rep.overall.level, counted: rep.overall.counted },
  });
  const raised = rep.signals.filter((s) => s.status === "ok" && s.triggered).map((s) => s.id);
  console.log(`${t.cohort.padEnd(11)} ${(rep.token.symbol || t.symbol).padEnd(10)} ${rep.overall.level.padEnd(9)} raised: ${raised.join(", ") || "none"}`);
}

const run: CalRun = {
  startedAt,
  finishedAt: new Date().toISOString(),
  apiRequests,
  cohorts: [
    { id: "established", label: "Established", selection: "deep, widely held Solana tokens chosen before the run (see `scripts/calibrate.mts`)." },
    {
      id: "long-tail",
      label: "Long tail",
      selection: `the first ${longTail.length} tokens the screener lists (CoinGecko megafilter, most traded in 24 h, FDV under $50M), excluding SOL, USDC, USDT and the established cohort.`,
    },
  ],
  tokens,
};

const dir = join("docs", "calibration");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "results.json"), JSON.stringify({ source: "CoinGecko onchain API (https://www.coingecko.com/en/api)", ...run }, null, 2) + "\n");
writeFileSync(join(dir, "README.md"), renderCalibration(run));
console.log(`\n${tokens.length} tokens, ${apiRequests} CoinGecko requests. Wrote ${dir}/README.md and results.json`);
