// Joins a wallet's token balances (Solana RPC) with CoinGecko market data. Pure.
// Holding value = balance x CoinGecko price, in decimal arithmetic. A token without a
// CoinGecko price gets no value (null), never zero.

import Decimal from "decimal.js";

import type { CgResult } from "@/lib/coingecko/core";
import type { Envelope, Token } from "@/lib/coingecko/types";
import type { HoldingsData } from "@/lib/solana/holdings";

export interface HoldingRow {
  mint: string;
  amount: string;
  name: string | null;
  symbol: string | null;
  imageUrl: string | null;
  priceUsd: string | null;
  valueUsd: string | null;
  volume24hUsd: string | null;
  /** true when CoinGecko returned this token. */
  onCoinGecko: boolean;
  /** false when the token was not sent to CoinGecko (lookup cap) or its lookup failed. */
  lookedUp: boolean;
}

export interface HoldingsReport {
  wallet: string;
  rows: HoldingRow[];
  tokenAccounts: number;
  /** Mints with a balance, before the lookup cap. */
  heldTokens: number;
  /** Mints CoinGecko answered for (capped by the credit budget; failed batches excluded). */
  lookedUp: number;
  /** Lookup batches that failed, with the reason. Their tokens show without market data. */
  lookupErrors: string[];
  rpcErrors: string[];
  rpc: "public" | "custom";
  fetchedAt: string;
  sources: { label: string; url: string; fetchedAt: string }[];
}

export function buildHoldingsReport(
  data: HoldingsData,
  lookups: { mints: string[]; result: CgResult<Envelope<Token[]>> }[],
  rpc: "public" | "custom",
): HoldingsReport {
  const market = new Map<string, Token>();
  const lookupErrors: string[] = [];
  const sources: HoldingsReport["sources"] = [{ label: `Solana RPC (${rpc === "public" ? "public endpoint" : "configured endpoint"})`, url: "https://solana.com/docs/rpc", fetchedAt: data.fetchedAt }];
  for (const l of lookups) {
    if (l.result.ok) {
      for (const t of l.result.data.data) market.set(t.attributes.address, t);
      sources.push({ label: "CoinGecko tokens/multi", url: l.result.url, fetchedAt: l.result.fetchedAt });
    } else {
      lookupErrors.push(`${l.mints.length} tokens: ${l.result.message}`);
    }
  }
  const lookedUp = new Set(lookups.filter((l) => l.result.ok).flatMap((l) => l.mints));

  const rows: HoldingRow[] = data.holdings.map((h) => {
    const t = market.get(h.mint)?.attributes;
    const price = t?.price_usd ?? null;
    return {
      mint: h.mint,
      amount: h.amount,
      name: t?.name ?? null,
      symbol: t?.symbol ?? null,
      imageUrl: t?.image_url ?? null,
      priceUsd: price,
      valueUsd: price !== null ? new Decimal(h.amount).mul(price).toString() : null,
      volume24hUsd: t?.volume_usd?.h24 ?? null,
      onCoinGecko: !!t,
      lookedUp: lookedUp.has(h.mint),
    };
  });

  // Highest value first; then tokens CoinGecko knows but has no price for; then unknown ones.
  const rank = (r: HoldingRow) => (r.valueUsd !== null ? 0 : r.onCoinGecko ? 1 : r.lookedUp ? 2 : 3);
  rows.sort((a, b) => rank(a) - rank(b) || (a.valueUsd && b.valueUsd ? new Decimal(b.valueUsd).cmp(a.valueUsd) : 0) || a.mint.localeCompare(b.mint));

  return {
    wallet: data.wallet,
    rows,
    tokenAccounts: data.tokenAccounts,
    heldTokens: data.holdings.length,
    lookedUp: lookedUp.size,
    lookupErrors,
    rpcErrors: data.errors,
    rpc,
    fetchedAt: data.fetchedAt,
    sources,
  };
}
