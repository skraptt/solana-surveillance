// Hand-built trades for testing signal LOGIC on edge cases. Never used in the app or UI.
import type { Trade } from "@/lib/coingecko/types";

export const TOKEN = "TokenMint1111111111111111111111111111111111";
export const SOL = "So11111111111111111111111111111111111111112";
let n = 0;

export function trade(o: {
  wallet: string;
  side: "buy" | "sell";
  t: number; // seconds from epoch start of the test
  token: string; // token amount
  quote?: string; // SOL amount
  usd?: string;
  tx?: string;
  pool?: string;
  kind?: "buy" | "sell"; // CoinGecko's kind; defaults to side
}): Trade {
  n++;
  const buy = o.side === "buy";
  const quote = o.quote ?? "1";
  return {
    id: `t${n}`,
    type: "trade",
    attributes: {
      block_number: n,
      block_timestamp: new Date(1_800_000_000_000 + o.t * 1000).toISOString(),
      tx_hash: o.tx ?? `tx${n}`,
      tx_from_address: o.wallet,
      kind: o.kind ?? o.side,
      from_token_address: buy ? SOL : TOKEN,
      to_token_address: buy ? TOKEN : SOL,
      from_token_amount: buy ? quote : o.token,
      to_token_amount: buy ? o.token : quote,
      price_from_in_usd: "0",
      price_to_in_usd: "0",
      price_from_in_currency_token: "0",
      price_to_in_currency_token: "0",
      volume_in_usd: o.usd ?? "100",
      is_anomalous: false,
      pool_address: o.pool ?? "PoolA",
      pool_dex: "test",
    },
  };
}
