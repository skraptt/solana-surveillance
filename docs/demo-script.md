# Demo script (3 minutes)

Recorded on the live site, https://solana-surveillance.vercel.app. Live data changes, so read the
numbers off the screen instead of from this script. The study page is a fixed snapshot
(2026-12-04), so its numbers are the ones below.

The story (Analytics track): **the finding first, then the proof.** The study page answers one
question with numbers and their uncertainty. One long-tail token is then scanned live to show where
those numbers come from and that they hold up against the chain. The compliance workflow closes it:
what a team does with a raised signal.

About 280 spoken words: room for pauses at a normal pace (about 150 words a minute).

## Before recording

1. **Pick the token (about 10 minutes before).** Signals read the last 24 hours, so pick on the
   day. Open **Screener**, then "Open scan" on the flagged tokens one by one until one shows
   **High risk signals** with self-trading, repeated sizes and linked wallets raised. Each scan
   takes a few seconds; the live site uses a configured RPC, so linked wallets loads in ~3 s.
   Copy its address. If none qualifies, take the one with the most raised signals and adjust the
   lines to what it shows.
2. **Clean state.** Open `/alerts` and click "Clear alerts and cases". The picking scans filled the
   queue; the recorded scan fills it again.
3. **Tabs, in this order:**
   1. `/study`, scrolled to the top
   2. a blank tab for the token (address on the clipboard)
   3. `/study/opengraph-image` (the share card)
   4. the README on GitHub, scrolled to "How Coingecko API is used"
4. **Text to paste.** Typing on camera is slow. Write these from the token's cards, for example:
   - Note: "N flagged wallets co-sign each other's trades; the ledger check finds a sell leg in a
     co-signer's balance."
   - Reasoning: "Repeated round trips between linked wallets, X% of volume in the window, no
     change in beneficial ownership."
5. **Screen.** Browser window about 1280 px wide, zoom 110%. Hide the bookmarks bar, turn on Do
   Not Disturb.
6. **Recorder.** Screen and microphone; the camera is not required, so leave it off (Loom shows a
   camera bubble by default). Stop before 3:00.

## Script

| Time | Show | Say |
|---|---|---|
| 0:00–0:25 | `/study`: the question, then the two tiles | "How common are wash-trading patterns in the Solana long tail? I ran the same surveillance scan on the 18 most traded long-tail tokens and on 12 established ones. 14 of 18 raised Elevated or High risk signals; none of the established did. The samples are small, so the intervals are wide, and they still don't overlap." |
| 0:25–0:45 | Scroll to the chart, then point at "What the numbers say" | "Volume far above liquidity, run-ups that reverse, and self-trading round trips separate the two groups. Holder concentration does not. These are raise rates, not detection rates: nobody has labelled these tokens, and the screener picks by volume, so part of the gap is selection." |
| 0:45–0:55 | Paste the token's address in the top search bar | "Every number there comes from the app's own scan. Here is one long-tail token, live: CoinGecko trades, candles and holders, fetched on the server." |
| 0:55–1:15 | Token header: score, "High risk signals", then the "In plain words" box | "Six signals modelled on MAR Annex I indicators, combined into one score. The box says in plain words what stands out, and each line jumps to its evidence. Each is an indicator, never a verdict." |
| 1:15–1:40 | Self-trading card: evidence table, "Check against the Solana ledger" → "Verify 5 on chain", then "What this cannot show" | "These wallets bought and sold back to a flat position again and again. Is the feed right? Each cited transaction is read from the Solana ledger, and every amount is found there. Each card also says what the data cannot show." (If a leg shows "in a co-signer's balance", say: "this leg ran through a second wallet that signed the same transaction.") |
| 1:40–1:55 | Linked wallets card: graph | "From the chain itself: these wallets co-sign each other's transactions, which needs both private keys." |
| 1:55–2:25 | Alerts badge → queue → Select all → Open case → paste the note → Close with decision "STOR to be submitted", paste the reasoning → "STOR draft →" | "For a compliance team, each raised signal becomes an alert. They group alerts into a case and record a decision with its reasoning, and the app drafts a suspicious transaction report in the six sections of the EU template. What only the firm knows is marked to be completed, never guessed." |
| 2:25–2:45 | Share-card tab | "The study is made to be shared: one link, one card with the finding. And it is not a one-off: `npm run calibrate` reruns the same scan on whatever the screener lists that day." |
| 2:45–3:00 | GitHub README: "How Coingecko API is used", scroll past "How Solana is used" | "Setup, every endpoint, the accuracy checks against the chain and the regulatory gaps are in the README. Market data: powered by Coingecko API." |

If the run is short, show Phantom on the Wallets page ("public address only, never a signature").
If it is long, cut the share-card shot and say its line over the README.

## After recording

- Upload to YouTube as **Unlisted** (not Private) or keep it on Loom with "Anyone with the link".
- Open the link in a private window to confirm it plays without signing in.
- Check the length is 3:00 or less.

## Wording to keep

- Say "risk signal", "indicator" and "pattern consistent with".
- Never say "detected", "scam", "rug" or "wash trader" about a token or wallet.
- Say "STOR **draft**". The app submits nothing. The firm reports to its competent authority.
- Say "MiCA applies to crypto-assets admitted to trading". Do not claim that every token is in
  scope.
- Name CoinGecko as the data source at least once on camera. "Powered by Coingecko API" is on every card.
