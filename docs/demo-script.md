# Demo script (3 minutes)

Recorded on the live site, https://solana-surveillance.vercel.app. Live data changes, so read the
numbers off the screen instead of from this script.

The story: **risk signal → alert → case → STOR draft**. A long-tail token is scanned, the raised
signals become alerts, an analyst investigates them in a case and records a decision, and the app
drafts the report in the shape of the EU template.

## Before recording

1. **Clean state.** In the recording browser, open `/alerts` and click "Clear alerts and cases",
   so the queue starts empty.
2. **Warm the cache.** Open QTC (`/token/BBKiikVgRGe4SMdekKUGQ3AKqwJ8xdM1nfD2gtHDANbr`) and wait
   for "Linked wallets" to finish, so in the recording the card loads in seconds instead of
   ~30 s. Then clear the queue again: the warm-up scan has already filled it.
3. **Keep the page open.** In the recording, stay on the QTC page until "Linked wallets" has
   loaded. That alert is added only once tracing finishes.
4. **Prepare text to paste.** Writing on camera is slow, so have these ready:
   - Note: "8 flagged wallets co-sign each other's trades; one buys and its co-signer sells in
     the same transaction."
   - Reasoning: "Repeated round trips between co-signing wallets, 100% of volume in the window,
     no change in beneficial ownership."
5. **Second tab.** Open `docs/methodology.md` on GitHub, scrolled to §3 (the 2025/885 table).
6. **Window size.** Use a browser window about 1280 px wide, zoomed to 110%, so the cards are
   readable.

## Script

| Time | Show | Say |
|---|---|---|
| 0:00–0:15 | Overview: the two "For …" boxes | "Long-tail Solana tokens are where wash trading and pump-and-dumps happen, and where nobody runs surveillance. This is for the compliance and listing teams at exchanges, launchpads and aggregators who have to report it under MiCA, and for traders who want to check a token before they buy. Built on CoinGecko's onchain API and the Solana chain." |
| 0:15–0:30 | Paste the QTC address in the top search bar | "Search takes any token, pool, wallet or transaction. The server pulls CoinGecko trades, candles, holders and traders; the API key never leaves the server." |
| 0:30–0:50 | QTC header: score, "High risk signals", then the "In plain words" box | "Six signals modelled on MAR Annex I indicators, combined into a weighted score. For a trader, the box says in plain words what stands out, and each line jumps to its evidence. Each is an indicator, never a verdict." |
| 0:50–1:10 | Self-trading card: evidence table, then "Check against the Solana ledger" → "Verify 5 on chain", point at "What this cannot show" | "Eight wallets bought and sold back to a flat position again and again. And we don't just trust the feed: each cited transaction is read from the Solana ledger and every token amount is found there, here in a co-signer's balance. Each card says what the data cannot show." |
| 1:10–1:25 | Linked wallets card: graph | "From the chain itself: these wallets co-sign each other's transactions, which needs both private keys." |
| 1:25–1:40 | Sidebar Alerts badge → queue → click Self-trading | "Every raised signal became an alert. The queue is what an analyst works from: severity, status, filters, and the evidence snapshot behind each alert." |
| 1:40–2:10 | Select all → Open case → assignee, paste the note → Close with decision → "STOR to be submitted", paste the reasoning | "The analyst opens a case, records what was checked and decides. A decision always needs its reasoning: Delegated Regulation 2025/885 asks firms to keep the reasons for reporting or not reporting." |
| 2:10–2:35 | "STOR draft →": scroll the six sections, point at a "to be completed" box | "From the case, a draft in the six sections of the EU STOR template: ledger, transaction hashes, wallets, indicators, reasoning. What only a regulated firm knows, like its LEI or the person's identity, is marked to be completed, never guessed." |
| 2:35–2:45 | Rules page | "Every threshold on one page, read straight from the code." |
| 2:45–3:00 | GitHub tab: methodology §3 | "The methodology maps the app against MiCA and 2025/885, including the gaps a regulated firm would still close. And the numbers are checked against the chain. Data: CoinGecko." |

If there is time left over, show Phantom on the Wallets page ("public address only, never a
signature") or the screener's one-click scans.

## Wording to keep

- Say "risk signal", "indicator" and "pattern consistent with".
- Never say "detected", "scam", "rug" or "wash trader" about a token or wallet.
- Say "STOR **draft**". The app submits nothing. The firm reports to its competent authority.
- Say "MiCA applies to crypto-assets admitted to trading". Do not claim that every token is in
  scope.
- Name CoinGecko as the data source at least once on camera. "Data: CoinGecko" is on every card.
