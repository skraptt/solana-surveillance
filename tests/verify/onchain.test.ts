import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";

import type { NormTrade } from "@/lib/signals/trades";
import { checkTrade, mintDeltas, tokenDelta, type TokenBalance, type TxWithBalances } from "@/lib/verify/onchain";

// Hand-built transactions for logic edge cases (not recorded data). Amounts in base units, 6 decimals.
const M = "Mint";
const bal = (accountIndex: number, owner: string, amount: string, mint = M): TokenBalance => ({
  accountIndex,
  owner,
  mint,
  uiTokenAmount: { amount, decimals: 6 },
});
const tx = (signers: string[], pre: TokenBalance[], post: TokenBalance[], blockTime = 1_800_000_000): TxWithBalances => ({
  slot: 1,
  blockTime,
  transaction: { signatures: ["sig"], message: { accountKeys: signers.map((pubkey) => ({ pubkey, signer: true, writable: true })), instructions: [] } },
  meta: { err: null, innerInstructions: [], preTokenBalances: pre, postTokenBalances: post },
});
const trade = (side: "buy" | "sell", amount: string, wallet = "W"): NormTrade => ({
  id: `${side}-${amount}`,
  tx: "sig",
  wallet,
  side,
  ts: 1_800_000_000_000,
  usd: new Decimal(1),
  tokenAmount: new Decimal(amount),
  quoteAmount: new Decimal(1),
  quoteToken: "SOL",
  pool: "P",
  anomalous: false,
});
const kinds = (...t: NormTrade[]) => new Map(t.map((x) => [x.id, x.side]));

describe("tokenDelta / mintDeltas", () => {
  it("nets pre and post balances per owner exactly", () => {
    const t = tx(["W"], [bal(1, "W", "1000000"), bal(2, "V", "9000000")], [bal(1, "W", "3500000"), bal(2, "V", "6500000")]);
    expect(tokenDelta(t, "W", M)).toEqual({ delta: "2.5", touched: true });
    expect(mintDeltas(t, M).get("V")?.toString()).toBe("-2.5");
  });
});

describe("checkTrade", () => {
  it("match: the wallet's own balance moved by the trade amount", () => {
    const b = trade("buy", "2.5");
    const t = tx(["W"], [bal(1, "W", "1000000"), bal(2, "V", "9000000")], [bal(1, "W", "3500000"), bal(2, "V", "6500000")]);
    expect(checkTrade([b], kinds(b), t, M).status).toBe("match");
  });

  it("cosigner: the sell leg came out of another signer's account", () => {
    const s = trade("sell", "7");
    const b = trade("buy", "6.99");
    const t = tx(
      ["W", "C"],
      [bal(1, "W", "0"), bal(2, "C", "7000000"), bal(3, "V", "100000000")],
      [bal(1, "W", "6990000"), bal(2, "C", "0"), bal(3, "V", "100010000")],
    );
    const r = checkTrade([s, b], kinds(s, b), t, M);
    expect(r.status).toBe("cosigner");
    expect(r.legs.map((l) => [l.side, l.via, l.account])).toEqual([
      ["sell", "cosigner", "C"],
      ["buy", "wallet", "W"],
    ]);
  });

  it("routed: the token only moved between pool vaults", () => {
    const b = trade("buy", "3.651997");
    const t = tx(["W"], [bal(1, "W", "0"), bal(2, "V1", "10000000"), bal(3, "V2", "0")], [bal(1, "W", "0"), bal(2, "V1", "6348003"), bal(3, "V2", "3651997")]);
    const r = checkTrade([b], kinds(b), t, M);
    expect(r.status).toBe("routed");
    expect(r.legs[0].via).toBe("pool vault");
  });

  it("mismatch when no account moved by the reported amount", () => {
    const b = trade("buy", "5");
    const t = tx(["W"], [bal(1, "W", "0")], [bal(1, "W", "1000000")]);
    expect(checkTrade([b], kinds(b), t, M).status).toBe("mismatch");
  });

  it("reports a reversed CoinGecko kind and a missing transaction", () => {
    const b = trade("buy", "1");
    const r = checkTrade([b], new Map([[b.id, "sell" as const]]), null, M);
    expect(r).toMatchObject({ status: "tx_unavailable", kindReversed: true });
  });
});
