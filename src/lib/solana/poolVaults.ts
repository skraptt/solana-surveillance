// Token balances an AMM pool really holds, read from the chain. CoinGecko's `reserve_in_usd` can stay
// at its last value after a pool is emptied (2026-12-26: "cooked" still showed $157k with 0.000002 SOL in
// the pool), so the follow-up reads the vaults instead of trusting it.
// Supports PumpSwap (vaults are owned by the pool account) and Meteora DAMM v2 (vault addresses are
// stored in the pool account). Other DEXes return null: "not read", never zero.

import type { Rpc } from "./rpc";

export const WSOL = "So11111111111111111111111111111111111111112";
const PUMPSWAP = "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA";
const DAMM_V2 = "cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG";
const TOKEN_PROGRAMS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
// Meteora DAMM v2 pool account: 8-byte discriminator, 160 bytes of fee settings, two mints, two vaults.
const DAMM_V2_VAULT_OFFSET = 232;

export interface VaultBalance {
  mint: string;
  /** Decimal string in token units. */
  amount: string;
}

interface ParsedTokenAccount {
  data: { parsed: { info: { mint: string; tokenAmount: { uiAmountString: string } } } };
}

const balance = (a: ParsedTokenAccount): VaultBalance => ({
  mint: a.data.parsed.info.mint,
  amount: a.data.parsed.info.tokenAmount.uiAmountString,
});

export async function readPoolVaults(rpc: Rpc, pool: string): Promise<VaultBalance[] | null> {
  const info = await rpc.call<{ value: { owner: string } | null }>("getAccountInfo", [
    pool,
    { encoding: "base64", dataSlice: { offset: 0, length: 0 } },
  ]);
  if (info.value?.owner === PUMPSWAP) {
    const out: VaultBalance[] = [];
    for (const programId of TOKEN_PROGRAMS) {
      const r = await rpc.call<{ value: { account: ParsedTokenAccount }[] }>("getTokenAccountsByOwner", [
        pool,
        { programId },
        { encoding: "jsonParsed" },
      ]);
      out.push(...r.value.map((v) => balance(v.account)));
    }
    return out;
  }
  if (info.value?.owner === DAMM_V2) {
    const vaults: string[] = [];
    for (const offset of [DAMM_V2_VAULT_OFFSET, DAMM_V2_VAULT_OFFSET + 32]) {
      const r = await rpc.call<{ value: { data: [string, string] } }>("getAccountInfo", [
        pool,
        { encoding: "base58", dataSlice: { offset, length: 32 } },
      ]);
      vaults.push(r.value.data[0]);
    }
    const r = await rpc.call<{ value: (ParsedTokenAccount | null)[] }>("getMultipleAccounts", [vaults, { encoding: "jsonParsed" }]);
    return r.value.filter((a): a is ParsedTokenAccount => a !== null).map(balance);
  }
  return null;
}
