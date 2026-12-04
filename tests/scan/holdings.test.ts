import { describe, expect, it } from "vitest";

import type { CgResult } from "@/lib/coingecko/core";
import type { Envelope, Token } from "@/lib/coingecko/types";
import { buildHoldingsReport } from "@/lib/scan/holdings";
import { getHoldings, toUiAmount } from "@/lib/solana/holdings";
import { RpcError, type Rpc } from "@/lib/solana/rpc";

// Hand-built inputs for logic edge cases (not recorded data).
const account = (mint: string, amount: string, decimals: number) => ({
  account: { data: { parsed: { info: { mint, tokenAmount: { amount, decimals, uiAmountString: "ignored" } } } } },
});

const fakeRpc = (byProgram: Record<string, unknown[] | Error>): Rpc => ({
  label: "public",
  async call<T>(_m: string, params: unknown[]) {
    const v = byProgram[(params[1] as { programId: string }).programId];
    if (v instanceof Error) throw v;
    return { value: v ?? [] } as T;
  },
});

const token = (address: string, price: string | null): Token => ({
  id: `solana_${address}`,
  type: "token",
  attributes: {
    address,
    name: address,
    symbol: address.toUpperCase(),
    decimals: 6,
    image_url: null,
    coingecko_coin_id: null,
    total_supply: null,
    normalized_total_supply: null,
    price_usd: price,
    fdv_usd: null,
    total_reserve_in_usd: null,
    volume_usd: { h24: "10" },
    market_cap_usd: null,
  },
});

const ok = (tokens: Token[]): CgResult<Envelope<Token[]>> => ({
  ok: true,
  data: { data: tokens },
  url: "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/multi/x",
  fetchedAt: "2026-12-04T00:00:00.000Z",
  fromCache: false,
});

describe("toUiAmount", () => {
  it("converts base units exactly", () => {
    expect(toUiAmount("1500000", 6)).toBe("1.5");
    expect(toUiAmount("1", 9)).toBe("0.000000001");
    expect(toUiAmount("123456789012345678901234", 6)).toBe("123456789012345678.901234");
    expect(toUiAmount("42", 0)).toBe("42");
  });
});

describe("getHoldings", () => {
  it("sums accounts per mint, drops empty accounts, reads both token programs", async () => {
    const rpc = fakeRpc({
      TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: [account("a", "1000000", 6), account("a", "500000", 6), account("b", "0", 6)],
      TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: [account("c", "7", 0)],
    });
    const h = await getHoldings(rpc, "w", () => 0);
    expect(h.tokenAccounts).toBe(4);
    expect(h.holdings).toEqual([
      { mint: "a", amount: "1.5", decimals: 6, program: "token" },
      { mint: "c", amount: "7", decimals: 0, program: "token2022" },
    ]);
  });

  it("reports a failed program instead of hiding it", async () => {
    const rpc = fakeRpc({ TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: new RpcError("getTokenAccountsByOwner: rate limited by the RPC", "rate_limited") });
    const h = await getHoldings(rpc, "w", () => 0);
    expect(h.errors).toEqual(["Token-2022: getTokenAccountsByOwner: rate limited by the RPC"]);
  });
});

describe("buildHoldingsReport", () => {
  const data = {
    wallet: "w",
    tokenAccounts: 4,
    errors: [],
    fetchedAt: "2026-12-04T00:00:00.000Z",
    holdings: [
      { mint: "cheap", amount: "1000", decimals: 6, program: "token" as const },
      { mint: "dear", amount: "0.1", decimals: 6, program: "token" as const },
      { mint: "noprice", amount: "5", decimals: 6, program: "token" as const },
      { mint: "spam", amount: "1", decimals: 6, program: "token" as const },
      { mint: "skipped", amount: "1", decimals: 6, program: "token" as const },
    ],
  };

  it("values holdings in decimal arithmetic and sorts by value, then unpriced, unknown, not looked up", () => {
    const r = buildHoldingsReport(
      data,
      [{ mints: ["cheap", "dear", "noprice", "spam"], result: ok([token("cheap", "0.0001"), token("dear", "300.3"), token("noprice", null)]) }],
      "public",
    );
    expect(r.rows.map((x) => [x.mint, x.valueUsd])).toEqual([
      ["dear", "30.03"],
      ["cheap", "0.1"],
      ["noprice", null],
      ["spam", null],
      ["skipped", null],
    ]);
    expect(r.rows.find((x) => x.mint === "spam")).toMatchObject({ onCoinGecko: false, lookedUp: true });
    expect(r.rows.find((x) => x.mint === "skipped")).toMatchObject({ onCoinGecko: false, lookedUp: false });
    expect(r.lookedUp).toBe(4);
  });

  it("keeps a failed CoinGecko batch visible as an error, not as zero values", () => {
    const r = buildHoldingsReport(
      data,
      [{ mints: ["cheap", "dear"], result: { ok: false, kind: "rate_limited", status: 429, message: "Rate limited", url: "u" } }],
      "public",
    );
    expect(r.lookupErrors).toEqual(["2 tokens: Rate limited"]);
    expect(r.rows.every((x) => x.valueUsd === null && !x.lookedUp)).toBe(true);
  });
});
