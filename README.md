# Long-tail Solana market surveillance

Risk signals for wash trading and pump-and-dump patterns on long-tail Solana tokens, built on
CoinGecko onchain data and checked against the Solana chain. Paste a token or pool address, or
connect Phantom to pick a token you hold. You get six signals modelled on the market-manipulation
indicators in **MAR Annex I**. Each signal comes with the raw evidence behind it, and every row of
that evidence opens on Solscan.

**Live:** https://solana-surveillance.vercel.app · Data: [CoinGecko](https://www.coingecko.com/en/api)

> Signals are indicators, not findings. MAR Annex I says its indicators "shall not necessarily be
> deemed, in themselves, to constitute market manipulation", and this app presents them that way.
> Most tokens are crypto-assets, not MAR financial instruments; for them the EU rules are in
> MiCA (Art. 91). Annex I is used here as a well-known indicator framework.

## Try it in two minutes

Requirements: Node.js 20.9 or newer, npm, and a CoinGecko API key on a paid plan.
The Analyst plan or higher unlocks every signal; see [API plans](#api-plans) below.

```bash
git clone https://github.com/skraptt/solana-surveillance.git
cd solana-surveillance
npm install
cp .env.example .env.local
```

Open `.env.local` and set `COINGECKO_API_KEY=` to your key. `SOLANA_RPC_URL` is optional: leave
it empty to use the public Solana RPC, or set a provider URL (e.g. Helius) for faster wallet
tracing. Then:

```bash
npm run dev
```

Open http://localhost:3000 and scan:

| Token | Address | What you should see |
|---|---|---|
| Jupiter (JUP) | `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN` | An established token as a reference point: mostly low scores |
| Quantus (QTC) | `BBKiikVgRGe4SMdekKUGQ3AKqwJ8xdM1nfD2gtHDANbr` | A token whose trading raises the wash-trading signals, with linked co-signing wallets |

Live data changes, so your numbers will differ from the ones quoted in this README.

Other ways in:

- **Pool address:** paste a pool address and the app resolves it to the pool's base token.
- **Phantom:** "Connect Phantom" on the home page asks for your public address only, never a
  signature. It lists the tokens you hold, priced with CoinGecko, and each one can be scanned.
- **Wallet address:** if you don't use Phantom, paste any wallet address in the field below the
  button.
- **Screener:** `/screen` lists long-tail Solana pools from CoinGecko's megafilter (Analyst+). It
  shows one row per token, with screening flags for turnover, trades per trader and 24h price
  change. "Run full scans" scans the top three flagged tokens and puts their risk level in the
  table.
- **Raw JSON:** `/api/scan/<address>` returns the full report, and `/api/cluster/<address>`
  returns the wallet-link signal.

### Troubleshooting

- `npm install` prints an `ERESOLVE overriding peer dependency` warning for `eslint-plugin-import`.
  It is harmless, and the install completes.
- **"No CoinGecko API key is configured on the server"**: the key is missing from `.env.local`.
  Restart `npm run dev` after editing the file.
- **"not included in the configured API plan"** on some cards: the key's plan lacks that endpoint.
  See [API plans](#api-plans).
- **Linked wallets takes ~30 s or reports rate limits**: the public Solana RPC is throttled. Set
  `SOLANA_RPC_URL` to a provider endpoint.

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
| Holder concentration and trend | A(b) | Share of supply held by the top 10 holders, excluding liquidity-pool accounts (scored from 20% to 60%), and the fall in holder count over 7 days. | Score ≥ 50 |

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
every parameter and its rationale, what the app's evidence can fill in a STOR, and the gaps a
regulated firm would still have to close.

## Are the numbers right?

The track asks for correct numbers, so they are checked against the chain:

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
- Supply and FDV match to within 1e-7.
- Trade direction is derived from token addresses, not from CoinGecko's `kind`. `kind` is
  relative to each pool's base token and was reversed for 70 of 600 JUP trades.
- Two limitations surfaced, and both are now stated on the cards:
  - CoinGecko attributes both legs of a multi-signer transaction to the first signer.
  - Holder snapshots can lag the chain on heavily traded tokens.

Other rules the code follows:

- Amounts and prices arrive as decimal strings and are parsed with `decimal.js`, never
  `parseFloat`.
- Every card shows its actual data window, e.g. "1500 trades across all pools over 5 min". For
  busy tokens the fetched trades cover minutes, not the whole day, and the card says so.

## API plans

The app detects what the key's plan allows. A 401/403 on an endpoint marks the affected signals
"unavailable on this API plan".

| Endpoint | Plan | Used for |
|---|---|---|
| Token, token info, pools, pool trades, OHLCV, tokens/multi | all paid plans | Header facts, volume/liquidity, price pattern, wallet holdings |
| Token trades (all pools) | Analyst+ | Self-trading, repeated sizes, linked wallets. **Below Analyst the app falls back to the deepest pool's last 300 trades** and says so on the card. |
| Top holders, holders chart | Analyst+ | Holder concentration and trend |
| Top traders, liquidity events | Analyst+ | Sellers and liquidity removals in the run-up signal |
| Pools megafilter | Analyst+ | The `/screen` page (2 calls, cached 5 minutes); below Analyst the page says it is unavailable |

Credit use:

- **Token scan:** up to 13 CoinGecko calls, 14 when you paste a pool address (token trades are
  capped at 5 pages × 300).
- **Caching:** responses are cached on the server for 60 s (trades, market data) or 5 minutes
  (info, holders), so a repeat scan or the wallet-link request costs little.
- **Wallet holdings page:** 1 call per 30 tokens, at most 3.

## How it works

- **Server only.** CoinGecko is called only on the server: from route handlers, server
  components and the modules under `src/lib/coingecko/`. The API key never reaches the browser,
  and the browser never calls `pro-api.coingecko.com`.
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
- **UI:**
  - Next.js 16 (App Router, Cache Components), React 19, Tailwind 4.
  - Price chart: lightweight-charts. Orange markers show the flagged wallets' trades.
  - Wallet graph: SVG with its own deterministic force layout.

```
src/app/                    pages (/, /token/[address], /wallet/[address]) and API routes
src/lib/coingecko/          transport + cache (core), typed endpoints, server-only client
src/lib/scan/               collection, report building, overall score, holdings
src/lib/signals/            the six signal functions (pure)
src/lib/solana/             JSON-RPC client, wallet tracing, holdings
src/lib/screen/             megafilter screener (pure ranking + server collector)
src/lib/verify/             on-chain cross-checks used by verify-accuracy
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
```

To deploy on Vercel, import the repository and set `COINGECKO_API_KEY`; `SOLANA_RPC_URL` is
optional. Keys stay in `.env.local` (gitignored) or in the host's environment settings. Never put
a key in a `NEXT_PUBLIC_*` variable.

## Limitations

- **Signals measure patterns, not intent or identity.** Market makers, arbitrage bots and DCA
  tools can produce the same patterns.
- **CoinGecko's trade feed attributes a trade to the transaction's first signer.** Wallets are
  addresses, not people.
- **Holder data is in beta at CoinGecko**, covers at most 40 holders on Solana, and can lag the
  chain.
- **Coverage on busy tokens is short.** A busy token's 1,500 most recent trades can span only a
  few minutes.

Data: [CoinGecko](https://www.coingecko.com/en/api). Built for the CoinGecko × Superteam
"Long Tail: Trading & Financial Markets" hackathon.
