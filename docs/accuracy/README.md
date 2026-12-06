# Accuracy checks

Track focus: the numbers must be correct. These checks compare the CoinGecko data the app uses
against the chain itself (Solana RPC) and against GeckoTerminal. Each token has a generated report:

- [jup.md](jup.md): Jupiter, an established token (reference case)
- [mars.md](mars.md): a pump.fun token under heavy trading
- [qtc.md](qtc.md): a token whose activity raises every wash-trading signal

Reproduce with `npm run verify-accuracy -- <label> <token-address>`. A run costs about
4 CoinGecko credits and ~30 RPC calls. Powered by [Coingecko API](https://www.coingecko.com/en/api).

## Results (runs on 2026-12-04, 10:31–10:33 UTC)

| Check | JUP | MARS | QTC |
|---|---|---|---|
| Total supply vs `getTokenSupply` | equal (1.5e-16) | 3e-8 | 1.2e-7 |
| FDV vs CoinGecko price × chain supply | 1.5e-10 | 3e-8 | 1.2e-7 |
| Top-10 holder balances within 1% of chain | 10 of 10 | **3 of 10** | 10 of 10 |
| Sampled trades confirmed on-chain | 15 of 15 | 15 of 15 | 11 of 11 |
| … in the signer's own balance | 8 | 15 | 1 |
| … one leg in a co-signer's account | 1 | 0 | **10** |
| … routed through pool vaults only | 6 | 0 | 0 |
| Trades where CoinGecko's `kind` is reversed for this token | 70 of 600 | 0 of 600 | 0 of 600 |

Supply differences of 1e-7 are tokens burned or minted since CoinGecko last read the supply.

Manual check against GeckoTerminal (JUP / SOL, Meteora pool `C8Gr…NNwg`, 2026-12-04 10:34 UTC):
price $0.2321 vs app $0.23206; liquidity $1.6M vs app $1,594,136; FDV $1.59B vs app $1,592,302,353.

## What the checks found, and what changed in the app

1. **Trade direction.** In 70 of 600 JUP trades, CoinGecko's `kind` is the opposite of the
   direction relative to JUP, because JUP is the quote token in those pools. The app derives
   direction from `from_token_address` / `to_token_address`. All 15 sampled JUP trades,
   reversed-`kind` cases first, agree with the on-chain balance changes.
2. **Attribution to the first signer.** CoinGecko attributes every trade to `tx_from_address`.
   In 10 of 11 sampled QTC transactions, two wallets signed: one wallet's balance received the
   buy, and the sell came out of the **other** signer's account. These are not one wallet
   trading with itself. Two co-signing wallets trade against each other through the pool in one
   transaction. The self-trading and repeated-sizes cards now say this, and the Linked wallets
   card shows those co-signers.
3. **Multi-hop routes.** In 6 of 15 sampled JUP transactions the token moved only between pool
   vaults (arbitrage routes) and never through the signer's account. The amounts match the
   vault transfers exactly.
4. **Holder snapshot lag.** For MARS, CoinGecko returned identical top-holder amounts in runs
   three minutes apart, although `last_updated_at` advanced each time. Over the same minutes the
   on-chain balances of actively trading holders moved by up to tens of percent. The three
   holders that had not traded matched exactly. The holder concentration card now states that
   the holder snapshot can lag the chain on actively traded tokens.

## Not covered

- Pool reserves are not read from the DEX vaults. Each AMM stores them differently, so this
  check uses GeckoTerminal for them.
- Samples are small (11–15 transactions per token) and chosen deterministically: reversed-`kind`
  cases first, then wallets that both bought and sold, then evenly spaced trades.
