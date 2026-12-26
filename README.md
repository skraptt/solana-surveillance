# Long-tail Solana market surveillance

**Who it is for:** compliance and listing teams at crypto-asset service providers, launchpads and
DEX aggregators, who have to spot and report suspected manipulation in the tokens their users
trade (MiCA Art. 92), and traders who want to check a long-tail token's recent trading before they
buy. Long-tail tokens are where wash trading and pump-and-dumps concentrate, and where
surveillance tools rarely look.

Risk signals for wash trading and pump-and-dump patterns on long-tail Solana tokens, built on
CoinGecko onchain data and checked against the Solana chain. Paste a token or pool address, or
connect Phantom to pick a token you hold. You get six signals modelled on the market-manipulation
indicators in **MAR Annex I**. Each signal comes with the raw evidence behind it, and every row of
that evidence opens on Solscan.

Raised signals then go through a surveillance workflow: **alert → case → STOR draft**. The workflow
follows MiCA Art. 92 and Delegated Regulation (EU) 2025/885. An analyst reviews each alert, groups
related alerts into a case, and records a decision with its reasoning. From the case the app builds a
draft suspicious transaction and order report (STOR) in the shape of the regulation's template.

**The finding, in one number:** run on the screener's 18 most traded long-tail tokens, the same
scan raised Elevated or High risk signals on 14 of them, and on 0 of 12 established tokens
(2026-12-04 snapshot; 95% intervals 55–91% and 0–24%, which do not overlap). The study page tells that story with every token and per-signal rates:
**https://solana-surveillance.vercel.app/study**. Nobody has labelled these tokens, so these are
raise rates, not detection rates.

**22 days later** (checked 2026-12-26): all 10 long-tail tokens that had raised the self-trading
signal have an emptied main pool, and none of the 8 that had not. In 6 cases the pool was already
empty at the scan; without those it is 4 of 4 against 0 of 8. This is one day of scans and the split
was noticed after looking at the data, so it does not show that the signal predicts anything. See
[the follow-up](docs/calibration/followup.md).

![Study page: 0 of 12 established tokens and 14 of 18 long-tail tokens reached Elevated or High risk signals, with 95% intervals 0–24% and 55–91%, and a chart of each signal's raise rate per group](docs/img/study.png)

*The study page, built from the recorded calibration run. Whiskers are 95% Wilson intervals: with
12 and 18 tokens they are wide, and they still do not overlap.*

**Live:** https://solana-surveillance.vercel.app · **Demo video (3 min):** https://youtu.be/uLMvF2Ek_1Y · Powered by [Coingecko API](https://www.coingecko.com/en/api)

![Token page for Quantum Cat (QC): High risk signals, 83/100, 5 of 6 signals raised, with a plain-words summary of each](docs/img/token.png)

*Quantum Cat (QC), the screener's top long-tail token when captured from the live site on
2026-12-05 at 13:00 UTC. Live data changes; each signal reads the last 24 hours.*

> Signals are indicators, not findings. MAR Annex I says its indicators "shall not necessarily be
> deemed, in themselves, to constitute market manipulation", and this app presents them that way.
> Most tokens are crypto-assets, not MAR financial instruments; for them the EU rules are in
> MiCA (Art. 91). Annex I is used here as a well-known indicator framework.

## Try it in two minutes

Requirements: Node.js 20.9 or newer, npm, and a CoinGecko API key. A free **Demo** key works
(set `COINGECKO_API_KEY_TYPE=demo`) and gives the pool-level signals; the Analyst plan or higher
unlocks every signal. See [API plans](#api-plans) below.

```bash
git clone https://github.com/skraptt/solana-surveillance.git
cd solana-surveillance
npm install
cp .env.example .env.local
```

Open `.env.local` and set `COINGECKO_API_KEY=` to your key. With a free Demo key, also set
`COINGECKO_API_KEY_TYPE=demo`: Demo keys use another host (`api.coingecko.com`) and header. `SOLANA_RPC_URL` is optional: leave
it empty to use the public Solana RPC, or set a provider URL (e.g. Helius) for faster wallet
tracing. Then:

```bash
npm run dev
```

Open http://localhost:3000 (or the live site) and scan two tokens:

1. **A reference point:** Jupiter (JUP), `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`, an
   established token. Expect Low.
2. **A long-tail token trading right now:** open **Screener**, pick a token with several screening
   flags, and click "Open scan". The signals read the last 24 hours, so a fixed example goes quiet
   once it stops trading; the screener always lists what is active. In the 2026-12-04
   [calibration run](docs/calibration/README.md), 14 of the first 18 screener tokens reached
   Elevated or High. The screener needs the Analyst plan; **with a Demo key**, copy the token
   address of a busy small-cap pool from [GeckoTerminal's Solana pools](https://www.geckoterminal.com/solana/pools)
   and paste it into the search bar instead.

On the long-tail token's page, open "Check against the Solana ledger" on the self-trading card and
click "Verify 5 on chain": each cited transaction is read from the ledger and every token amount
CoinGecko reports is looked up in its balance changes.

**A recorded case: Quantus (QTC),** `BBKiikVgRGe4SMdekKUGQ3AKqwJ8xdM1nfD2gtHDANbr`. On
2026-12-03 it raised every wash-trading signal: 8 wallets that co-sign each other's transactions
traded back and forth to a flat position, then the developer address removed the liquidity. Its
responses are recorded in `tests/fixtures/suspicious-qtc/` (with capture times) and checked
on-chain in [docs/accuracy/qtc.md](docs/accuracy/qtc.md). It stopped trading on 2026-12-03 at
21:21 UTC, so a live scan now shows only the liquidity pull; the trade signals say "no trades in
the window" rather than a score.

Live data changes, so your numbers will differ from the ones quoted in this README.

Then follow the surveillance workflow on the long-tail token you scanned:

1. **Alerts:** the sidebar's Alerts badge counts the new alerts. Open the queue to see each raised
   signal with its severity, then click an alert to see its summary, evidence and history. You
   can start a review, monitor it, or close it. Closing requires a reason.
2. **Cases:** select alerts and choose "Open case". In the case, set an assignee, add analysis
   notes, escalate it, and close it with a decision ("STOR to be submitted" or "No STOR"). The
   decision needs its reasoning.
3. **Reports:** "STOR draft →" opens the case's draft in the six sections of the 2025/885
   template. Print it or download it as JSON. Fields only a reporting firm can supply, such as
   its LEI, the token's DTI or a person's identity, are marked "to be completed".
4. **Rules:** shows every threshold and weight, read from the signal code.

![STOR draft for a case on QC: marked "Draft · not a submission", Section 1 left to the reporting entity, Section 2 filled from the evidence with the crypto-asset, ledger, pool and each signal's data window](docs/img/stor-draft.png)

*The top of a STOR draft built from QC's five alerts. The case was left open with no decision:
the draft can be built at any stage, and the decision is always the analyst's.*

Alerts and cases are stored only in your browser (localStorage). Nothing is sent to a server, and
"Clear alerts and cases" at the bottom of the queue resets them.

Other ways in:

- **Global search:** the search bar at the top takes any address or transaction signature. One
  `getAccountInfo` call decides where it goes:
  - token mint → token scan
  - pool → token scan
  - token account → the token scan of its mint
  - wallet → holdings page
  - signature → Solscan
- **Pool address:** paste a pool address and the app resolves it to the pool's base token.
- **Phantom:** "Connect Phantom" on the Wallets page asks for your public address only, never a
  signature. It lists the tokens you hold, priced with CoinGecko, and each one can be scanned.
- **Wallet address:** if you don't use Phantom, paste any wallet address in the field below the
  button.
- **Screener:** `/screen` lists long-tail Solana pools from CoinGecko's megafilter (Analyst+). It
  shows one row per token, with screening flags for turnover, trades per trader and 24h price
  change. "Run full scans" scans the top three flagged tokens and puts their risk level in the
  table. Their raised signals go to the alert queue too.
- **Raw JSON:** `/api/scan/<address>` returns the full report, and `/api/cluster/<address>`
  returns the wallet-link signal.

### Troubleshooting

- `npm install` prints an `ERESOLVE overriding peer dependency` warning for `eslint-plugin-import`.
  It is harmless, and the install completes.
- **"No CoinGecko API key is configured on the server"**: the key is missing from `.env.local`.
  Restart `npm run dev` after editing the file.
- **"not included in the configured API plan"** on some cards: the key's plan lacks that endpoint.
  See [API plans](#api-plans).
- **Linked wallets takes 30–90 s, or the ledger check is slow or reports rate limits**: the public
  Solana RPC is throttled. Click "Try again" on a row that failed, or set `SOLANA_RPC_URL` to a
  provider endpoint (a free Helius key is enough).
- **"Too many scans from your connection"** or **"daily budget of … CoinGecko requests is used
  up"**: the usage limits below. Raise `COINGECKO_DAILY_CREDIT_BUDGET` in `.env.local` if needed.

## The six signals

Every signal returns the same shape: `{ score 0–1, threshold, triggered, evidence[], dataWindow,
sources[], limitations[] }`.

- **Evidence** rows are raw records: wallets, transactions, amounts and timestamps.
- **Limitations** are shown on each card as "What this cannot show".
- **Missing data:** if an endpoint fails or the plan lacks access, the card shows
  **Unavailable** and the reason. It never falls back to a default value.

| Signal | Annex I | What it measures | Raised at |
|---|---|---|---|
| Self-trading round trips | A(c), A(d) | Wallets that buy and sell back within 5 minutes, at least 3 times, ending within 10% of a flat position. Buy+sell pairs inside one transaction and one pool count too. | Flagged wallets ≥ 25% of USD volume |
| Repeated near-identical sizes | A(d) | Wallets with ≥ 6 trades where at least half fall within ±2% of one size. | Flagged wallets ≥ 25% of USD volume |
| Linked wallets | A(c) | Flagged wallets that co-signed the same transactions (needs both private keys), sent SOL to each other, or share a first funder. Read directly from Solana RPC and drawn as a graph. | ≥ 50% of traced wallets in one linked group |
| Volume far above liquidity | A(a) | 24h volume ÷ liquidity of the token's top pools (both sides of each pool). Score = log10(turnover) / 2. | 10× daily turnover |
| Run-up then reversal or liquidity pull | A(e), A(b) | Price rise and the share given back, from pool candles; liquidity removed relative to the pool's reserve. Lists the largest sellers and any removal by the developer address. | Score ≥ 50 (full marks: +100% then −50% of the gain) |
| Trading-holder concentration and trend | A(b) | Share of supply held by those of the top 10 holders (excluding liquidity-pool accounts) that have DEX trades on record, scored from 20% to 60%, and the fall in holder count over 7 days. Treasury, vesting and exchange wallets without trades are shown, not scored. | Score ≥ 50 |

The overall score is a weighted mean of the signals that could be computed. Weights:

| Signal | Weight |
|---|---|
| Self-trading | 0.25 |
| Linked wallets | 0.2 |
| Run-up then reversal | 0.2 |
| Repeated sizes | 0.15 |
| Volume vs liquidity | 0.1 |
| Holders | 0.1 |

"Elevated" starts at 25/100 and "High" at 50/100. Unavailable signals are left out, and the
header says how many signals were counted.

Annex I A(f) (orders placed and withdrawn) and A(g) (trading around reference prices) need
order-book or benchmark data that AMM pools do not have. The app says so instead of hiding them.

**Methodology.** [docs/methodology.md](docs/methodology.md) documents the system the way Commission
Delegated Regulation (EU) 2025/885 (MiCA market abuse surveillance) expects: when MiCA Title VI
applies at all (Art. 86), how each signal maps to MAR Annex I and Delegated Regulation 2016/522,
every parameter and its rationale, the alert-to-STOR workflow, what the app's evidence can fill in
a STOR, and the gaps a regulated firm would still have to close.

**Scope note.** MiCA's market abuse title applies only to crypto-assets admitted to trading on a
trading platform, or with a request for admission (Art. 86). Many long-tail DEX tokens are neither.
For them the signals are risk information, not MiCA market abuse indicators, and the app cannot
tell which case applies.

## How Coingecko API is used

Coingecko onchain data is the input to every signal; without it there is no scan. All calls run on
the server, are cached, and are listed per plan in [API plans](#api-plans).

| Endpoint | What the app does with it |
|---|---|
| Token trades (all pools, `include_anomalous=true`) | Self-trading round trips, repeated sizes, and the trades the linked-wallet trace starts from. Buy/sell is derived from token addresses, because `kind` is relative to each pool's base token. |
| Token, pools, pool detail | Header facts, the deepest pool, and liquidity from pool `reserve_in_usd` for the volume/liquidity signal |
| Pool OHLCV | Run-up and give-back, plus the price chart with flagged trades marked |
| Top holders, holders chart | Trading-holder concentration and holder trend |
| Top traders, liquidity events | Largest sellers and liquidity removals by the developer address |
| Token info | GT Score, mint and freeze authority, developer address |
| Pools megafilter | The screener that picks long-tail tokens to scan |
| tokens/multi | Prices for the tokens a connected wallet holds |

Every view that shows this data carries "Powered by Coingecko API" next to it.

## How Solana is used

The app reads the Solana chain directly through its own JSON-RPC client (`src/lib/solana/`).
Nothing is ever signed.

- **Phantom:** "Connect Phantom" asks only for the public key. `getTokenAccountsByOwner` (Token
  and Token-2022) lists the wallet's tokens; each can be scanned.
- **Linked wallets signal:** `getTransaction` reads signers and SOL transfers of the flagged
  wallets' trades, and `getSignaturesForAddress` finds each wallet's first funder. Co-signing is
  the strongest on-chain link: it needs both private keys.
- **Empty-pool check:** `getMultipleAccounts` reads what a token's PumpSwap and Meteora DAMM v2 pools
  hold. A pool with almost no SOL or stablecoin is flagged, and CoinGecko's older liquidity figure is
  not scored.
- **In-app ledger check:** `getTransaction` balance changes confirm each token amount Coingecko
  reports, and the block time (see below).
- **Search:** `getAccountInfo` decides whether an address is a mint, pool, token account or wallet.
- **Accuracy script:** `getTokenSupply` and token balances check supply, FDV and top holders
  against the chain (`npm run verify-accuracy`).

## Are the numbers right?

An insight is only worth sharing if its numbers are right, so they are checked against the chain,
in the app and from the command line.

**In the app:** the self-trading and repeated-size cards have **Check against the Solana ledger**. It reads
each cited transaction with `getTransaction` (server-side, read-only, no CoinGecko credits) and
looks for every token amount CoinGecko reports in the transaction's on-chain balance changes: in the
trader's own balance, in a co-signer's, or in a pool vault. It also compares the block time. On QTC
the sell leg shows up in a co-signer's balance, which is the multi-signer pattern the self-trading
card describes. USD values cannot be checked on-chain and stay CoinGecko's.

<img src="docs/img/ledger-check.png" width="486" alt="Ledger check on QC's self-trading card: 5 of 5 cited transactions confirmed on-chain, each sell leg found in a co-signer's balance and each buy leg in the trader's own balance">

*The same QC scan: 5 of 5 cited transactions confirmed. Each sell leg moved through a co-signer's
account, the pattern the self-trading card describes.*

**From the command line:**

```bash
npm run verify-accuracy -- <label> <token-address>
```

This command:

- compares CoinGecko's supply and FDV with `getTokenSupply`;
- compares the top-10 holder balances with the on-chain token accounts;
- for a sample of trades, compares each transaction's on-chain balance changes with what
  CoinGecko's trades imply.

Results for JUP, a pump.fun token and QTC are in [docs/accuracy](docs/accuracy/README.md). In
summary:

- All 41 sampled trades are confirmed on-chain.
- Supply and FDV match the chain to within a relative difference of 1.2e-7.
- Trade direction is derived from token addresses, not from CoinGecko's `kind`. `kind` is
  relative to each pool's base token and was reversed for 70 of 600 JUP trades.
- Two limitations surfaced, and both are now stated on the cards:
  - CoinGecko attributes both legs of a multi-signer transaction to the first signer.
  - Holder snapshots can lag the chain on heavily traded tokens.

### How often do the signals fire?

`npm run calibrate` scans two cohorts with the app's own pipeline and writes
[docs/calibration](docs/calibration/README.md): 12 established tokens chosen before the run, and the
first 18 tokens the screener lists. Two runs on 2026-12-04, 392 CoinGecko requests each; the
second after the holder signal was revised (the long-tail cohort is re-read from the live
screener, so 13 of its 18 tokens are the same):

| Signal | Established: run 1 | run 2 | Long tail: run 1 | run 2 |
|---|---:|---:|---:|---:|
| Self-trading | 2 of 12 | 1 of 12 | 10 of 18 | 10 of 18 |
| Uniform sizes | 1 of 12 | 1 of 12 | 6 of 18 | 4 of 18 |
| Volume / liquidity | 0 of 12 | 0 of 12 | 17 of 18 | 16 of 18 |
| Pump | 0 of 12 | 0 of 12 | 11 of 18 | 11 of 18 |
| Holders | **10 of 12** | 2 of 12 | 3 of 16 | 0 of 15 |
| Overall Elevated or High | 2 of 12 | 0 of 12 | 15 of 18 | 14 of 18 |

There is no ground truth, so these are raise rates, not false-positive rates. Findings:

- **The trading-pattern signals separate the cohorts.** Self-trading, uniform sizes and pump
  rarely fire on established tokens and often on screened long-tail tokens.
- **The first holder signal did not.** It scored all top holders and fired on 10 of 12
  established tokens, where treasury, vesting and exchange wallets hold most of the supply; on
  long-tail tokens, unlabelled pool vaults had the same effect. It now counts only holders with
  DEX trades on record (methodology §5.6). The two established tokens it still raises (RAY, ORCA)
  are raised by a falling holder count, not by concentration.
- **Volume / liquidity fires on almost every screened token**, partly by construction: the screener
  ranks by 24 h volume. Like the screener's turnover flag, it ranks tokens; it should not be read
  on its own.

[docs/calibration](docs/calibration/README.md) holds the latest run; the first is in git history.
The [study page](https://solana-surveillance.vercel.app/study) is built from that file at build time
(`src/lib/calibration/study.ts`), so its numbers and this table come from the same run.

### What happened to the tokens afterwards?

`npm run followup` looks up the same 30 tokens again and writes
[docs/calibration/followup.md](docs/calibration/followup.md). It compares each token's price in its
main pool just before the scan with the latest one, and reads what the pool still holds from the
Solana ledger. Result on 2026-12-26:

| Level at scan | Tokens | Pool emptied | Price down 80% or more | Still trading |
|---|---:|---:|---:|---:|
| Long tail, Elevated or High | 14 | 10 | 4 | 0 |
| Long tail, Low | 4 | 0 | 1 | 3 |
| Established, all Low | 12 | 0 | 0 | 12 |

An outcome is not a finding of manipulation, and the groups differ in size and age. The check also
showed that CoinGecko's `reserve_in_usd` can keep its last value after a pool is emptied (one token
still showed about $157,000 with 0.000002 SOL left in the pool), so the follow-up reads the pool's
vaults on chain.

Other rules the code follows:

- Amounts and prices arrive as decimal strings and are parsed with `decimal.js`, never
  `parseFloat`.
- Every card shows its actual data window, e.g. "1500 trades across all pools over 5 min". For
  busy tokens the fetched trades cover minutes, not the whole day, and the card says so.

## API plans

The app works with what the key's plan allows. A 401/403 on an endpoint marks the affected
signals "unavailable on this API plan". With `COINGECKO_API_KEY_TYPE=demo` the app does not
request the endpoints the Demo plan lacks and shows them as unavailable with that reason.

| Endpoint | Plan | Used for |
|---|---|---|
| Token, token info, pools, pool trades, OHLCV, tokens/multi | all plans, including the free Demo | Header facts, volume/liquidity, price pattern, wallet holdings |
| Token trades (all pools) | Analyst+ | Self-trading, repeated sizes, linked wallets. **Below Analyst the app falls back to the deepest pool's last 300 trades** and says so on the card. |
| Top holders, holders chart | Analyst+ | Holder concentration and trend |
| Top traders, liquidity events | Analyst+ | Sellers and liquidity removals in the run-up signal |
| Pools megafilter | Analyst+ | The `/screen` page (2 calls, cached 5 minutes); below Analyst the page says it is unavailable |

What a **Demo key** gives: volume/liquidity, the price part of the run-up signal, and
self-trading and repeated sizes on the deepest pool's last 300 trades. Holder signal, sellers,
liquidity removals and the screener need Analyst or higher. Linked wallets needs no CoinGecko plan
beyond the trades it starts from (Solana RPC). Demo plan facts are from docs.coingecko.com
(Demo endpoint overview and authentication pages, read 2026-12-04); the Demo mode is tested
against recorded responses, not yet with a live Demo key.

Credit use:

- **Token scan:** up to 13 CoinGecko calls, 14 when you paste a pool address (token trades are
  capped at 5 pages × 300).
- **Caching:** responses are cached on the server for 60 s (trades, market data) or 5 minutes
  (info, holders), so a repeat scan or the wallet-link request costs little.
- **Wallet holdings page:** 1 call per 30 tokens, at most 3.

## How it works

- **Server only.** CoinGecko is called only on the server: from route handlers, server
  components and the modules under `src/lib/coingecko/`. The API key never reaches the browser,
  and the browser never calls CoinGecko (`pro-api.coingecko.com` or, with a Demo key,
`api.coingecko.com`).
- **Data collection.** `src/lib/scan/collect.ts` resolves the address (token or pool) and picks
  the deepest pool. It then fetches trades, candles, holders, traders and liquidity events in
  parallel.
- **Signals.** The signal functions in `src/lib/signals/` are pure: parsed API data in, a Signal
  out. They are unit-tested against recorded real responses in `tests/fixtures/`. Each fixture
  carries its capture time and source URL.
- **Wallet links** come from the Solana RPC (`src/lib/solana/`). The signal samples the flagged
  wallets' trade transactions and reads their signers and SOL transfers, then reads the first
  funding transfer of each wallet.
  - Bot wallets often have more than 10,000 transactions. In that case the card shows "history
    too long to trace" rather than "no funder".
  - On the public RPC this takes roughly 20–35 s. It loads after the rest of the page, so the
    page is usable while it runs.
- **Holdings.** The holdings page reads SPL and Token-2022 balances with
  `getTokenAccountsByOwner` and prices them with CoinGecko `tokens/multi`.
- **Workflow.** `src/lib/alerts/` turns raised signals into alerts and cases. Both are pure
  functions with unit tests, plus a small store kept in localStorage. A re-render of the same
  scan is not counted twice. Newer data updates an open alert, and a signal raised again after
  its alert was closed opens a new alert. Alerts in a case follow the case.
- **STOR draft.** `src/lib/report/stor.ts` builds the draft only from a case's stored evidence. It
  takes each cited transaction's time, legs, amounts and implied price from the trades the
  signal was computed on, never from a guess. It leaves top holders out of the suspected wallets.
- **UI:**
  - Next.js 16 (App Router, Cache Components), React 19, Tailwind 4.
  - Price chart: lightweight-charts. Orange markers show the flagged wallets' trades.
  - Wallet graph: SVG with its own deterministic force layout.

```
src/app/                    pages (overview, alerts, cases, reports, rules, screen, token, wallet) and API routes
src/lib/coingecko/          transport + cache (core), typed endpoints, server-only client
src/lib/scan/               collection, report building, overall score, holdings
src/lib/signals/            the six signal functions (pure)
src/lib/solana/             JSON-RPC client, wallet tracing, holdings
src/lib/screen/             megafilter screener (pure ranking + server collector)
src/lib/alerts/             alert and case model (pure) + browser store (localStorage)
src/lib/report/             STOR draft builder (pure)
src/lib/search/             global search routing
src/lib/verify/             on-chain cross-checks (verify-accuracy and the in-app ledger check)
tests/                      vitest, recorded fixtures, synthetic edge cases
```

## Development

```bash
npm test             # unit tests, no network
npm run typecheck    # next typegen + tsc
npm run lint
npm run build
npm run record-fixtures -- <label> <token-address>       # re-record real CoinGecko responses
npm run record-rpc-fixtures -- <label> <token-address>   # re-record the wallet trace
npm run verify-accuracy -- <label> <token-address>       # on-chain accuracy report
npm run record-megafilter -- [pages]                     # re-record the screener's megafilter pages
npm run calibrate -- [long-tail count]                   # raise rates on 30 real tokens (~400 credits)
npm run followup                                         # what happened to those tokens since (~110 credits)
```

To deploy on Vercel, import the repository and set `COINGECKO_API_KEY`; `SOLANA_RPC_URL` is
optional. Keys stay in `.env.local` (gitignored) or in the host's environment settings. Never put
a key in a `NEXT_PUBLIC_*` variable.

**Usage limits.** A public deployment spends its owner's CoinGecko credits (about 13 per new token
scan), so two limits protect them:

- 30 scans per 10 minutes per connection on the token, wallet and screener pages and their APIs
  (`src/lib/limit/guard.ts`).
- A daily cap on CoinGecko requests that reach the API, 5,000 by default, set with
  `COINGECKO_DAILY_CREDIT_BUDGET` (`src/lib/coingecko/budget.ts`). Cache hits are free. Past the cap,
  data shows as "unavailable" with that reason until midnight UTC, never as a default value.

Both count in memory per server instance, so on a serverless host they slow abuse down rather than
set an exact total. The `/rules` page shows the values in force.

## Limitations

- **Signals measure patterns, not intent or identity.** Market makers, arbitrage bots and DCA
  tools can produce the same patterns.
- **CoinGecko's trade feed attributes a trade to the transaction's first signer.** Wallets are
  addresses, not people.
- **Shown liquidity can be stale on some DEXes.** CoinGecko's `reserve_in_usd` can keep its last value
  after a pool is emptied. For PumpSwap and Meteora DAMM v2 pools the scan and the screener read the
  pool on chain and say when it is almost empty; other pools show CoinGecko's figure, marked as not
  checked.
- **Holder data is in beta at CoinGecko**, covers at most 40 holders on Solana, and can lag the
  chain. Before its revision the holder signal fired on 10 of 12 established tokens (see the
  calibration run above).
- **Thresholds are reasoned defaults, not fitted values.** The calibration run measures raise
  rates on 30 tokens; there are no labelled cases to measure false positives against.
- **Coverage on busy tokens is short.** A busy token's 1,500 most recent trades can span only a
  few minutes.
- **Alerts and cases live in one browser.** There is no server-side retention, access control or
  audit log. A regulated firm would need all three (2025/885 Art. 3(5) asks for 5 years).
- **Not continuous monitoring.** The alert queue holds the scans you ran. It does not watch the
  market.

Powered by [Coingecko API](https://www.coingecko.com/en/api). Built for the CoinGecko × Superteam
Long Tail hackathon, Analytics track.
