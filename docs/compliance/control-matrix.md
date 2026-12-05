# Control matrix: Delegated Regulation (EU) 2025/885

Long-tail Solana market surveillance · version 1.0 · 2026-12-05

This document tests the app against every obligation in Commission Delegated Regulation (EU)
2025/885, the RTS under Article 92 MiCA on arrangements, systems and procedures to prevent, detect
and report market abuse. It follows the format of a compliance control matrix: requirement →
control → type → evidence of operation → how to test → status → gap and remediation.

It complements [methodology.md](../methodology.md), which explains how the signals work. This
document asks a different question: **if a firm deployed this app, which of its 2025/885 obligations
would the app discharge, which would it support, and which would remain entirely with the firm?**

> **Status.** A hackathon project assessed as if it were a firm's surveillance tool. It is not the
> system of a regulated entity and this is not legal advice. Requirements are paraphrased with short
> quotes. Check the wording against the Official Journal text in [Sources](#7-sources) before relying
> on it.

---

## 1. How to read the matrix

**Status**

| Status | Meaning |
|---|---|
| **Met** | The app performs the control, and the evidence column shows where an auditor can see it working. |
| **Partial** | The app performs part of the control, or performs it in a form that would not satisfy a regulated deployment as it stands. The gap column says what is missing. |
| **Gap** | Within the app's role, but not built. |
| **Firm** | A firm-level obligation (governance, staffing, submission). No software discharges it. The app may support it. |
| **N/A** | Does not apply to this app's setting, with the reason. |

**Type.** *Detective* or *preventive*; *automated*, *manual* or *hybrid* (automated output plus
recorded human judgement).

**Scope of the app.** The app monitors public on-chain DEX trades of Solana tokens. It has no client
order flow, no order book and no off-chain data. A firm that is a PPAET (person professionally
arranging or executing transactions in crypto-assets) would use it as one detection component
alongside monitoring of its own orders and transactions.

---

## 2. Summary

| Article | Subject | Met | Partial | Gap | Firm | N/A |
|---|---|---:|---:|---:|---:|---:|
| 2 | General requirements | 0 | 5 | 0 | 3 | 0 |
| 3 | Prevention, monitoring, detection | 3 | 4 | 0 | 1 | 1 |
| 4 | Training | 0 | 0 | 0 | 1 | 0 |
| 5 | Reporting (STOR) | 1 | 2 | 1 | 1 | 0 |
| 6 | Timing of STORs | 0 | 2 | 1 | 0 | 0 |
| 7, 8 | Competent authorities | 0 | 0 | 0 | 0 | 2 |
| **Total (28 controls)** | | **4** | **13** | **2** | **6** | **3** |

C-3.3b is counted as Partial: the order-book part does not apply, the replay part is partly met.

**Reading the summary.** The app is strong where detection and evidence quality matter: alert
generation, individual and comparative transaction analysis, human analysis supported by evidence,
documented reasoning for every decision. It is weak where an institution's infrastructure
matters: retained records, access control, segregation of duties, continuous monitoring. Those are
the items in the [gap register](#5-gap-register-and-remediation).

---

## 3. Matrix

### Article 2: General requirements

| ID | Requirement | Control in the app | Type | Evidence of operation | How to test | Status | Gap and remediation |
|---|---|---|---|---|---|---|---|
| C-2.1a | **Art. 2(1)(a)** "Effective and ongoing monitoring" of all orders received and transmitted and all transactions executed, to prevent, detect and identify possible market abuse. | Six signals over the scanned token's on-chain trades (up to 1,500 across all pools, or the deepest pool's last 300). Screener over long-tail pools picks tokens to scan. | Detective, automated | Signal cards with evidence rows and data window; `docs/calibration/` runs | Scan a token; confirm each signal shows a window, evidence and sources. `npm test` | **Partial** | Not ongoing: scans run on request. No client orders. → G-03 (scheduled watch list). Firm must monitor its own order flow. |
| C-2.1b | **Art. 2(1)(b)** Ongoing monitoring of "aspects of the functioning of the distributed ledger technology", including the consensus mechanism. | Linked-wallets signal reads signers, SOL transfers and first funders from the Solana RPC. | Detective, automated | Linked-wallets card, cluster graph | Scan a token with flagged wallets; open the cluster view. | **Partial** | Transaction-level DLT aspects only; no consensus, validator or mempool monitoring. Out of scope for a DEX analytics tool; state it in the firm's own coverage assessment. |
| C-2.1c | **Art. 2(1)(c)** Transmission of STORs to competent authorities using the Annex template. | `/reports` builds a STOR draft arranged after the Annex's six sections; print/PDF and JSON export. | Hybrid | `/reports` page; `src/lib/report/stor.ts`; `tests/report/` | Open a case closed as "STOR to be submitted"; generate the draft; check every section is present. | **Firm** | Transmission is the firm's act (Art. 5(2)(b)). The app deliberately never submits. |
| C-2.2 | **Art. 2(2)** Monitoring applies irrespective of capacity, client type, and whether on or outside a trading platform. | All trades of the token are analysed whatever wallet placed them; DEX trades are by definition outside a trading platform. | Detective, automated | Evidence rows list every wallet | Confirm no wallet or trade type is filtered out except aggregator routing (documented in methodology §5.1). | **Partial** | Covers on-chain activity only, not CEX venues. |
| C-2.3a | **Art. 2(3)(a)** Arrangements "appropriate and proportionate" to the scale, size and nature of the business. | — | — | — | — | **Firm** | Proportionality is assessed against the firm's own business. |
| C-2.3b | **Art. 2(3)(b)** Regularly assessed, "at least through an annually conducted audit and internal review", and updated. | Calibration run (`npm run calibrate`), accuracy checks against the chain (`npm run verify-accuracy`), parameter change log. | Detective, hybrid | `docs/calibration/`, `docs/accuracy/`, methodology §12 change log | Re-run both scripts; compare with the previous run; confirm any threshold change has a log entry. | **Partial** | The tools for review exist; there is no review owner, schedule or sign-off. → G-07. |
| C-2.3c | **Art. 2(3)(c)** "Clearly documented in writing, including any changes", kept 5 years. | Methodology, parameter register, this matrix, all versioned in git. `/rules` reads thresholds from the code, so the page cannot drift from what runs. | Preventive, automated | Git history of `docs/`; `/rules` | Compare `/rules` with methodology §12; check the change log covers each threshold commit. | **Partial** | Git is not a controlled records system with a retention guarantee. → G-01. |
| C-2.4 | **Art. 2(4)** On request, provide the competent authority with information on the assessment, including the level of automation. | Methodology §3 states what is automated (signals, alerts) and what is human (analysis, decision). | — | methodology §3, §8.1 | Read-through. | **Firm** | The firm answers the authority; the documentation supports the answer. |

### Article 3: Prevention, monitoring and detection

| ID | Requirement | Control in the app | Type | Evidence of operation | How to test | Status | Gap and remediation |
|---|---|---|---|---|---|---|---|
| C-3.1a | **Art. 3(1)(a)** Cover "the full range of trading activities". | Buys, sells, atomic round trips in one transaction, all pools of the token; anomalous trades included and flagged. | Detective, automated | Trade direction derived from token addresses (`src/lib/signals/trades.ts`); `include_anomalous=true` | `npm test` (`tests/signals/selfTrading.test.ts`: buy/sell comes from token addresses even when `kind` says the opposite). | **Partial** | On-chain spot swaps only. No lending, perpetuals or CEX activity. |
| C-3.1b | **Art. 3(1)(b)** "Produce alerts indicating activities requiring further analysis". | Every raised signal with evidence becomes an alert in `/alerts` with severity, evidence snapshot and history. A score without evidence is never shown as raised. | Detective, automated | `/alerts`; `src/lib/alerts/model.ts` (`isRaised` requires evidence); `tests/alerts/` | Scan a token that raises a signal; confirm an alert appears; rescan; confirm it updates instead of duplicating. | **Met** | — |
| C-3.1c | **Art. 3(1)(c)** (CASPs operating a trading platform) analyse each order and transaction on the platform; prevent repeated behaviour on the platform. | — | — | — | — | **N/A** | The app is not a trading platform and has no order book. |
| C-3.1d | **Art. 3(1)(d)** Analyse "individually and comparatively" each transaction and each order, inside and outside a trading platform, whether or not on DLT. | Individually: each evidence row is one transaction with hash, wallet, amounts and UTC time, checkable against the ledger in the app. Comparatively: shares of volume, size clusters, wallet clusters, cohort calibration. | Detective, automated | Evidence tables; "Check against the Solana ledger" | Open a self-trading alert; click "Verify 5 on chain"; confirm each leg is found in the ledger. | **Met** | Orders (as opposed to executed swaps) do not exist on AMMs; off-chain data not covered (see C-2.2). |
| C-3.2 | **Art. 3(2)** "An appropriate level of human analysis"; additional personal data only for that purpose. | No automated decision. Each signal card states what the data cannot prove and the legitimate explanations. Closing an alert or deciding a case requires written reasoning. The app collects no personal data beyond public wallet addresses. | Hybrid | Limitations on every card; required-reason forms (`TransitionError` in `src/lib/alerts/cases.ts`) | Try to close an alert or decide a case with an empty reason; confirm it is refused. | **Met** | Analyst competence is a firm matter (Art. 4). |
| C-3.3a | **Art. 3(3)** Employ ICT systems proportionate to the business. | The app is such a system. | Detective, automated | — | — | **Partial** | Fit for a demonstration; production would need uptime, monitoring and change control. |
| C-3.3b | **Art. 3(3)** Systems capable of "deferred automated reading, replaying and analysis of order book data", with capacity for algorithmic trading. | Each alert keeps its evidence snapshot, data window and source timestamps, so the analysed data can be re-read later. | Detective, automated | Alert evidence snapshot (`snapshotKey`) | Close the browser; reopen `/alerts`; confirm the evidence is unchanged. | **N/A** (order books) / **Partial** (replay) | AMM pools have no order book. Deferred replay of the trade data exists only per alert; there is no store of raw responses to rerun a scan for a past date. → G-03. |
| C-3.4 | **Art. 3(4)** Outsourcing or group delegation of monitoring and alert generation by written agreement; the firm "shall remain fully responsible"; for third parties, retain expertise to evaluate, supervise and manage the provider, and have direct access to all information on data analysis and alert generation. | If a firm used this app as a provider: the logic is open source, every threshold is on `/rules`, every alert carries its inputs, sources and limitations, and the calibration and accuracy runs are reproducible. | — | Public repository; `/rules`; methodology | A firm's oversight team can rerun `npm test`, `npm run calibrate` and `npm run verify-accuracy`. | **Firm** | The agreement, oversight and termination rights are the firm's. The app's transparency makes Art. 3(4)(b) "direct access" achievable. Data comes from CoinGecko, a further provider the firm would have to assess. |
| C-3.5 | **Art. 3(5)** Keep for 5 years the analysis of orders, transactions and DLT aspects, including "the reasons for submitting or not submitting a STOR"; provide on request. | Alerts and cases keep evidence snapshot, notes, status history with timestamps, decision and reasoning. STOR draft exportable as JSON and PDF. | Preventive, automated | `/alerts`, `/cases` histories; `src/lib/alerts/cases.ts` | Close a case as "No STOR"; confirm the reason is on the case and on each of its alerts. | **Partial** | Records live only in one browser's `localStorage`: no retention, no backup, no immutability, editable by anyone with the browser. → G-01. |

### Article 4: Training

| ID | Requirement | Control in the app | Type | Evidence of operation | How to test | Status | Gap and remediation |
|---|---|---|---|---|---|---|---|
| C-4 | **Art. 4** "Effective and comprehensive training" for staff involved in prevention, monitoring, detection and identification, regular and proportionate. | Every signal card explains its logic, its MAR Annex I mapping, its legitimate explanations and its limitations; `/rules` and the methodology describe each threshold. | — | `/rules`; signal cards; methodology §5 | — | **Firm** | The material can serve as training content. Training itself, attendance records and refreshers are the firm's. → G-08 for an analyst guide. |

### Article 5: Reporting suspicious orders or transactions

| ID | Requirement | Control in the app | Type | Evidence of operation | How to test | Status | Gap and remediation |
|---|---|---|---|---|---|---|---|
| C-5.1 | **Art. 5(1)** Effective arrangements to assess whether circumstances indicate market abuse, with an appropriate level of human analysis. | Alert → case → investigation notes → optional internal escalation → decision (STOR / no STOR) with reasoning → reopen with reason. | Hybrid | `/cases`; case history | Walk one alert from New to a decided case; read the history. | **Partial** | One person can raise, analyse and decide; the assignee is free text with no identity. → G-02 (four-eyes), G-01 (identity). |
| C-5.2a | **Art. 5(2)(a)** Use the Annex template, completing the relevant fields "clearly and accurately", including attachments. | STOR draft fills only what the evidence holds (crypto-asset, DLT, UTC times, hashes, volumes, wallets, indicators) and lists the rest as "to be completed by the reporting entity". | Hybrid | `/reports`; `src/lib/report/stor.ts`; `tests/report/` | Generate a draft; check that no field is filled with a guess. | **Partial** | The Annex says that where information is unavailable the field gets "NA" with an explanation. The draft lists missing fields but has no NA-with-reason entry. → G-04. |
| C-5.2b | **Art. 5(2)(b)** Submit by the electronic means the competent authority specifies. | — | — | — | — | **Firm** | The app never submits ("STOR draft", never "submitted"). |
| C-5.2c | **Art. 5(2)** The STOR is "based on facts and analysis", considering all information available. | Indicators come with raw records; the reasoning field is the analyst's own and is required. The draft states that reasons must be the reporting entity's own words. | Hybrid | STOR draft Section 3 | Check that Section 3 separates the app's indicators from the analyst's reasoning. | **Met** | — |
| C-5.3 | **Art. 5(3)** Confidentiality: the suspected person and anyone without a need to know must not learn of alerts, the assessment, or a STOR. Recital 2: access to alerts "should be recorded". | Nothing leaves the browser; the app contacts no one; recording a decision sends nothing. | Preventive | `src/lib/alerts/store.ts` (browser only) | Inspect network traffic while working a case: no request carries alert or case data. | **Gap** | The public deployment shows signals to anyone, which is fine for a market-wide risk tool but not for an internal surveillance queue. No access control and no access log. → G-01. |

### Article 6: Timing of STORs

| ID | Requirement | Control in the app | Type | Evidence of operation | How to test | Status | Gap and remediation |
|---|---|---|---|---|---|---|---|
| C-6.1 | **Art. 6(1)** Submit "without delay" once reasonable suspicion is formed. | Every alert and case event is timestamped, so time from alert to decision is measurable after the fact. | Detective, manual | Case history timestamps | Compare the alert's raised time with the case decision time. | **Partial** | No ageing indicator or overdue warning. → G-05. |
| C-6.2 | **Art. 6(2)** Allow STORs on past activity when suspicion arises later; explain the delay. | A closed case can be reopened with a reason; the earlier decision stays in the history. Alerts keep their evidence snapshot. | Hybrid | Reopen form; case history | Reopen a "No STOR" case; decide again as STOR; confirm both decisions remain. | **Partial** | The STOR draft has no field explaining the delay between the activity and the report. → G-04. |
| C-6.3 | **Art. 6(3)** Submit relevant additional information learned after the STOR; answer the authority's requests. | — | — | — | — | **Gap** | No follow-up record linked to a decided case. → G-06. |

### Articles 7 and 8: Competent authorities

| ID | Requirement | Status | Reason |
|---|---|---|---|
| C-7 | **Art. 7** Exchange of STORs between competent authorities. | **N/A** | Obligation of competent authorities. |
| C-8 | **Art. 8** Coordination for cross-border market abuse. | **N/A** | Obligation of competent authorities. |

### Recitals that set expectations

| Recital | Expectation | How the app responds |
|---|---|---|
| 2 | Human analysis "by appropriately trained staff"; access to alerts "should be recorded"; some automation is expected. | Automation stops at the alert; analysis is human. Access is not recorded (C-5.3, G-01). |
| 8 | Data minimisation under the GDPR. | No scan results or identities are stored; wallet addresses stay in the analyst's browser. |
| 10 | Firms "should not notify all orders received or transactions conducted that have triggered an internal alert". | The vocabulary is "risk signal", never "detected"; a raised signal is a reason to analyse, and the overall score is a prioritisation device, not a suspicion threshold (methodology §6). |
| 11 | Use all publicly available information, including the public ledger. | Public ledger data is the main input; every cited transaction can be checked against the ledger in the app. |
| 14 | Be able to recall and review past STOR analyses. | Cases keep decisions and reasoning; closed cases can be reopened. Retention is browser-bound (G-01). |
| 15 | Analyse and record suspicious activity that did not lead to a STOR, to detect repeated patterns. | "No STOR" decisions are kept with reasoning; the alert queue can be filtered by token. A new alert is not automatically linked to earlier closed alerts on the same token (G-06). |

---

## 4. STOR template coverage

The draft's field-by-field coverage of the Annex is in [methodology §8](../methodology.md#8-from-alert-to-stor).
In summary: Section 2 (crypto-asset, DLT, UTC times, hashes, prices, volumes) and Section 4 (wallet
addresses, including linked wallets) are filled from evidence; Sections 1 and 3 reasons, and Section
4 identities, can only come from the firm. Sections 1–4 are mandatory under the Annex, which is
why G-04 matters.

---

## 5. Gap register and remediation

Priority reflects what a regulated deployment would need first, not effort.

| ID | Gap | Controls affected | Priority | Remediation | Owner |
|---|---|---|---|---|---|
| G-01 | **Records are browser-bound.** No server-side store, no 5-year retention, no immutability, no user identity, no access control, no access log. | C-2.3c, C-3.5, C-5.1, C-5.3; recitals 2, 14 | High | Server-side case store with authenticated users, append-only event log (every view and change recorded), retention policy and export. The pure state model in `src/lib/alerts/` already produces an event history per alert and case, so this is a storage change, not a redesign. | App |
| G-02 | **No segregation of duties.** The analyst who investigates can also decide. | C-5.1 | High | Four-eyes rule: a decision is proposed by one user and approved by another; the case history records both. Requires G-01 for identity. | App + firm |
| G-03 | **Monitoring is on request.** No watch list, no scheduled rescans, no store of raw responses to replay a past date. | C-2.1a, C-3.3b | Medium | Watch list rescanned on a schedule; raw API responses retained per scan, as the test fixtures already are, so a scan can be replayed. | App |
| G-04 | **STOR draft omissions.** No "NA" with an explanation for unavailable mandatory fields; no field explaining a late report. | C-5.2a, C-6.2 | Medium | Per-field "NA: reason" entry for Sections 1–4; a "reason for delay" field shown when the activity predates the decision by more than a configurable period. | App |
| G-05 | **No timeliness control.** Nothing flags alerts or cases that are ageing. | C-6.1 | Medium | Age column and overdue marker in `/alerts` and `/cases`, with the threshold set by the firm. | App + firm |
| G-06 | **No follow-up or recurrence link.** Post-STOR information has nowhere to go; a new alert on a token does not show earlier closed alerts. | C-6.3; recital 15 | Low | "Follow-up" event type on decided cases; on a new alert, list earlier alerts and decisions for the same token and wallets. | App |
| G-07 | **No review cycle.** Calibration and accuracy runs exist but have no owner, schedule or sign-off. | C-2.3b | Low | Review record per run (date, reviewer, conclusion, threshold changes) appended to the change log. | Firm |
| G-08 | **No analyst guide.** Training material is spread across signal cards, `/rules` and the methodology. | C-4 | Low | One-page analyst guide per signal: what it shows, what clears it, what escalates it. | App + firm |

---

## 6. Testing this matrix

Each "How to test" step can be run on the live site or locally from the README. Automated checks:

| Check | Command | What it shows |
|---|---|---|
| Signal logic on recorded real data, alert and case transitions, STOR draft | `npm test` | Controls C-3.1b, C-3.2, C-5.1, C-5.2a work as described |
| Data accuracy against the Solana ledger | `npm run verify-accuracy` | Evidence rows are true records (C-3.1d) |
| Raise rates on established vs long-tail tokens | `npm run calibrate` | Input for the annual review (C-2.3b) |

---

## 7. Sources

Texts read on 2026-12-05.

- Commission Delegated Regulation (EU) 2025/885 of 29 April 2025 supplementing Regulation (EU)
  2023/1114 with regard to regulatory technical standards specifying appropriate arrangements,
  systems and procedures to prevent, detect and report market abuse, the templates to be used for
  reporting suspected market abuse, and coordination procedures between competent authorities for
  the detection and sanctioning of cross-border market abuse. OJ L, 20.8.2025.
  https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32025R0885
- Regulation (EU) 2023/1114 (MiCA), Articles 86, 91, 92.
  https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32023R1114
