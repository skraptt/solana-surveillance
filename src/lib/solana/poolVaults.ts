// Token balances AMM pools really hold, read from the chain. CoinGecko's `reserve_in_usd` can stay at its
// last value after a pool is emptied (2026-12-26: "cooked" still showed $157k with 0.000002 SOL in the
// pool), so scans, the screener and the study's follow-up read the vaults instead of trusting it.
// Supports PumpSwap and Meteora DAMM v2: both store their vault addresses in the pool account. Pools of
// other DEXes are absent from the result: "not read", never zero.

import Decimal from "decimal.js";

import type { Rpc } from "./rpc";

export const WSOL = "So11111111111111111111111111111111111111112";

/** Byte offset of the first vault address in the pool account; the second follows it. */
const FIRST_VAULT_OFFSET: Record<string, number> = {
  // PumpSwap: discriminator 8, bump 1, index 2, creator 32, base, quote and LP mints 96.
  pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA: 139,
  // Meteora DAMM v2: discriminator 8, fee settings 160, two mints 64.
  cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG: 232,
};

/** CoinGecko DEX ids of the supported programs. */
export const READABLE_DEXES = new Set(["pumpswap", "meteora-damm-v2"]);

/** A pool counts as empty when its quote vault holds less than this: no one can sell into it. */
export const EMPTY_BELOW: Record<string, { amount: string; unit: string }> = {
  [WSOL]: { amount: "0.01", unit: "SOL" },
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { amount: "1", unit: "USDC" },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: { amount: "1", unit: "USDT" },
};

export interface VaultBalance {
  mint: string;
  /** Decimal string in token units. */
  amount: string;
}

/** One reading of several pools. Pools that could not be read are absent. */
export interface PoolBalances {
  checkedAt: string;
  byPool: Record<string, VaultBalance[]>;
}

/** The balance that shows a pool is empty, or null when it is not (or its quote token is not one we judge). */
export function emptyVault(vaults: VaultBalance[] | null | undefined): { amount: string; unit: string } | null {
  for (const v of vaults ?? []) {
    const limit = EMPTY_BELOW[v.mint];
    if (limit && new Decimal(v.amount).lt(limit.amount)) return { amount: v.amount, unit: limit.unit };
  }
  return null;
}

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(bytes: Uint8Array): string {
  let n = BigInt(0);
  for (const b of bytes) n = n * BigInt(256) + BigInt(b);
  let out = "";
  for (; n > BigInt(0); n /= BigInt(58)) out = ALPHABET[Number(n % BigInt(58))] + out;
  for (const b of bytes) {
    if (b !== 0) break;
    out = "1" + out;
  }
  return out;
}

interface TokenAccount {
  data: { parsed?: { info?: { mint: string; tokenAmount: { uiAmountString: string } } } };
}

/** getMultipleAccounts takes at most 100 addresses, and every pool has two vaults. */
export const POOLS_MAX = 50;

/** Vault balances per pool address, in two RPC calls for up to 50 pools. */
export async function readPoolVaults(rpc: Rpc, pools: string[]): Promise<Map<string, VaultBalance[]>> {
  const asked = pools.slice(0, POOLS_MAX);
  const out = new Map<string, VaultBalance[]>();
  if (asked.length === 0) return out;

  const accounts = await rpc.call<{ value: ({ owner: string; data: [string, string] } | null)[] }>("getMultipleAccounts", [asked, { encoding: "base64" }]);
  const wanted: { pool: string; vault: string }[] = [];
  accounts.value.forEach((a, i) => {
    const offset = a ? FIRST_VAULT_OFFSET[a.owner] : undefined;
    if (!a || offset === undefined) return;
    const data = Buffer.from(a.data[0], "base64");
    if (data.length < offset + 64) return;
    for (const o of [offset, offset + 32]) wanted.push({ pool: asked[i], vault: base58(data.subarray(o, o + 32)) });
  });
  if (wanted.length === 0) return out;

  const vaults = await rpc.call<{ value: (TokenAccount | null)[] }>("getMultipleAccounts", [wanted.map((w) => w.vault), { encoding: "jsonParsed" }]);
  vaults.value.forEach((v, i) => {
    const info = v?.data.parsed?.info;
    if (!info) return;
    const list = out.get(wanted[i].pool) ?? [];
    list.push({ mint: info.mint, amount: info.tokenAmount.uiAmountString });
    out.set(wanted[i].pool, list);
  });
  // Half a pool is not a reading.
  for (const [pool, list] of out) if (list.length !== 2) out.delete(pool);
  return out;
}
