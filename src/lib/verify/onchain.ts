// Cross-checks of CoinGecko data against the chain itself (Solana RPC). Pure functions.
// Used by scripts/verify-accuracy.mts; the results go into docs/accuracy/.

import Decimal from "decimal.js";

import type { NormTrade } from "@/lib/signals/trades";
import { toUiAmount } from "@/lib/solana/holdings";
import type { ParsedTransaction } from "@/lib/solana/rpc";

export interface TokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string; decimals: number };
}

/** getTransaction (jsonParsed) result with the token balance fields this module reads. */
export type TxWithBalances = ParsedTransaction & {
  meta: (NonNullable<ParsedTransaction["meta"]> & { preTokenBalances?: TokenBalance[]; postTokenBalances?: TokenBalance[] }) | null;
};

/** Net change of `owner`'s balance of `mint` in one transaction, as an exact whole-token decimal string. */
export function tokenDelta(tx: TxWithBalances, owner: string, mint: string): { delta: string; touched: boolean } {
  const sum = (list: TokenBalance[] | undefined) =>
    (list ?? []).filter((b) => b.owner === owner && b.mint === mint).reduce((acc, b) => acc + BigInt(b.uiTokenAmount.amount), BigInt(0));
  const all = [...(tx.meta?.preTokenBalances ?? []), ...(tx.meta?.postTokenBalances ?? [])].filter((b) => b.owner === owner && b.mint === mint);
  const decimals = all[0]?.uiTokenAmount.decimals ?? 0;
  const d = sum(tx.meta?.postTokenBalances) - sum(tx.meta?.preTokenBalances);
  const ui = d < BigInt(0) ? `-${toUiAmount((-d).toString(), decimals)}` : toUiAmount(d.toString(), decimals);
  return { delta: ui, touched: all.length > 0 };
}

/** Every non-zero change of `mint` balances in the tx, per owner, as whole-token decimal strings. */
export function mintDeltas(tx: TxWithBalances, mint: string): Map<string, Decimal> {
  const m = new Map<string, Decimal>();
  let decimals = 0;
  const add = (list: TokenBalance[] | undefined, sign: 1 | -1) => {
    for (const b of list ?? []) {
      if (b.mint !== mint || !b.owner) continue;
      decimals = b.uiTokenAmount.decimals;
      m.set(b.owner, (m.get(b.owner) ?? new Decimal(0)).plus(new Decimal(b.uiTokenAmount.amount).mul(sign)));
    }
  };
  add(tx.meta?.preTokenBalances, -1);
  add(tx.meta?.postTokenBalances, 1);
  const scale = new Decimal(10).pow(decimals);
  const out = new Map<string, Decimal>();
  for (const [o, d] of m) if (!d.isZero()) out.set(o, d.div(scale));
  return out;
}

/**
 * match: the wallet's own balance moved by what CoinGecko's trades imply.
 * cosigner: every leg is confirmed on-chain, and at least one moved through the account of
 *   ANOTHER signer of the transaction. CoinGecko attributes all legs to `tx_from_address`.
 * routed: every leg is confirmed as a pool-vault balance change, and the token never passed
 *   through the wallet (multi-hop routes).
 */
export type TradeCheckStatus = "match" | "cosigner" | "routed" | "mismatch" | "tx_unavailable";

export interface TradeLeg {
  side: "buy" | "sell";
  amount: string;
  /** Where the leg's amount shows up on-chain. */
  via: "wallet" | "cosigner" | "pool vault" | "not found";
  /** Owner of the account it moved through (for wallet / cosigner / vault). */
  account: string | null;
}

export interface TradeCheck {
  tx: string;
  wallet: string;
  legs: TradeLeg[];
  /** CoinGecko's own `kind` differed from the side we derived from token addresses. */
  kindReversed: boolean;
  /** Net token change CoinGecko implies for the wallet: buys minus sells. */
  expected: string;
  /** Net token change on-chain for the wallet. */
  actual: string | null;
  /** |actual - expected| / gross CoinGecko volume of these trades, or null. */
  relDiff: string | null;
  walletSigned: boolean | null;
  blockTimeMatches: boolean | null;
  status: TradeCheckStatus;
}

/** Relative tolerance for amount checks. Absorbs rounding and small in-tx fees (e.g. pool or creator fees). */
export const AMOUNT_TOLERANCE = new Decimal("0.001");

const near = (a: Decimal, b: Decimal) => a.minus(b).abs().lte(b.abs().mul(AMOUNT_TOLERANCE));

export function checkTrade(
  trades: NormTrade[],
  rawKinds: Map<string, "buy" | "sell">,
  tx: TxWithBalances | null,
  mint: string,
): TradeCheck {
  const { tx: sig, wallet } = trades[0];
  const expected = trades.reduce((acc, t) => (t.side === "buy" ? acc.plus(t.tokenAmount) : acc.minus(t.tokenAmount)), new Decimal(0));
  const unattributed = (): TradeLeg[] => trades.map((t) => ({ side: t.side, amount: t.tokenAmount.toString(), via: "not found", account: null }));
  const base = {
    tx: sig,
    wallet,
    kindReversed: trades.some((t) => rawKinds.get(t.id) !== undefined && rawKinds.get(t.id) !== t.side),
    expected: expected.toString(),
  };
  if (!tx) return { ...base, legs: unattributed(), actual: null, relDiff: null, walletSigned: null, blockTimeMatches: null, status: "tx_unavailable" };

  const signers = new Set(tx.transaction.message.accountKeys.filter((k) => k.signer).map((k) => k.pubkey));
  const walletSigned = signers.has(wallet);
  const tradeSec = Math.round(trades[0].ts / 1000);
  const blockTimeMatches = tx.blockTime === null ? null : Math.abs(tx.blockTime - tradeSec) <= 1;
  const actual = new Decimal(tokenDelta(tx, wallet, mint).delta);
  const gross = trades.reduce((acc, t) => acc.plus(t.tokenAmount), new Decimal(0));
  const rel = gross.isZero() ? null : actual.minus(expected).abs().div(gross);
  const out = { ...base, actual: actual.toString(), relDiff: rel?.toSignificantDigits(4).toString() ?? null, walletSigned, blockTimeMatches };

  if (rel !== null && rel.lte(AMOUNT_TOLERANCE)) {
    return { ...out, legs: trades.map((t) => ({ side: t.side, amount: t.tokenAmount.toString(), via: "wallet", account: wallet })), status: "match" };
  }

  // Attribute each leg to the account it moved through. A signer's balance must move in the
  // trade's direction (buy: up, sell: down); a pool vault moves the other way, so only size counts.
  const deltas = [...mintDeltas(tx, mint).entries()];
  const used = new Set<string>();
  const legs: TradeLeg[] = trades.map((t) => {
    const want = t.side === "buy" ? t.tokenAmount : t.tokenAmount.neg();
    const pick = (pred: (owner: string, d: Decimal) => boolean) => deltas.find(([o, d]) => !used.has(o) && pred(o, d));
    const hit =
      pick((o, d) => o === wallet && near(d, want)) ??
      pick((o, d) => o !== wallet && signers.has(o) && near(d, want)) ??
      pick((o, d) => !signers.has(o) && near(d.abs(), t.tokenAmount));
    if (!hit) return { side: t.side, amount: t.tokenAmount.toString(), via: "not found", account: null };
    used.add(hit[0]);
    const via: TradeLeg["via"] = hit[0] === wallet ? "wallet" : signers.has(hit[0]) ? "cosigner" : "pool vault";
    return { side: t.side, amount: t.tokenAmount.toString(), via, account: hit[0] };
  });

  const status: TradeCheckStatus = legs.some((l) => l.via === "not found")
    ? "mismatch"
    : legs.some((l) => l.via === "cosigner")
      ? "cosigner"
      : legs.some((l) => l.via === "pool vault")
        ? "routed"
        : "match";
  return { ...out, legs, status };
}

/**
 * Picks trade transactions to check, deterministically:
 * first those where CoinGecko's `kind` disagrees with the derived side (the case our logic exists for),
 * then wallets that both bought and sold, then evenly spaced others.
 */
export function pickTradeSample(trades: NormTrade[], rawKinds: Map<string, "buy" | "sell">, n: number): NormTrade[][] {
  const byTxWallet = new Map<string, NormTrade[]>();
  for (const t of trades) {
    const k = `${t.tx}|${t.wallet}`;
    byTxWallet.set(k, [...(byTxWallet.get(k) ?? []), t]);
  }
  const groups = [...byTxWallet.values()];
  const reversed = groups.filter((g) => g.some((t) => rawKinds.get(t.id) !== t.side));
  const sides = new Map<string, Set<string>>();
  for (const t of trades) sides.set(t.wallet, (sides.get(t.wallet) ?? new Set()).add(t.side));
  const twoSided = groups.filter((g) => sides.get(g[0].wallet)!.size === 2);

  const picked: NormTrade[][] = [];
  const seen = new Set<string>();
  const take = (list: NormTrade[][], max: number) => {
    const step = Math.max(1, Math.floor(list.length / Math.max(1, max)));
    for (let i = 0; i < list.length && picked.length < n && max > 0; i += step) {
      const k = `${list[i][0].tx}|${list[i][0].wallet}`;
      if (seen.has(k)) continue;
      seen.add(k);
      picked.push(list[i]);
      max--;
    }
  };
  take(reversed, Math.ceil(n / 3));
  take(twoSided, Math.ceil(n / 3));
  take(groups, n - picked.length);
  return picked;
}

export function relDiff(a: string, b: string): string | null {
  const x = new Decimal(a);
  const y = new Decimal(b);
  if (y.isZero()) return x.isZero() ? "0" : null;
  return x.minus(y).abs().div(y.abs()).toSignificantDigits(4).toString();
}

// ---- In-app check of one cited transaction (the "Verify on chain" button) ----

/** What the server returns for one transaction: only what the check needs, no full transaction. */
export interface ChainTx {
  signature: string;
  blockTime: number | null;
  failed: boolean;
  signers: string[];
  /** Non-zero balance changes of the scanned token, per owner, in whole tokens. */
  deltas: { owner: string; delta: string }[];
}

export function chainSummary(signature: string, tx: TxWithBalances, mint: string): ChainTx {
  return {
    signature,
    blockTime: tx.blockTime,
    failed: tx.meta?.err !== null && tx.meta?.err !== undefined,
    signers: tx.transaction.message.accountKeys.filter((k) => k.signer).map((k) => k.pubkey),
    deltas: [...mintDeltas(tx, mint).entries()].map(([owner, d]) => ({ owner, delta: d.toString() })),
  };
}

export interface RecordLegCheck {
  side: "buy" | "sell";
  wallet: string;
  amount: string;
  via: TradeLeg["via"];
  account: string | null;
  /** On-chain change of that account, when found. */
  onchain: string | null;
}

export interface RecordCheck {
  status: "match" | "cosigner" | "routed" | "mismatch" | "failed";
  legs: RecordLegCheck[];
  /** Block time vs the trade time CoinGecko reports, within 1 s. Null when either is missing. */
  timeMatches: boolean | null;
}

/**
 * Checks the token legs CoinGecko reports for one transaction against its on-chain balance changes.
 * Same attribution rules as checkTrade: per wallet, its own net change first; otherwise each leg is
 * looked for in the wallet, then in another signer's account (direction must match), then in a
 * non-signer account such as a pool vault (size only). Token amounts only: USD values are CoinGecko's.
 */
export function checkRecord(legs: { side: "buy" | "sell"; wallet: string; tokenAmount: string }[], time: string | null, chain: ChainTx): RecordCheck {
  const signers = new Set(chain.signers);
  const deltas = chain.deltas.map((d) => [d.owner, new Decimal(d.delta)] as const);
  const deltaOf = (o: string) => deltas.find(([x]) => x === o)?.[1] ?? null;
  const timeMatches = time && chain.blockTime !== null ? Math.abs(Math.round(Date.parse(time) / 1000) - chain.blockTime) <= 1 : null;
  const used = new Set<string>();
  const out: RecordLegCheck[] = [];

  const byWallet = new Map<string, typeof legs>();
  for (const l of legs) byWallet.set(l.wallet, [...(byWallet.get(l.wallet) ?? []), l]);

  for (const [wallet, ls] of byWallet) {
    const net = ls.reduce((s, l) => (l.side === "buy" ? s.plus(l.tokenAmount) : s.minus(l.tokenAmount)), new Decimal(0));
    const own = deltaOf(wallet);
    // A net-zero round trip leaves the wallet unchanged, which proves nothing: attribute per leg then.
    if (!net.isZero() && own && near(own, net)) {
      used.add(wallet);
      for (const l of ls) out.push({ side: l.side, wallet, amount: l.tokenAmount, via: "wallet", account: wallet, onchain: own.toString() });
      continue;
    }
    for (const l of ls) {
      const amt = new Decimal(l.tokenAmount);
      const want = l.side === "buy" ? amt : amt.neg();
      const pick = (pred: (o: string, d: Decimal) => boolean) => deltas.find(([o, d]) => !used.has(o) && pred(o, d));
      const hit =
        pick((o, d) => o === wallet && near(d, want)) ??
        pick((o, d) => o !== wallet && signers.has(o) && near(d, want)) ??
        pick((o, d) => !signers.has(o) && near(d.abs(), amt));
      if (!hit) {
        out.push({ side: l.side, wallet, amount: l.tokenAmount, via: "not found", account: null, onchain: null });
        continue;
      }
      used.add(hit[0]);
      const via: TradeLeg["via"] = hit[0] === wallet ? "wallet" : signers.has(hit[0]) ? "cosigner" : "pool vault";
      out.push({ side: l.side, wallet, amount: l.tokenAmount, via, account: hit[0], onchain: hit[1].toString() });
    }
  }

  const status: RecordCheck["status"] = chain.failed
    ? "failed"
    : out.some((l) => l.via === "not found")
      ? "mismatch"
      : out.some((l) => l.via === "cosigner")
        ? "cosigner"
        : out.some((l) => l.via === "pool vault")
          ? "routed"
          : "match";
  return { status, legs: out, timeMatches };
}
