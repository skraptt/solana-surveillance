# Surveillance methodology

Long-tail Solana market surveillance · version 1.0 · 2026-12-04

This document describes how the app turns market data into alerts. It is written in the form that
Commission Delegated Regulation (EU) 2025/885 expects a crypto-asset surveillance set-up to be
documented: what the system covers, how alerts are generated, which parameters apply and why,
how the data is controlled, and where human analysis takes over.

> **Status.** This is a hackathon project and a methodology exercise, not the surveillance system of
> a regulated entity, and not legal advice. Legal texts are quoted from the Official Journal versions
> listed in [Sources](#13-sources). Where the app applies a provision by analogy, the document says so.

---

## Contents

1. [Scope: when MiCA market abuse rules apply](#1-scope-when-mica-market-abuse-rules-apply)
2. [Legal and indicator framework](#2-legal-and-indicator-framework)
3. [Where the app sits in the 2025/885 process](#3-where-the-app-sits-in-the-2025885-process)
4. [Data sources and data controls](#4-data-sources-and-data-controls)
5. [Detection model: the six indicators](#5-detection-model-the-six-indicators)
6. [Overall score and the screener](#6-overall-score-and-the-screener)
7. [Calibration and validation](#7-calibration-and-validation)
8. [From alert to STOR](#8-from-alert-to-stor)
9. [Confidentiality and personal data](#9-confidentiality-and-personal-data)
10. [Governance, review and record keeping](#10-governance-review-and-record-keeping)
11. [Known limitations](#11-known-limitations)
12. [Parameter register](#12-parameter-register)
13. [Sources](#13-sources)

---

## 1. Scope: when MiCA market abuse rules apply

MiCA Title VI (market abuse) does not cover every token. Article 86 MiCA:

> 1. This Title shall apply to acts carried out by any person concerning crypto-assets that are
> admitted to trading or in respect of which a request for admission to trading has been made.
>
> 2. This Title shall also apply to any transaction, order or behaviour concerning crypto-assets as
> referred to in paragraph 1, irrespective of whether such transaction, order or behaviour takes
> place on a trading platform.

Consequences for this app:

- **Scope test first.** A token is in scope only if it is admitted to trading on a crypto-asset
  trading platform, or a request for admission has been made. The app cannot determine this from
  market data. The analyst checks it before treating an alert as a MiCA matter.
- **On-chain trades count.** Once a token is in scope, Article 86(2) brings in its transactions
  wherever they happen, including swaps in on-chain AMM pools. Those are the trades this app
  analyses.
- **Unlisted tokens fall outside Title VI.** Many long-tail tokens (for example fresh pump.fun
  launches) are not admitted to any trading platform. For them the signals remain useful risk
  information for users and platforms, but they are not MiCA market abuse indicators. The app
  calls its output "risk signals", not "market abuse", partly for this reason.
- **Not covered:** insider dealing (Art. 89) and unlawful disclosure (Art. 90). The app has no
  access to inside information or order intent. It covers market manipulation (Art. 91) only.

## 2. Legal and indicator framework

### 2.1 The prohibition

Article 91(2) MiCA defines market manipulation. The parts this app looks for are:

- **(a)** "unless carried out for legitimate reasons, entering into a transaction, placing an order
  to trade or engaging in any other behaviour which:
  - (i) gives, or is likely to give, false or misleading signals as to the supply of, demand for,
    or price of, a crypto-asset;
  - (ii) secures, or is likely to secure, the price of one or several crypto-assets at an abnormal
    or artificial level".
- **(b)** transactions or behaviour that affect the price "while employing a fictitious device or
  any other form of deception or contrivance".

The words "unless carried out for legitimate reasons" matter. A pattern alone does not establish
manipulation, and the app's limitations list legitimate explanations for each signal.

### 2.2 Why MAR Annex I is used as the indicator taxonomy

MiCA has no list of manipulation indicators. MAR (Regulation (EU) No 596/2014) has one in Annex I,
and Commission Delegated Regulation (EU) 2016/522, Annex II, specifies the practices behind each
indicator. Both are written for financial instruments, not crypto-assets.

The app uses them **by analogy**, as a structured, widely understood vocabulary for describing
patterns. It does not claim that MAR applies to the tokens it scans. Annex I itself states that its
indicators "shall not necessarily be deemed, in themselves, to constitute market manipulation".

Three provisions of 2016/522 Annex II, Section 1, support how the app is built:

- **Shorter time frames.** Point 10 says that indicators "may also be assessed and computed over a
  time frame that is longer or shorter than a day or a trading session", which is "particularly
  relevant when assessing cases of market manipulation in less liquid financial instruments and in
  the context of algorithmic trading". The app's windows are minutes to days (see §5).
- **Shorter time frames for specific indicators.** Points 1a and 4a say the same for A(a) and
  A(d): "a time frame that is longer or shorter than a day or a trading session".
- **Partial reversals count.** Point 5a: for A(e), "a price change reversal can be either full or
  partial". The run-up signal scores partial give-backs (see §5.5).

### 2.3 The obligation the methodology serves

Article 92(1) MiCA requires any person professionally arranging or executing transactions in
crypto-assets (PPAET) to have "effective arrangements, systems and procedures to prevent and detect
market abuse". It also requires that person to report "without delay … any reasonable suspicion
regarding an order or transaction … and other aspects of the functioning of the distributed ledger
technology". The detailed requirements are in Delegated Regulation (EU) 2025/885, which applies by
analogy to this app (§3).

## 3. Where the app sits in the 2025/885 process

2025/885 describes a chain: monitoring → alerts → human analysis → decision → STOR or documented
non-report. The app automates only the first two links. The table shows, requirement by
requirement, what the app does and what a deploying firm would still need. The full article-by-article
control matrix, with test steps and a gap register, is in [compliance/control-matrix.md](compliance/control-matrix.md).

| 2025/885 requirement | What the app does | Gap for a regulated deployment |
|---|---|---|
| Art. 2(1)(a): "effective and ongoing monitoring … of all orders received and transmitted, and all transactions in crypto-assets executed" | Monitors the public DEX trades of one token on request, plus a screener over long-tail pools. | Not ongoing, and no client order flow. A PPAET must monitor its own orders and transactions continuously. |
| Art. 2(1)(b): monitoring of "aspects of the functioning of the DLT" | Reads transaction signers, SOL transfers and first funders from the Solana RPC (signal 4). | No monitoring of consensus, validators or mempool behaviour. |
| Art. 3(1)(b): "produce alerts indicating activities requiring further analysis" | Each signal is an alert with a score, threshold and evidence. | — |
| Art. 3(1)(d): analyse each transaction "individually and comparatively … irrespective of whether or not the orders and transactions are placed and executed by means of the distributed ledger" | On-chain transactions only, individually (evidence rows) and comparatively (shares of volume, clusters). | No off-chain (CEX order book) data. |
| Recital 11: analysis should use "all the information publicly available, including information about transactions embedded in a public ledger system" | Public ledger data is the app's main input. | Should be combined with the firm's internal data. |
| Art. 3(2) and 5(1): "an appropriate level of human analysis" | Every signal shows its evidence and limitations so that a person can analyse it. No decision is automated. | Trained analysts and a case workflow (Art. 4, training). |
| Recital 10: firms "should not notify all orders received or transactions conducted that have triggered an internal alert" | Output is worded as "risk signal", never as a finding. Raised signals are a reason to analyse, not to report. | — |
| Art. 3(5): keep the analysis "and the reasons for submitting or not submitting a STOR" for 5 years | Partly. Every raised signal becomes an alert in the analyst's browser with its evidence snapshot and status history. Alerts are closed with a required reason, or investigated in a case that closes with a recorded decision (STOR / no STOR) and its reasoning. | Server-side records kept for 5 years, with access control (§10). |
| Art. 2(3)(b)-(c): annual audit and internal review; documented in writing, kept 5 years | This document, the parameter register (§12) and the accuracy reports. | A review owner, a cycle and versioned records. |
| Art. 5(3): no tipping-off | The app is public. | Alert access must be restricted and logged (recital 2). See §9. |

## 4. Data sources and data controls

| Source | Data | Controls |
|---|---|---|
| CoinGecko onchain API (Pro) | Token and pool market data, trades (all pools, up to 1,500 most recent in 24h), OHLCV, top holders, holder history, top traders, liquidity events, megafilter | Called only on the server; the key never reaches the browser. Responses are cached for 60 s (trades) or 5 min (info, holders) and every card shows the actual data window. |
| Solana RPC | Transactions (signers, SOL transfers, token balances), signature history, token accounts, supply | Read-only. Tracing budget per wallet: public endpoint 2 transactions and 1 history page; custom endpoint 3 and 3. |

Data integrity rules, enforced in code and tests:

1. **No fabricated or default values.** If an endpoint fails, or the API plan lacks it, the signal
   is marked *unavailable* with the reason. Test fixtures are recorded real responses with their
   capture time and source URL.
2. **Exact arithmetic.** Amounts and prices arrive as decimal strings and are parsed with
   `decimal.js`. Floating point is used only for display.
3. **Direction from addresses, not labels.** CoinGecko's `kind` field is relative to each pool's
   base token. It was reversed for 70 of 600 JUP trades in pools where JUP is the quote token.
   Buy/sell is therefore derived from `from_token_address` / `to_token_address`.
4. **Liquidity from pool reserves.** The token-level reserve counts only the token's own side of
   each pool, so liquidity is taken from pool `reserve_in_usd`.
5. **Anomalous trades included and flagged.** Trades CoinGecko flags as anomalous are excluded by
   default, which would hide exactly what surveillance looks for. The app requests
   `include_anomalous=true`.
6. **Plan fallback.** Below the Analyst plan, token-level trades are replaced by the deepest pool's
   last 300 trades. The card states the narrower scope.
7. **Usage limits.** The public deployment allows 30 scans per 10 minutes per connection and a
   daily cap on CoinGecko requests (5,000 by default). A scan refused by either limit shows the
   reason; it never shows a partial or default score.

**In-app ledger check.** The self-trading and repeated-size cards can check the transactions they cite against the ledger
(`/api/verify/[tx]`, `getTransaction`, 60 checks per 10 minutes per connection). Every token leg
CoinGecko reports must appear as a balance change of the trader, of another signer, or of a
non-signer account such as a pool vault (same rules and 0.1% tolerance as the script below); the
block time must agree within 1 s. A net-zero round trip by one wallet is attributed leg by leg,
since an unchanged balance proves nothing. USD values are not checkable on-chain.

**Accuracy validation** (`npm run verify-accuracy`, results in [accuracy/](accuracy/README.md)):
supply, FDV, top-10 holder balances and sampled trades are compared with the chain.

- On 2026-12-04, all 41 sampled trades were confirmed on-chain, and supply and FDV agreed with the
  chain to within a relative difference of 1.2e-7.
- **Attribution.** CoinGecko attributes every trade to the transaction's first signer. In
  multi-signer transactions a leg can move through a co-signer's account instead (QTC: 10 of 11
  sampled pairs).
- **Holder lag.** Holder snapshots can lag the chain on heavily traded tokens (MARS: 7 of 10
  top-holder balances off).

Both findings are written into the affected signals' limitations.

## 5. Detection model: the six indicators

Every signal returns the same record: score (0–1), threshold, raised or not, evidence rows (wallets,
transaction hashes, amounts, UTC timestamps, each linked to Solscan), data window, sources and
limitations. A signal without evidence is not shown as raised.

### 5.1 Self-trading round trips

| | |
|---|---|
| **Indicators** | Annex I A(c), A(d). 2016/522 Annex II §1 point 3(a), "wash trades", with additional indicators (i) "unusual repetition of a transaction among a small number of parties over a certain period of time" and (ii) transactions that "modify … the valuation of a position while not decreasing/increasing the size of the position". Point 3(c), "improper matched orders": buy and sell orders entered "at or nearly at the same time, with very similar quantity and similar price, by the same party or different but colluding parties". |
| **Logic** | Per wallet, match buys and sells of the scanned token into round trips (opposite legs within 5 minutes, matched on token amount). A buy and a sell in the same transaction and the same pool count as an atomic round trip. Same transaction across different pools is routing and is excluded. A wallet is flagged with ≥ 3 round trips and a net position change ≤ 10% of what it traded. |
| **Score** | Flagged wallets' share of USD volume in the window. Raised at ≥ 25%. |
| **Rationale** | A wallet ending flat after repeated two-way trading has changed no position, which is the core of A(c). Weighting by volume share ties the signal to the market impact named in A(a) and A(c) ("significant proportion of the daily volume"). |
| **Legitimate explanations** | Market makers and arbitrage bots trade two-way and end flat. Aggregator routing (excluded). |
| **Data limits** | Wallet ≠ person. CoinGecko attributes legs to the first signer, so a same-transaction pair can be two co-signing wallets rather than one. That is "different but colluding parties" in 3(c), and signal 4 shows it. |

### 5.2 Repeated near-identical trade sizes

| | |
|---|---|
| **Indicators** | Annex I A(d). 2016/522 Annex II §1 point 3(a)(i), "unusual repetition of a transaction", and point 3(b), "painting the tape": transactions "shown on a public display facility to give the impression of activity". |
| **Logic** | Per wallet with ≥ 6 trades in one quote token, find the densest cluster of trades within ±2% of one size. The wallet is flagged if at least 50% of its trades fall in that cluster. |
| **Score** | Flagged wallets' share of USD volume. Raised at ≥ 25%. |
| **Rationale** | Bots that print volume tend to repeat one size, while organic flow is dispersed. A density measure still catches a bot that mixes in other sizes, which a spread measure such as the coefficient of variation misses. |
| **Legitimate explanations** | DCA tools, fixed-size trading bots, payment flows. |

### 5.3 Linked wallets

| | |
|---|---|
| **Indicators** | Annex I A(c), "persons acting in collusion". 2016/522 Annex II §1 point 3(a): beneficial interest "transferred between parties who are acting in concert or collusion". |
| **Logic** | For wallets flagged by 5.1 and 5.2 (at most 10), read sampled trade transactions and the first funding transfer from the Solana RPC. Three link types: co-signing the same transaction, direct SOL transfers between flagged wallets, and a shared first funder. Linked wallets are grouped (union-find). |
| **Score** | Largest linked group ÷ traced wallets. Raised at ≥ 50%. |
| **Rationale** | Co-signing a transaction requires both private keys. It is the strongest on-chain sign of common control short of identity data. It also tests whether two-way flow is truly between independent parties. |
| **Legitimate explanations** | Relayers and fee payers co-sign for unrelated users. Exchanges fund many unrelated wallets. |
| **Data limits** | Only a sample of transactions per wallet is read, so a missing link is not evidence of independence. Bot wallets often have more than 10,000 transactions; the first funder is then shown as "history too long to trace", never as "no funder". |

### 5.4 Volume far above liquidity

| | |
|---|---|
| **Indicators** | Annex I A(a): transactions representing "a significant proportion of the daily volume" leading to "a significant change in the price". 2016/522 Annex II §1 point 1(a)(i): "unusual concentration of transactions". |
| **Logic** | 24h volume ÷ combined liquidity (both sides) of the token's top pools. Pools below $100 of liquidity count as drained, and so do PumpSwap and Meteora DAMM v2 pools whose SOL or stablecoin vault is almost empty when read on chain, whatever reserve CoinGecko lists. If no other pool is left, the signal is unavailable rather than producing an absurd ratio. |
| **Score** | log10(turnover) / 2: 1× scores 0, 10× scores 0.5, 100× scores 1. Raised at 10× daily turnover. |
| **Rationale** | Volume that circulates a pool's whole liquidity many times a day without a matching price discovery story is consistent with recycled volume. The log scale reflects that turnover in long-tail markets spans orders of magnitude. |
| **Legitimate explanations** | Launch-day trading, news, concentrated-liquidity pools that support high turnover. |

### 5.5 Run-up then reversal or liquidity pull

| | |
|---|---|
| **Indicators** | Annex I A(e) (price changes reversed shortly after) and A(b) (concentrated positions). 2016/522 Annex II §1 point 4(c), "pump and dump": taking a long position, then buying further "with a view to increasing the price … When the price is at an artificial high level, the long position held is sold out". Point 5a: the reversal "can be either full or partial". |
| **Logic** | From pool candles (hourly if ≥ 48 exist, otherwise 5-minute): rise from low to peak and the share of the gain given back. Price score = min(rise ÷ 100%, give-back ÷ 50%). Liquidity score = liquidity removed ÷ the pool's reserve (PumpSwap and Meteora DAMM v2 only). The score is the larger of the two. Evidence: largest sellers (≥ $100) and any removal by the developer address CoinGecko reports. |
| **Score** | Raised at ≥ 0.5. |
| **Legitimate explanations** | Volatility around news, profit-taking by early buyers, ordinary liquidity rebalancing. |

### 5.6 Trading-holder concentration and holder trend

| | |
|---|---|
| **Indicators** | Annex I A(b): transactions by persons with "a significant buying or selling position". 2016/522 Annex II §1 point 2a. |
| **Logic** | Share of supply held by those of the top 10 holders (excluding accounts CoinGecko labels as liquidity pools) that have DEX buys or sells on record at CoinGecko, scored from 20% to 60%. Holders without any are shown as context and not scored; if no listed holder has a record, concentration is not scored at all, because "never traded" and "no history" cannot be told apart. Fall in holder count over 7 days (full score at −20%, needs ≥ 6 days of history). |
| **Score** | The larger of the two. Raised at ≥ 0.5. Unavailable when neither part can be measured. |
| **Legitimate explanations** | Early buyers and market makers can hold large trading positions without acting together. |
| **Why trading holders only** | Annex I A(b) concerns transactions by persons with a significant position. A static holding by a treasury, vesting or exchange wallet is not such a transaction, and these wallets are usually unlabeled. The first version scored all top holders and was raised on 10 of 12 established tokens in the calibration run (§7). |
| **Data limits** | CoinGecko holder data is beta, covers at most 40 holders on Solana, and can lag the chain (§4). |

### 5.7 Indicators not covered

- **A(f)** (orders placed and withdrawn) and **A(g)** (trading around reference prices) need
  order-book or benchmark data. AMM pools have neither, and the app says so in the UI.
- **Section B** (fictitious devices, misleading information) and Art. 91(2)(c) MiCA
  (dissemination) need media and social data, which the app does not use.

## 6. Overall score and the screener

**Overall score.** The weighted mean of the signals that could be computed, with weights
re-normalised over the available ones:

| Signal | Weight |
|---|---|
| Self-trading | 0.25 |
| Linked wallets | 0.20 |
| Run-up | 0.20 |
| Repeated sizes | 0.15 |
| Volume vs liquidity | 0.10 |
| Holders | 0.10 |

Levels: Elevated from 25/100, High from 50/100. Direct trading evidence weighs most, and
structural context (liquidity, holders) least. The score is a **prioritisation** device for
analysts. It is not a suspicion threshold, and a High level is not a reasonable suspicion
(recital 10, recital 12: the analysis "should be based on facts, not speculation or
presumption").

**Screener.** `/screen` ranks long-tail Solana pools from one CoinGecko megafilter response
(FDV ≤ $50M, liquidity $5k–$1M, 24h volume ≥ $50k). It uses three pool-level flags whose thresholds
match the signals:

- turnover ≥ 10×;
- ≥ 10 trades per trader;
- 24h price ≥ +100%.

These flags are labelled as screening flags, not signals, because they carry no trade-level
evidence. They choose which tokens receive a full scan. This is the coarse first stage of a
two-stage surveillance funnel.

## 7. Calibration and validation

**What exists:**

- **Reference token and positive case.** JUP, an established token, scores Low (18/100 on the
  deployed app, 2026-12-03). QTC, whose activity was checked on-chain, raises
  every wash-trading signal, and its flagged wallets co-sign each other's transactions.
- **Unit tests on real data.** Every signal has unit tests on recorded real responses and on
  synthetic edge cases, kept separate from recorded data.
- **Accuracy checks against the chain** (§4).
- **Population runs** (`npm run calibrate`, latest results in [calibration/](calibration/README.md)).
  12 established tokens and the first 18 screener tokens, scanned with the app's pipeline
  (392 CoinGecko requests per run). Raise rates, established vs long tail:

  | Signal | Run 1 (2026-12-04) | Run 2 (2026-12-04, revised holder signal) |
  |---|---|---|
  | Self-trading | 2/12 vs 10/18 | 1/12 vs 10/18 |
  | Uniform sizes | 1/12 vs 6/18 | 1/12 vs 4/18 |
  | Volume/liquidity | 0/12 vs 17/18 | 0/12 vs 16/18 |
  | Pump | 0/12 vs 11/18 | 0/12 vs 11/18 |
  | Holders | **10/12** vs 3/16 | 2/12 vs 0/15 |
  | Overall Elevated or High | 2/12 vs 15/18 | 0/12 vs 14/18 |

  - The trading-pattern signals separate the cohorts.
  - Run 1's holder signal did not: unlabelled treasury, vesting and exchange wallets on
    established tokens, and unlabelled pool vaults on long-tail tokens (cooked: one unlabelled
    wallet with 93% of supply and no trades, while pool liquidity exceeded FDV), filled the
    concentration part. Run 2 counts only holders with DEX trades on record (§5.6). Its two
    established raises (RAY, ORCA) come from a falling holder count. On long-tail tokens the
    signal now rarely fires, so it adds little there; it stays at the lowest weight (0.10).
  - Volume/liquidity is raised on almost every screener token, partly because the screener
    selects by volume. It ranks; it does not establish suspicion on its own.
  - The long-tail cohort is re-read from the live screener, so 13 of its 18 tokens are the same
    in both runs. No threshold was changed.
- **Outcome follow-up** (`npm run followup`, results in [calibration/followup.md](calibration/followup.md)).
  The run 2 tokens, checked again on 2026-12-26: price in the main pool before the scan against the
  latest, and the pool's SOL vault read on chain.
  - The main pool was emptied for 10 of 14 flagged long-tail tokens (6 before the scan, 4 within five
    hours after it) and for none of the 4 Low long-tail or 12 established tokens.
  - All 10 had raised self-trading; none of the 8 long-tail tokens that had not raised it was
    emptied. Leaving out pools already empty at the scan, this is 4 of 4 against 0 of 8.
  - This is a hypothesis, not validation: one day, few tokens, a split noticed after the fact, and
    groups that differ in size. An emptied pool is an outcome, not a label for manipulation. Testing
    it needs scans of new tokens with the rule fixed beforehand.

**What does not exist yet, and would be required before relying on the thresholds:**

1. **Labelled outcomes.** There is no labelled set of confirmed and cleared cases, so there is no
   measured false-positive or false-negative rate. The thresholds are reasoned defaults (§5), not
   fitted values.
2. **Above-the-line / below-the-line testing.** Lowering each threshold, sampling the extra alerts
   and checking whether they would have been worth analysing.
3. **Population statistics at scale.** The 30-token run above is one snapshot. A firm would run
   it on a schedule over its whole watch list and track each threshold's raise rate over time.

Threshold changes are recorded in the parameter register (§12) with date and reason.

## 8. From alert to STOR

The STOR template in the Annex to 2025/885 has six sections. The table shows what the app's output
can supply and what only the reporting firm can.

| STOR section | Field | From the app | From the firm |
|---|---|---|---|
| 1 Identity of the reporting entity | all | — | Entity, LEI, capacity, contact |
| 2 Transaction / behaviour | Description of the crypto-asset | Token name, symbol, mint address | DTI (ISO 24165-2) or equivalent identifier; type (ART / EMT / other) |
| | Name of the distributed ledger | Solana | — |
| | Trading platform | DEX trades are "outside a trading platform"; pool address and DEX are in the evidence | LEI of the CASP, if it executed the trade |
| | Date and time (UTC, ISO 8601), transaction hash, price, volume | Every evidence row: UTC timestamp, transaction hash, USD and token amounts | — |
| | Multiple transactions in an annex | The evidence tables (exportable list is future work) | — |
| 3 Nature of the suspicion | Type of breach; reasons | Raised signals, their Annex I mapping and the plain-language summary are a starting point | The reasons must be the analyst's own, "based on facts and analysis" (Art. 5(2)) |
| 4 Suspected person | Wallet address(es) | Flagged wallets and linked wallets | Name, ID, address, client identifier: from KYC, only where the person is a client |
| 5 Additional information | DLT public or permissioned; smart-contract interactions | Public, permissionless. Pool / program addresses are in the evidence | Mempool route, client history over 12 months |
| | Other persons involved | Co-signers and linked wallets (signal 4) | Identities |
| 6 Documentation | Attachments | Evidence tables, Solscan links, accuracy report | Internal records |

The `/reports` page builds this draft for any case, as a printable page and as JSON. Every field the
evidence cannot fill is listed as "to be completed by the reporting entity" rather than guessed. Execution
time, volume and implied price come from the same CoinGecko trades the signal was computed on. The
trading signals keep every leg of each cited transaction on the scanned token, from all wallets, so a
co-signer's leg is included. A transaction with no trade data, such as one found only by the wallet
trace, is listed without a time or amount and points to the ledger.

Section 4's "Account number(s) and wallet address(es)" field shows why signal 4 matters: linked
wallet addresses are exactly what the template asks for.

### 8.1 Workflow in the app

1. **Alert.** A raised signal with evidence enters the queue as *New*. The analyst can start a review,
   put it under monitoring, or close it with a reason.
2. **Case.** Alerts that need investigation together (for example several signals on one token)
   go into a case and become *Escalated*. From then on the case drives them.
3. **Investigation.** The analyst assigns the case and records analysis notes.
4. **Internal escalation (optional).** The case can be escalated with a stated reason for review
   before the decision. Neither MiCA nor 2025/885 prescribes a committee: this is a firm's own
   governance choice.
5. **Decision.** The case closes as *STOR to be submitted* or *No STOR*, always with reasoning, and
   every alert in it closes with the same record. Recording a decision sends nothing. The firm
   reports to its competent authority itself (Art. 92(1) MiCA).
6. **Reopening.** A closed case can be reopened with a reason. The earlier decision stays in the
   history.

## 9. Confidentiality and personal data

- **Tipping-off.** Article 5(3) of 2025/885 forbids informing the person concerned of "the
  generation of the alerts", the assessment, or the STOR. Recital 2 adds that "access to such
  alerts should be recorded".
  - The public demo shows alerts to anyone, which suits a market-wide risk tool for users.
  - An internal deployment must restrict access to alerts and log that access.
- **Personal data.** Wallet addresses can be personal data once linked to a person.
  - The app stores no scan results and no wallet addresses, and connecting Phantom shares only a
    public address.
  - Recital 8 of 2025/885 requires data minimisation (Regulation (EU) 2016/679), and Article 3(2)
    allows additional personal data "only for the sole purpose of ensuring appropriate level of
    human analysis".

## 10. Governance, review and record keeping

Article 2(3) of 2025/885 requires the arrangements to be "regularly assessed, at least through an
annually conducted audit and internal review", and "clearly documented in writing, including any
changes or updates", with records kept for 5 years. Article 3(5) requires keeping "the analysis
made and the reasons for submitting or not submitting a STOR" for 5 years.

For this project:

| Item | Where |
|---|---|
| Methodology (this document), versioned in git | `docs/methodology.md` |
| Parameter register with change log | §12, and `/rules` in the app (read from the code) |
| Accuracy validation, re-runnable | `docs/accuracy/`, `npm run verify-accuracy` |
| Alert and case records (evidence snapshot, notes, status history, decision and reasoning) | `/alerts` and `/cases`, browser storage only: no retention guarantee, no 5-year archive |
| Review cycle | Before each release; annually in a deployment |

## 11. Known limitations

1. **Scope.** The app cannot tell whether a token is admitted to trading (§1).
2. **Coverage.** Only public on-chain trades of the scanned token are covered: no order book, no
   CEX activity, no other chains.
3. **Short windows on busy tokens.** Up to 1,500 trades can cover only minutes of a busy token's
   day. Every card states its actual window.
4. **Attribution.** Wallets are addresses, not persons. Trades are attributed to the first signer.
5. **Holder data.** Beta, capped at 40 holders, and can lag the chain.
6. **Uncalibrated thresholds.** Thresholds are reasoned defaults without measured error rates (§7).
7. **Records stay in one browser:** alerts and cases have no server-side retention, no access control and no audit of access (§3, §9, §10).

## 12. Parameter register

| Parameter | Value | Signal | Rationale |
|---|---|---|---|
| Round-trip window | 5 min | 5.1 | Bot round trips on Solana complete within seconds to minutes |
| Min round trips per wallet | 3 | 5.1 | Excludes one-off reversals |
| Max net position change | 10% of traded | 5.1 | "Not decreasing/increasing the size of the position" (2016/522 Annex II 3(a)(ii)) |
| Self-trading threshold | 25% of USD volume | 5.1 | A quarter of volume is a significant proportion (A(a), A(c)) |
| Min trades per wallet | 6 | 5.2 | A cluster needs enough trades to mean repetition |
| Same-size tolerance | ±2% | 5.2 | Absorbs price drift between repeats of one size |
| Min cluster share | 50% of a wallet's trades | 5.2 | Majority of a wallet's activity at one size |
| Uniform-size threshold | 25% of USD volume | 5.2 | As 5.1 |
| Wallets traced | ≤ 10 | 5.3 | RPC budget |
| Linked-group threshold | 50% of traced wallets | 5.3 | Most flagged wallets under common control |
| Turnover threshold | 10× daily | 5.4 | One order of magnitude above full daily rotation |
| Drained-pool floor | $100 | 5.4 | Ratios against near-zero liquidity are meaningless |
| Almost empty on chain | under 0.01 SOL or 1 USDC/USDT in the pool | 5.4 | Nothing meaningful is left to sell into; CoinGecko's reserve can keep its old value |
| Full price rise / give-back | +100% / 50% | 5.5 | Doubling then losing half the gain |
| Hourly candles minimum | 48 | 5.5 | Two days of history before using the hourly view |
| Min seller size | $100 | 5.5 | Excludes dust |
| Concentration range | 20%–60% of supply, trading holders only | 5.6 | Below 20% is dispersed; above 60% leaves price control with a few holders that trade |
| Holder decline for full score | −20% in 7 days | 5.6 | A fifth of holders leaving in a week |
| Overall levels | Elevated 25, High 50 | 6 | Prioritisation bands |

**Change log**

- 2026-12-03: initial thresholds. Two design choices were made at this point: repeated sizes use
  the densest ±2% cluster rather than a spread measure such as the coefficient of variation, which
  misses bots that mix in other sizes; and liquidity uses pool reserves, because the token-level
  reserve counts only the token's own side and would double turnover.
- 2026-12-04: limitations added for first-signer attribution and holder snapshot lag (accuracy
  checks).
- 2026-12-04: holder concentration counts only top holders with DEX trades on record (§5.6). Reason:
  the calibration run raised the all-holders version on 10 of 12 established tokens, driven by
  treasury, vesting and exchange wallets. Thresholds unchanged.
- 2026-12-26: pools read as almost empty on chain no longer count in the volume/liquidity ratio.
  Reason: the outcome follow-up (§7) found emptied pools for which CoinGecko still listed their old
  reserve. The runs in §7 predate this check, so some of their volume/liquidity raises used an
  outdated reserve.
- 2026-12-26: a token with no trades in the last 24 hours gets "unavailable" instead of 0 for the two
  trade-pattern signals, and the overall level is "not enough data" instead of "low" when the deepest
  pool is empty on chain or only holder data is available. Thresholds unchanged.

## 13. Sources

All texts were read on 2026-12-04.

- Regulation (EU) 2023/1114 (MiCA), Articles 86, 91, 92. OJ L 150, 9.6.2023.
  https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32023R1114
- Commission Delegated Regulation (EU) 2025/885 of 29 April 2025 (RTS on arrangements, systems and
  procedures to prevent, detect and report market abuse; STOR template). OJ L, 20.8.2025.
  https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32025R0885
- Regulation (EU) No 596/2014 (MAR), Annex I. https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32014R0596
- Commission Delegated Regulation (EU) 2016/522, Annex II (indicators of manipulative behaviour).
  https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0522
- Commission Delegated Regulation (EU) 2016/957, Article 2. This is the MAR counterpart of
  2025/885, and its general requirements are worded almost identically.
  https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0957

Powered by [Coingecko API](https://www.coingecko.com/en/api).
