// SPL token balances of a wallet, from the Solana RPC (classic Token program and Token-2022).
// Framework-free: used by the server route and testable with a fake Rpc.

import type { Rpc } from "./rpc";
import { RpcError } from "./rpc";

export const TOKEN_PROGRAMS = {
  token: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  token2022: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
} as const;

export interface Holding {
  mint: string;
  /** Exact decimal string in whole tokens (uiAmountString), summed over the wallet's accounts for this mint. */
  amount: string;
  decimals: number;
  program: keyof typeof TOKEN_PROGRAMS;
}

export interface HoldingsData {
  wallet: string;
  holdings: Holding[];
  tokenAccounts: number;
  /** Programs whose accounts could not be read; the list is then incomplete. */
  errors: string[];
  fetchedAt: string;
}

interface ParsedTokenAccount {
  account: {
    data: {
      parsed: {
        info: { mint: string; tokenAmount: { amount: string; decimals: number; uiAmountString: string } };
      };
    };
  };
}

/** Adds two non-negative base-unit integer strings. Avoids floating point for token amounts. */
const addBase = (a: string, b: string) => (BigInt(a) + BigInt(b)).toString();

/** Base units to a whole-token decimal string, e.g. ("1500000", 6) -> "1.5". */
export function toUiAmount(base: string, decimals: number): string {
  if (decimals === 0) return BigInt(base).toString();
  const s = BigInt(base).toString().padStart(decimals + 1, "0");
  const int = s.slice(0, -decimals);
  const frac = s.slice(-decimals).replace(/0+$/, "");
  return frac ? `${int}.${frac}` : int;
}

export async function getHoldings(rpc: Rpc, wallet: string, now: () => number = Date.now): Promise<HoldingsData> {
  const byMint = new Map<string, { base: string; decimals: number; program: keyof typeof TOKEN_PROGRAMS }>();
  const errors: string[] = [];
  let tokenAccounts = 0;

  for (const [program, programId] of Object.entries(TOKEN_PROGRAMS) as [keyof typeof TOKEN_PROGRAMS, string][]) {
    try {
      const res = await rpc.call<{ value: ParsedTokenAccount[] }>("getTokenAccountsByOwner", [
        wallet,
        { programId },
        { encoding: "jsonParsed", commitment: "confirmed" },
      ]);
      for (const acc of res.value) {
        tokenAccounts++;
        const { mint, tokenAmount } = acc.account.data.parsed.info;
        if (tokenAmount.amount === "0") continue;
        const prev = byMint.get(mint);
        byMint.set(mint, {
          base: prev ? addBase(prev.base, tokenAmount.amount) : tokenAmount.amount,
          decimals: tokenAmount.decimals,
          program,
        });
      }
    } catch (err) {
      errors.push(`${program === "token" ? "Token program" : "Token-2022"}: ${err instanceof RpcError ? err.message : "request failed"}`);
    }
  }

  return {
    wallet,
    holdings: [...byMint.entries()].map(([mint, h]) => ({ mint, amount: toUiAmount(h.base, h.decimals), decimals: h.decimals, program: h.program })),
    tokenAccounts,
    errors,
    fetchedAt: new Date(now()).toISOString(),
  };
}
