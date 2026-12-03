# Long-tail Solana market surveillance

MAR Annex I-style risk signals for wash trading and pump-and-dump patterns on long-tail Solana
tokens, built on CoinGecko onchain data. Signals are indicators with evidence, not findings of
manipulation.

> Work in progress for the CoinGecko x Superteam "Long Tail" hackathon. Full run instructions and
> demo come later.

## Run locally

```bash
npm install
cp .env.example .env.local   # then add your CoinGecko API key
npm run dev
```

Raw scan data: `http://localhost:3000/api/scan/<solana token or pool address>`

Data: [CoinGecko](https://www.coingecko.com/en/api)
