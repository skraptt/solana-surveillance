# Demo script (3 minutes)

Recorded on the live site, https://solana-surveillance.vercel.app. Live data changes, so read the
numbers off the screen instead of from this script.

## Before recording

1. Open QTC (`/token/BBKiikVgRGe4SMdekKUGQ3AKqwJ8xdM1nfD2gtHDANbr`) once and wait for
   "Linked wallets" to finish. This warms the server cache, so in the recording the card loads
   in seconds instead of ~30 s.
2. Do the same for JUP (`/token/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`).
3. Have Phantom installed with a wallet that holds a few tokens, or keep a wallet address to paste.
4. Open `docs/accuracy/README.md` on GitHub in a second tab.
5. Use a browser window about 1280 px wide, zoomed to 110%, so the cards are readable.

## Script

| Time | Show | Say |
|---|---|---|
| 0:00–0:15 | Home page | "Long-tail Solana tokens are where wash trading and pump-and-dumps happen, and where nobody runs surveillance. This app applies the market-manipulation indicators of EU MAR Annex I to any Solana token, using CoinGecko's onchain API." |
| 0:15–0:30 | Paste the QTC address, Scan | "I paste a token address. The server pulls CoinGecko trades, candles, holders, top traders and liquidity events. The API key stays on the server." |
| 0:30–0:55 | QTC header: "High risk signals", score, facts row | "The headline is a weighted score of six signals. Each one is an indicator, never a verdict. Annex I itself says these do not in themselves constitute manipulation." Point at deepest pool liquidity "< $0.01" and the GT Score. |
| 0:55–1:25 | Self-trading card: open the evidence table, click one transaction to Solscan | "Eight wallets bought and sold back to a flat position again and again. Every row is a wallet with amounts, and every transaction opens on Solscan. Each card also lists what the data cannot show." Point at "What this cannot show". |
| 1:25–1:55 | Linked wallets card: graph, hover a node | "Then we go to the chain itself. Over Solana RPC we read who signed these trades. These wallets co-sign each other's transactions, which needs both private keys. Our on-chain check found that in most of these pairs one wallet buys and its co-signer sells, inside one transaction." |
| 1:55–2:15 | Run-up card and holders card | "Pump-and-dump side: the price run-up and reversal, liquidity removed by the developer address, and holder concentration with a falling holder count." |
| 2:15–2:30 | Back, scan JUP | "The same scan on Jupiter, an established token, for contrast: low risk, one signal raised, and the card explains why." |
| 2:30–2:45 | Home, Connect Phantom → holdings table → Scan on a row | "Or connect Phantom. The app asks only for your public address, never a signature, then lists what you hold, priced by CoinGecko, so you can scan your own bags." |
| 2:45–3:00 | GitHub tab, docs/accuracy | "Numbers have to be right, so we check CoinGecko against the chain: supply, holder balances and sampled trades. All sampled trades were confirmed on-chain. Two limitations surfaced, and both are written on the cards. Data: CoinGecko." |

## Wording to keep

- Say "risk signal", "indicator" and "pattern consistent with".
- Never say "detected", "scam", "rug" or "wash trader" about a token or wallet.
- Name CoinGecko as the data source at least once on camera. "Data: CoinGecko" is on every card.
