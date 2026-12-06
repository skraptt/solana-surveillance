# Demo script (3 minutes)

Recorded on the live site, https://solana-surveillance.vercel.app. Live data changes, so read the
numbers off the screen instead of from this script.

The story (Analytics track): **the finding first, then the proof.** The study page shows how often
the risk signals fire on long-tail tokens against established ones; one long-tail token is then
scanned, its evidence checked against the ledger, and the raised signals carried through
**alert → case → STOR draft**.

## Before recording

1. **Pick the token on the day (about 15 minutes before recording).** Signals read the last
   24 hours, so a token that was active last week may be quiet now (QTC stopped trading on
   2026-12-03). Open **Screener**, then "Open scan" on the flagged tokens one by one until one
   shows **High risk signals** with self-trading, repeated sizes and linked wallets raised.
   Copy its address. That is "the token" below. If none qualifies, use the one with the most
   raised signals and adjust the script's lines to what it shows.
2. **Clean state.** In the recording browser, open `/alerts` and click "Clear alerts and cases",
   so the queue starts empty.
3. **Warm the cache.** Open the token's page and wait for "Linked wallets" to finish, so in the
   recording the card loads in seconds instead of ~30 s. Then clear the queue again: the warm-up
   scan has already filled it. Record within a few minutes, while the server cache is warm and
   the data has not moved.
4. **Keep the page open.** In the recording, stay on the token's page until "Linked wallets" has
   loaded. That alert is added only once tracing finishes.
5. **Prepare text to paste.** Writing on camera is slow. Write these from what the token's cards
   show, for example:
   - Note: "N flagged wallets co-sign each other's trades; the ledger check finds a sell leg in a
     co-signer's balance."
   - Reasoning: "Repeated round trips between linked wallets, X% of volume in the window, no
     change in beneficial ownership."
6. **Study tab.** Open `/study` in the recording browser; the video starts there.
7. **Second tab.** Open `docs/methodology.md` on GitHub, scrolled to §3 (the 2025/885 table).
8. **Window size.** Use a browser window about 1280 px wide, zoomed to 110%, so the cards are
   readable.

## Script

| Time | Show | Say |
|---|---|---|
| 0:00–0:20 | `/study`: the two tiles, then the chart | "How common are wash-trading patterns in the Solana long tail? We ran the same scan on the 18 most traded long-tail tokens and on 12 established ones: 14 against 0 reached Elevated or High risk signals. Self-trading and volume far above liquidity separate them; holder concentration does not. Raise rates, not findings: nobody has labelled these tokens." |
| 0:20–0:30 | Paste the token's address in the top search bar | "Here is one token, scanned live. The server pulls CoinGecko trades, candles, holders and traders; the API key never leaves the server." |
| 0:30–0:50 | Token header: score, "High risk signals", then the "In plain words" box | "Six signals modelled on MAR Annex I indicators, combined into a weighted score. For a trader, the box says in plain words what stands out, and each line jumps to its evidence. Each is an indicator, never a verdict." |
| 0:50–1:10 | Self-trading card: evidence table, then "Check against the Solana ledger" → "Verify 5 on chain", point at "What this cannot show" | "These wallets bought and sold back to a flat position again and again. And we don't just trust the feed: each cited transaction is read from the Solana ledger and every token amount is found there. Each card says what the data cannot show." (If a leg shows "in a co-signer's balance", say so: the trade ran through a second wallet that signed the same transaction.) |
| 1:10–1:25 | Linked wallets card: graph | "From the chain itself: these wallets co-sign each other's transactions, which needs both private keys." |
| 1:25–1:40 | Sidebar Alerts badge → queue → click Self-trading | "Every raised signal became an alert. The queue is what an analyst works from: severity, status, filters, and the evidence snapshot behind each alert." |
| 1:40–2:10 | Select all → Open case → assignee, paste the note → Close with decision → "STOR to be submitted", paste the reasoning | "The analyst opens a case, records what was checked and decides. A decision always needs its reasoning: Delegated Regulation 2025/885 asks firms to keep the reasons for reporting or not reporting." |
| 2:10–2:40 | "STOR draft →": scroll the six sections, point at a "to be completed" box | "From the case, a draft in the six sections of the EU STOR template: ledger, transaction hashes, wallets, indicators, reasoning. What only a regulated firm knows, like its LEI or the person's identity, is marked to be completed, never guessed." |
| 2:40–3:00 | GitHub tab: methodology §3 | "Every threshold is on the Rules page, read from the code. The methodology maps the app against MiCA and 2025/885, including the gaps a regulated firm would still close. And the numbers are checked against the chain. Market data: powered by Coingecko API." |

If there is time left over, show Phantom on the Wallets page ("public address only, never a
signature") or the screener's one-click scans.

## Wording to keep

- Say "risk signal", "indicator" and "pattern consistent with".
- Never say "detected", "scam", "rug" or "wash trader" about a token or wallet.
- Say "STOR **draft**". The app submits nothing. The firm reports to its competent authority.
- Say "MiCA applies to crypto-assets admitted to trading". Do not claim that every token is in
  scope.
- Name CoinGecko as the data source at least once on camera. "Powered by Coingecko API" is on every card.
