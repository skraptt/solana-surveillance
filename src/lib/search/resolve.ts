// Decides where a global search query goes: token scan, wallet holdings or a transaction.
// Pure: the caller fetches the account with getAccountInfo (jsonParsed) and passes it in.

import { isSolanaAddress } from "@/lib/solana/address";

export const SYSTEM_PROGRAM = "11111111111111111111111111111111";
export const TOKEN_PROGRAM_IDS = ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PE6aGs3Ffgyjwxq"];

/** A transaction signature is 64 bytes: 86–88 base58 characters. */
const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{86,88}$/;

/** The parts of a jsonParsed getAccountInfo value this needs. */
export interface AccountInfo {
  owner: string;
  executable: boolean;
  data: unknown;
}

export type SearchTarget =
  | { kind: "token"; href: string; note?: string }
  | { kind: "wallet"; href: string }
  | { kind: "transaction"; href: string }
  | { kind: "unresolved"; message: string; options: { label: string; href: string }[] };

export function looksLikeSignature(q: string): boolean {
  return SIGNATURE.test(q);
}

function parsed(data: unknown): { type?: string; info?: { mint?: string } } | null {
  if (!data || typeof data !== "object" || !("parsed" in data)) return null;
  const p = (data as { parsed: unknown }).parsed;
  return p && typeof p === "object" ? (p as { type?: string; info?: { mint?: string } }) : null;
}

/**
 * @param account the account as the RPC returned it; `null` when the account does not exist.
 * Only call this for strings that pass `isSolanaAddress`.
 */
export function resolveAddress(address: string, account: AccountInfo | null): SearchTarget {
  const both = [
    { label: "Scan as a token or pool", href: `/token/${address}` },
    { label: "List tokens held by this wallet", href: `/wallet/${address}` },
  ];
  if (!account) {
    // An address with no SOL and no data has no account. It can still be a wallet that held tokens once.
    return { kind: "unresolved", message: "No account exists at this address on Solana mainnet.", options: both };
  }
  if (account.executable) {
    return { kind: "unresolved", message: "This address is a program, not a token, pool or wallet.", options: [] };
  }
  if (account.owner === SYSTEM_PROGRAM) return { kind: "wallet", href: `/wallet/${address}` };
  if (TOKEN_PROGRAM_IDS.includes(account.owner)) {
    const p = parsed(account.data);
    if (p?.type === "mint") return { kind: "token", href: `/token/${address}` };
    if (p?.type === "account" && p.info?.mint && isSolanaAddress(p.info.mint)) {
      return { kind: "token", href: `/token/${p.info.mint}`, note: "That address is a token account; showing its mint." };
    }
  }
  // Accounts owned by other programs are usually AMM pools. The scan accepts pool addresses.
  return { kind: "token", href: `/token/${address}` };
}

export function resolveQuery(q: string, account?: AccountInfo | null): SearchTarget {
  if (looksLikeSignature(q)) return { kind: "transaction", href: `https://solscan.io/tx/${q}` };
  if (!isSolanaAddress(q)) {
    return { kind: "unresolved", message: "Enter a Solana address (32–44 base58 characters) or a transaction signature.", options: [] };
  }
  return resolveAddress(q, account ?? null);
}
