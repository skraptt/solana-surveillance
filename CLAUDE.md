# Long-tail Solana market surveillance (hackathon entry)

Entry for the CoinGecko x Superteam "Long Tail" hackathon (Solana), **Analytics track** (moved
from Trading on 2026-12-05).
Deadline: Dec 12–15, 2026. Judged on: usefulness, CoinGecko data driving the product,
end-to-end execution (a judge runs it from the README), real Solana integration,
clear UX plus a 3-minute demo. Track lens: **is the insight original and accurate, and would people
share it?** The shareable insight is `/study` (built from `docs/calibration/results.json`, with its
own OG image); the numbers must be correct and risk must be visible.

Product: MAR Annex I-style surveillance for long-tail Solana tokens. The user pastes a
token or pool address, or connects Phantom to scan the tokens they hold, and gets
**risk signals** for wash trading and pump-and-dump, each shown with its evidence.

## Hard rules (breaking one = disqualification or a wrong product)

1. **No secrets in git.** `COINGECKO_API_KEY` and `SOLANA_RPC_URL` live in `.env.local`
   (gitignored). Ship `.env.example` with empty values. Before every commit, check that
   `git diff --cached` contains no key. Never put a key in a `NEXT_PUBLIC_*` variable.
2. **CoinGecko is called only on the server**, from route handlers and server modules under
   `src/lib/coingecko/` (start that file with `import "server-only"`). The browser never
   sees the key and never calls pro-api.coingecko.com directly.
3. **No fabricated data.** Every number on screen comes from a real API response or is
   computed from one. No mock data in the UI path, no placeholder scores. If an endpoint
   fails or the plan lacks access, the signal shows **"unavailable"** and the reason. It
   never shows a default value. Test fixtures live only in `tests/fixtures/`. Each fixture
   is a recorded real response and carries its capture time and source URL. Hand-built trades
   for logic edge cases live only in `tests/signals/synthetic.ts`, never in fixtures or the app.
4. **Wording is "signal", never "detected".** Do not write "manipulation detected", "scam",
   "wash trader" or "rug" as a verdict. Write "risk signal", "indicator", "pattern consistent
   with". Every signal card says what the data **cannot** prove.
5. **Every signal returns** `{ id, score (0–1), threshold, triggered, evidence[], dataWindow,
   sources[], limitations[] }`. `evidence` holds raw records (tx hashes, wallets, amounts,
   timestamps) that a judge can click through to Solscan. A score without evidence must not
   be shown.
6. **CoinGecko attribution** wherever its data appears: "Powered by Coingecko API" linked to
   https://www.coingecko.com/en/api (the brand attribution guide's wording for API data), next to the
   data: token page, each signal card, charts and the footer (`CoinGeckoAttribution` in `links.tsx`).
   Never imply a partnership or endorsement.
7. **Correct numbers:** CoinGecko returns amounts and prices as **strings**. Parse them with a
   decimal library (`decimal.js`), never `parseFloat`, for anything that is summed or compared
   with a threshold. Display with explicit units (USD, token, %), and show the data window
   ("last 300 trades, 19:41–21:00 UTC").
8. Network id is always `"solana"`.

## CoinGecko API facts (verified 2026-12-03 against docs.coingecko.com and live responses)

Base: `https://pro-api.coingecko.com/api/v3/onchain`. Header: `x-cg-pro-api-key`.
Demo keys (`COINGECKO_API_KEY_TYPE=demo`): `https://api.coingecko.com/api/v3/onchain`, header
`x-cg-demo-api-key`; keyless calls get 401. Demo has token, info, pools, pool, pool trades (last 300),
OHLCV, tokens/multi; `notOnDemo()` in core.ts skips the Analyst+ paths without a request.
JSON:API envelope: `{ data, included?, meta? }`. Paging uses an opaque `meta.next_cursor`.

| Use | Path | Plan | Notes |
|---|---|---|---|
| Token market data | `/networks/solana/tokens/{addr}?include=top_pools` | all paid | price, fdv, `total_reserve_in_usd`, `volume_usd.h24`, `launchpad_details`. **No** gt_score or holders here |
| Token info | `/networks/solana/tokens/{addr}/info` | all paid | `gt_score`, `gt_score_details`, `holders {count, distribution_percentage}` (beta), `mint_authority`, `freeze_authority`, `is_honeypot`, `developer_address`, `developer_holding_percentage` |
| Top pools for a token | `/networks/solana/tokens/{addr}/pools` | all paid | |
| Pool detail | `/networks/solana/pools/{pool}` | all paid | `reserve_in_usd`, `volume_usd.{m5..h24}`, `transactions.{..}.{buys,sells,buyers,sellers}`, `locked_liquidity_percentage` |
| Pool trades | `/networks/solana/pools/{pool}/trades` | all paid | Basic tier: the last 300 trades in the past 24h. `trading_period`, `per_page`, `cursor` need Analyst+ |
| Pool trades by range | `.../pools/{pool}/trades/range?from&to` | Analyst+ | window ≤ 30 days |
| Token trades (all pools) | `/networks/solana/tokens/{addr}/trades` | Analyst+ | adds `pool_address`, `pool_dex` |
| Wallet trades | `/networks/solana/wallets/{wallet}/trades` | Analyst+ | `token` filter, last 7 days by default |
| Pool OHLCV | `/networks/solana/pools/{pool}/ohlcv/{day\|hour\|minute\|second}` | all paid | `aggregate` (minute: 1, 5, 15), `limit` ≤ 1000, `before_timestamp`. Rows are `[ts, o, h, l, c, vol]` **numbers, newest first** |
| Top holders | `/networks/solana/tokens/{addr}/top_holders?holders=40` | Analyst+, beta | **Solana max 40.** Per holder: `rank, address, label, amount, percentage, value`, plus pnl fields with `include_pnl_details=true` |
| Holders chart | `/networks/solana/tokens/{addr}/holders_chart?days=7\|30\|max` | Analyst+, beta | `token_holders_list: [[ts, count]]` |
| Top traders | `/networks/solana/tokens/{addr}/top_traders` | Analyst+, beta | buy/sell counts and USD, realized pnl. Only tokens created after Sep 2023 |
| Liquidity events | `/networks/solana/pools/{pool}/liquidity_events` | Analyst+ | Solana only, PumpSwap and Meteora DAMM v2 only, data from May 2026 |
| Multi-token market data | `/networks/solana/tokens/multi/{a,b,...}` | all paid | ≤ 30 addresses, one credit. Unknown mints are simply absent (28 of 30 returned for a real wallet) |
| Megafilter | `/pools/megafilter?networks=solana` | Analyst+ | 20 per page, paged with `page` (`meta`/`links` are null). The `no_honeypot` check is **not supported on Solana**. Without an FDV cap, SOL/USDC on prop AMMs (humidifi) shows absurd turnover: the screener sends `fdv_usd_max` |

Our key is on the **Analyst plan or higher**, so all endpoints above are in use. A judge's key may be
on a lower plan, so the client detects the plan (a 401/403 on an Analyst+ endpoint) and marks the
affected signals "unavailable on this API plan". Credit budget: about 25 calls per scan
(token trades capped at 5 pages × 300, wallet trades for at most 10 wallets).

Gotchas:
- **Trade `kind` is relative to each pool's base token**, not to the scanned token. In pools where
  the token is the quote side it is reversed (246 of 1,500 JUP trades). Derive buy/sell from
  `to_token_address` / `from_token_address` (see `src/lib/signals/trades.ts`).
- **Token-level `total_reserve_in_usd` values only the token's own side of each pool** (half of
  the pool liquidity for 50/50 AMMs). "Liquidity" in the UI and in signal 2 = pools' `reserve_in_usd`.
- **Pool `reserve_in_usd` can stay at its last value after a pool is emptied** (cooked: $157k shown, 0.000002
  SOL in the vault, 2026-12-26). `src/lib/solana/poolVaults.ts` reads the real balances (PumpSwap, DAMM v2) in
  two RPC calls; scans and the screener use it with a 5 s limit and show "not checked" without an answer.
- **`tokens/{addr}?include=top_pools` drops inactive pools**; `/tokens/{addr}/pools` still lists them (one extra
  credit, only when the first list is empty).
- One Solana tx can hold a buy and a sell: same pool means an atomic round trip, different pools
  means aggregator routing.
- Trades are attributed to `tx_from_address` (first signer). In multi-signer txs a leg can move
  through a co-signer's account (QTC: 10 of 11 sampled pairs, 2026-12-04). Multi-hop routes move the
  token only between pool vaults. `npm run verify-accuracy` checks this on-chain (docs/accuracy/).
- Top-holder amounts can lag the chain on actively traded tokens even when `last_updated_at` is fresh
  (MARS: 7 of 10 off, identical amounts across runs 3 min apart, 2026-12-04).
- Trade fields: `tx_from_address`, `kind` (buy/sell), `volume_in_usd`, `from/to_token_amount`,
  `block_timestamp`, `tx_hash`, `is_anomalous`. **Trades flagged anomalous are excluded by
  default.** Surveillance must request `include_anomalous=true` and show the flag.
- 300 trades can cover just over an hour on an active pool (JUP/SOL on 2026-12-03:
  19:41–21:00 UTC). Always show the actual covered window.
- `top_holders?holders=max` returns only **10** on Solana, despite the docs. Send `holders=40`.
- Token trades: 5 pages × 300 = 1,500 trades covered only **5 minutes** of JUP. For busy tokens the
  1d period is not reached; `truncated: true` and the real window must be shown on the card.
- Solana holder buckets: `top_10`, `11_20`, `21_40`, `rest` (% of total supply, includes CEX
  and treasury wallets).
- Every 200 response costs one credit. Cache responses on the server (60s for trades, 5 min
  for info and holders). The public site is guarded by a per-IP limit (`src/lib/limit/guard.ts`,
  30 per 10 min on every credit-spending page and API) and a daily request cap in the client
  (`COINGECKO_DAILY_CREDIT_BUDGET`, default 5000, failure kind `"budget"`). New entry points that
  spend credits must call `checkRequestLimit`.

## Signals → MAR Annex I indicators

Annex I lists indicators that "shall not necessarily be deemed, in themselves, to constitute
market manipulation". Present them that way. Note in the UI: most tokens are crypto-assets,
not MAR financial instruments. The binding EU regime for crypto-assets is MiCA Art. 91. We
use Annex I as a well-known indicator framework.

| # | Signal | Annex I |
|---|---|---|
| 1 | Self-trading: one wallet buys and sells inside a short window, net position ≈ 0 | A(c) no change in beneficial ownership, A(d) |
| 2 | Volume / liquidity ratio anomaly | A(a) |
| 3 | Repeated identical sizes, round trips | A(d) position reversals |
| 4 | Linked wallets: co-signed txs, direct SOL transfers, shared first funder (RPC) | A(c) linked persons |
| 5 | Price and volume spike, then early buyers or top holders sell | A(e) concentrated then reversed, A(b) |
| 6 | Concentration in top holders that trade (DEX trades on record) plus falling holder count | A(b) |

A(f) (order book spoofing) and A(g) (reference price) do not apply to AMM pools. Say so in
the UI instead of hiding it.

## Solana RPC facts (verified 2026-12-03)

- `getTransaction` needs `maxSupportedTransactionVersion: 1`: version-1 transactions exist and are
  rejected with version 0.
- Wash-trading bots co-sign: QTC's 8 wallets each appear as **signers of each other's trades**.
  Co-signing needs both private keys, so it is the strongest link and is cheap to check from the
  sample trade txs we already have.
- Tracing a bot's first funder rarely works: QTC wallets had >10,000 signatures in <12h. Shown as
  "history too long to trace", never as "no funder".
- The public RPC (`api.mainnet-beta.solana.com`) rate-limits bursts: concurrency 1 and a smaller
  budget (2 txs, 1 history page per wallet); the QTC cluster route takes ~27s there. A configured
  `SOLANA_RPC_URL` (e.g. Helius) gets concurrency 8 and the full budget.
- `npm run record-rpc-fixtures -- <label> <token>` records `wallet-trace.json` (the URL is never written).

## Stack

Next.js App Router + TypeScript (strict), Tailwind, deploy on Vercel. Solana: our own minimal JSON-RPC
client (`src/lib/solana/rpc.ts`) and Phantom's injected provider (`connect()` for the public key only,
never a signature). Wallet holdings: `getTokenAccountsByOwner` for Token and Token-2022, then tokens/multi. Charts: lightweight-charts (price with markers). Cluster graph: own deterministic force layout
(`src/lib/graph/layout.ts`) drawn as SVG. Tests: vitest. Signal functions are **pure**
(input: parsed API data; output: a Signal) and get unit tests against recorded real fixtures.

## Commands

npm (no pnpm on this machine; judges also get plain npm).

- `npm run dev`: dev server on :3000
- `npm test`: vitest (unit tests, no network)
- `npm run typecheck`: `next typegen` then `tsc` (route types such as `RouteContext` come from typegen)
- `npm run lint`, `npm run build`
- `npm run calibrate -- [n]`: scans 12 established + n (default 18) screener tokens with the app's
  pipeline (`src/lib/scan/gather.ts`) and writes `docs/calibration/` (~400 credits)
- `npm run followup`: looks up the calibration tokens again (price, liquidity removals, on-chain pool
  vaults) and writes `docs/calibration/followup.{json,md}`, which `/study` reads (~110 credits)
- `npm run record-fixtures -- <label> <token-address> ...`: records real responses into
  `tests/fixtures/<label>/` (needs the key in `.env.local`, about 15 credits per token)

Layout: `src/lib/coingecko/core.ts` (framework-free transport, cache, error kinds),
`endpoints.ts` (typed calls), `client.ts` (server-only, reads the key). `src/lib/scan/collect.ts`
gathers a scan's raw data; `src/app/api/scan/[address]/route.ts` serves it. Code imported by
scripts or tests must not import `server-only`.

Surveillance workflow (all client-side, localStorage key `lts.alerts.v1`, nothing sent to a server):
`src/lib/alerts/model.ts` (alerts, pure), `cases.ts` (cases and STOR decisions, pure), `store.ts`
(browser store). `src/lib/report/stor.ts` builds the STOR draft (2025/885 Annex), filling only
what the evidence holds and listing the rest as "to be completed". Pages: `/alerts`, `/cases`,
`/reports`, `/rules` (values read from the signal constants). In-app ledger check: `src/components/OnchainCheck.tsx` → `/api/verify/[tx]?mint=` (RPC only,
own per-IP limit) → `checkRecord` in `src/lib/verify/onchain.ts`. Global search: `src/lib/search/resolve.ts`
+ `/api/resolve`. A closing or decision always needs a reason. Say "STOR draft", never imply submission.

Next.js 16 with `cacheComponents`: read `AGENTS.md` and the docs in `node_modules/next/dist/docs/`
before using an unfamiliar Next API.
