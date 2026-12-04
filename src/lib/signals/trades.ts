import Decimal from "decimal.js";

import type { Trade } from "@/lib/coingecko/types";
import type { DataWindow, TxRecord } from "./types";

Decimal.set({ precision: 40 });

export interface NormTrade {
  id: string;
  tx: string;
  wallet: string;
  /** Direction relative to the SCANNED token. Derived from token addresses, not from `kind`:
   *  CoinGecko's `kind` is relative to each pool's base token, so it flips in pools where the
   *  scanned token is the quote side (seen on JUP, 2026-12-03). */
  side: "buy" | "sell";
  ts: number; // ms
  usd: Decimal;
  tokenAmount: Decimal;
  quoteAmount: Decimal;
  quoteToken: string;
  pool: string | null;
  anomalous: boolean;
}

export interface NormalizeResult {
  trades: NormTrade[]; // oldest first
  /** Trades that touch neither side with the scanned token (should not happen; counted, not dropped silently). */
  skipped: number;
}

export function normalizeTrades(raw: Trade[], tokenAddress: string): NormalizeResult {
  const trades: NormTrade[] = [];
  let skipped = 0;
  for (const t of raw) {
    const a = t.attributes;
    let side: "buy" | "sell";
    if (a.to_token_address === tokenAddress) side = "buy";
    else if (a.from_token_address === tokenAddress) side = "sell";
    else {
      skipped++;
      continue;
    }
    trades.push({
      id: t.id,
      tx: a.tx_hash,
      wallet: a.tx_from_address,
      side,
      ts: Date.parse(a.block_timestamp),
      usd: new Decimal(a.volume_in_usd || "0"),
      tokenAmount: new Decimal((side === "buy" ? a.to_token_amount : a.from_token_amount) || "0"),
      quoteAmount: new Decimal((side === "buy" ? a.from_token_amount : a.to_token_amount) || "0"),
      quoteToken: side === "buy" ? a.from_token_address : a.to_token_address,
      pool: a.pool_address ?? null,
      anomalous: a.is_anomalous,
    });
  }
  // API returns newest first; stable sort keeps same-second order deterministic.
  trades.sort((x, y) => x.ts - y.ts);
  return { trades, skipped };
}

/** "token": trades across all of the token's pools; "pool": only the deepest pool (plan fallback). */
export type TradeScope = "token" | "pool";

export const POOL_SCOPE_LIMITATION =
  "The configured CoinGecko plan has no token-level trades, so only the deepest pool's most recent trades (up to 300) were used; trades in the token's other pools are not seen.";

export function tradeWindow(trades: NormTrade[], truncated: boolean, scope: TradeScope = "token"): DataWindow {
  const from = trades.length ? new Date(trades[0].ts).toISOString() : null;
  const to = trades.length ? new Date(trades[trades.length - 1].ts).toISOString() : null;
  const minutes = trades.length ? Math.max(1, Math.round((trades[trades.length - 1].ts - trades[0].ts) / 60_000)) : 0;
  return {
    description: trades.length
      ? `${trades.length} trades ${scope === "token" ? "across all pools" : "in the deepest pool"} over ${minutes} min${truncated ? " (most recent only: more trades existed)" : ""}`
      : "no trades in the last 24h",
    from,
    to,
    records: trades.length,
    truncated,
  };
}

/**
 * Per-transaction detail for the given hashes, from every trade in the window (all legs, all
 * wallets), so a co-signer's leg in the same transaction is included. Unknown hashes are skipped.
 */
export function txRecords(trades: NormTrade[], hashes: Iterable<string>): TxRecord[] {
  const wanted = new Set(hashes);
  const byTx = new Map<string, NormTrade[]>();
  for (const t of trades) if (wanted.has(t.tx)) byTx.set(t.tx, [...(byTx.get(t.tx) ?? []), t]);
  return [...byTx.entries()].map(([hash, legs]) => ({
    hash,
    time: new Date(Math.min(...legs.map((l) => l.ts))).toISOString(),
    legs: legs.map((l) => ({
      side: l.side,
      wallet: l.wallet,
      tokenAmount: l.tokenAmount.toString(),
      usd: l.usd.toFixed(2),
      priceUsd: l.tokenAmount.isZero() ? null : l.usd.div(l.tokenAmount).toSignificantDigits(6).toString(),
      pool: l.pool,
    })),
  }));
}

export function groupByWallet(trades: NormTrade[]): Map<string, NormTrade[]> {
  const m = new Map<string, NormTrade[]>();
  for (const t of trades) {
    const list = m.get(t.wallet);
    if (list) list.push(t);
    else m.set(t.wallet, [t]);
  }
  return m;
}

export function sumUsd(trades: NormTrade[]): Decimal {
  return trades.reduce((s, t) => s.plus(t.usd), new Decimal(0));
}

/** Ratio as a number in 0..1 for scores; the inputs stay exact. */
export function share(part: Decimal, whole: Decimal): number {
  return whole.isZero() ? 0 : part.div(whole).toNumber();
}

export const SOL_MINT = "So11111111111111111111111111111111111111112";
const KNOWN_QUOTES: Record<string, string> = {
  [SOL_MINT]: "SOL",
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "USDC",
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: "USDT",
};

export function quoteSymbol(address: string): string {
  return KNOWN_QUOTES[address] ?? `${address.slice(0, 4)}…${address.slice(-4)}`;
}
