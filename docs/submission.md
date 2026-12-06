# Submission draft (Analytics track)

Text to paste into the Superteam Earn form. The form's exact fields may differ; each block is
written to stand on its own. Every number here comes from `docs/calibration/results.json`
(snapshot 2026-12-04 20:13 UTC), `docs/accuracy/README.md` or a live check named with its date.
Fill in the two placeholders (video link, X post) before submitting.

## Links

- **Live app:** https://solana-surveillance.vercel.app
- **Study (the shareable output):** https://solana-surveillance.vercel.app/study
- **Repo:** https://github.com/skraptt/solana-surveillance
- **Demo video:** `<YouTube (Unlisted) or Loom link>`
- **X post (optional, build in public):** `<link>`

## Project name

Long-tail Solana market surveillance

## One-liner

How common are wash-trading patterns in the Solana long tail? A surveillance scanner and the study
it produces: 14 of 18 most-traded long-tail tokens raised Elevated or High risk signals, 0 of 12
established ones.

## Short description (about 50 words)

A study and the tool that produces it. The same scan, six risk signals modelled on MAR Annex I
market-manipulation indicators, runs on any Solana token from CoinGecko onchain data. Its evidence
opens on Solscan, and the cited trades can be checked against the Solana ledger in the app. Raised signals flow into a
compliance workflow ending in a STOR draft.

## Description

**The question.** Long-tail Solana tokens are where wash trading and pump-and-dumps concentrate, and
where surveillance tools rarely look. How common are those patterns, and can a reader check the claim?

**The finding.** We ran the app's own scan on the 18 tokens CoinGecko's megafilter lists as most
traded among long-tail pools (FDV under $50M) and on 12 established Solana tokens chosen before the
run, scoring the five signals that use CoinGecko data (linked wallets needs per-token RPC tracing and
is left out). 14 of 18 long-tail tokens reached Elevated or High risk signals (95% interval 55–91%); 0 of 12
established tokens did (0–24%). The intervals do not overlap.

- Volume far above liquidity: 16 of 18 long-tail vs 0 of 12 established
- Run-up followed by reversal or liquidity pull: 11 of 18 vs 0 of 12
- Self-trading round trips: 10 of 18 vs 1 of 12
- Holder concentration does **not** separate the groups (0 of 15 vs 2 of 12), so it carries the
  lowest weight in the score.

**What it does not show.** These are raise rates, not detection rates: nobody has labelled these
tokens. The screener picks pools by 24h volume, so part of the gap is selection. MAR Annex I says its
indicators "shall not necessarily be deemed, in themselves, to constitute market manipulation", and
every card in the app says what its data cannot prove.

**The tool behind it.** `/study` is sample output; the generator is the app itself.
`npm run calibrate` reruns the same pipeline on whatever the screener lists that day (392 CoinGecko
requests for 30 tokens). Anyone can scan a single token, a pool, or the tokens in their Phantom
wallet:

- six signals: self-trading, repeated trade sizes, volume vs liquidity, linked wallets, run-up and
  reversal, trading-holder concentration;
- each with raw evidence (wallets, amounts, timestamps, tx hashes) that opens on Solscan, its data
  window, its threshold and its limitations;
- a plain-words summary for traders;
- for compliance teams: alert → case → decision with reasoning → STOR draft in the shape of
  Delegated Regulation (EU) 2025/885, filling only what the evidence holds.

**Accuracy.** The numbers are checked against the chain. In the app, "Verify on chain" reads each
cited transaction from the Solana ledger and finds every token amount CoinGecko reports. From the
command line, `npm run verify-accuracy` compares supply, FDV, top holders and sampled trades with the
chain: 41 of 41 sampled trades confirmed on 2026-12-04. The checks also surfaced where the data needs
care, and the app handles each: a trade's `kind` is relative to the pool's base token (reversed on 70
of 600 JUP trades), legs can run through a co-signer's account (10 of 11 QTC trades), and holder
snapshots can lag on busy tokens (3 of 10 MARS balances within 1%).

## How CoinGecko API is used

CoinGecko onchain data is the input to every signal; without it there is no scan. All calls run on
the server and are cached; the key never reaches the browser.

- Token trades across all pools (`include_anomalous=true`): self-trading, repeated sizes, and the
  wallets the on-chain trace starts from
- Token, pools and pool detail: liquidity from pool `reserve_in_usd` for volume/liquidity
- Pool OHLCV: run-up and give-back, and the price chart with flagged trades marked
- Top holders and holders chart: trading-holder concentration and trend
- Top traders and liquidity events: largest sellers, liquidity removals
- Token info: GT Score, mint and freeze authority, developer address
- Pools megafilter: the screener and the study's long-tail cohort
- tokens/multi: prices for a connected wallet's holdings

A judge's key on a lower plan still works: endpoints the plan lacks show "unavailable on this API
plan", never a default value. "Powered by Coingecko API" sits next to the data on every view.

## How Solana is used

- Phantom connect (public key only, nothing is signed) and `getTokenAccountsByOwner` for Token and
  Token-2022 holdings
- Linked wallets signal: `getTransaction` for co-signers and SOL transfers between flagged wallets,
  `getSignaturesForAddress` for first funders
- In-app ledger check: `getTransaction` balance changes confirm the amounts CoinGecko reports
- Search: `getAccountInfo` tells a mint, pool, token account and wallet apart
- Accuracy script: `getTokenSupply` and token balances against CoinGecko's supply and holders

## Built during the hackathon

New project. First commit 2026-12-03; everything in the repo was built for this hackathon.

## Tech

Next.js (App Router) and TypeScript on Vercel, Tailwind, vitest (139 unit tests against recorded
real API responses), decimal.js for every sum and threshold, own minimal Solana JSON-RPC client.

## X post draft (optional)

> How common are wash-trading patterns in the Solana long tail?
>
> Same scan: 14 of 18 most-traded long-tail tokens raised Elevated or High risk signals.
> Established: 0 of 12.
>
> Raise rates, not verdicts.
>
> https://solana-surveillance.vercel.app/study
>
> Data: @coingecko_api · @superteam Long Tail

(269 characters as X counts them, a link counts as 23; the limit is 280. Posting is up to you.)
