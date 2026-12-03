// Records REAL Solana RPC data for the wallet-link signal into tests/fixtures/<label>/wallet-trace.json.
// Candidates come from the recorded token-trades fixture, through the same signals the app uses.
//
// Usage: npm run record-rpc-fixtures -- <label> <token-address>
// Uses SOLANA_RPC_URL from .env.local, or the public RPC. The URL itself is never written.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { selfTradingSignal } from "../src/lib/signals/selfTrading";
import { uniformSizesSignal } from "../src/lib/signals/uniformSizes";
import { traceCandidates } from "../src/lib/scan/signals";
import { createRpc } from "../src/lib/solana/rpc";
import { traceWallets } from "../src/lib/solana/trace";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const [label, token] = process.argv.slice(2);
if (!label || !token || !/^[a-z0-9-]+$/.test(label)) {
  console.error("Usage: npm run record-rpc-fixtures -- <label> <token-address>");
  process.exit(1);
}
const dir = join("tests", "fixtures", label);
const trades = JSON.parse(readFileSync(join(dir, "token-trades.json"), "utf8")).response;
const input = { tokenAddress: token, trades: trades.trades, truncated: trades.truncated, sources: [] };
const candidates = traceCandidates([selfTradingSignal(input), uniformSizesSignal(input)]);
console.log(`${label}: tracing ${Math.min(candidates.length, 10)} of ${candidates.length} flagged wallets`);

const rpc = createRpc({ url: process.env.SOLANA_RPC_URL });
const trace = await traceWallets(rpc, candidates);
writeFileSync(
  join(dir, "wallet-trace.json"),
  JSON.stringify({ capturedAt: trace.fetchedAt, sourceUrls: [`solana-rpc:${trace.rpc}`], response: trace }, null, 2) + "\n",
);
console.log(`  txs: ${Object.keys(trace.txs).length}, fundings:`, Object.values(trace.fundings).map((f) => f.status).join(","), `errors: ${trace.errors.length}`);
