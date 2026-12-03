// Pure extraction of wallet links from parsed Solana transactions.

import type { ParsedInstruction, ParsedTransaction } from "./rpc";

export const LAMPORTS_PER_SOL = 1_000_000_000;

export interface SolTransfer {
  from: string;
  to: string;
  lamports: number;
  type: string; // transfer | createAccount | createAccountWithSeed | transferWithSeed
}

function allInstructions(tx: ParsedTransaction): ParsedInstruction[] {
  return [...tx.transaction.message.instructions, ...(tx.meta?.innerInstructions ?? []).flatMap((i) => i.instructions)];
}

/** Every account that signed the transaction. Signing needs that account's private key. */
export function signers(tx: ParsedTransaction): string[] {
  return tx.transaction.message.accountKeys.filter((k) => k.signer).map((k) => k.pubkey);
}

/** System-program SOL movements in the transaction (outer and inner instructions). */
export function solTransfers(tx: ParsedTransaction): SolTransfer[] {
  const out: SolTransfer[] = [];
  for (const ix of allInstructions(tx)) {
    if (ix.program !== "system" || typeof ix.parsed !== "object" || !ix.parsed?.info) continue;
    const info = ix.parsed.info;
    const type = ix.parsed.type ?? "";
    const from = info.source as string | undefined;
    const to = (info.destination ?? info.newAccount) as string | undefined;
    const lamports = Number(info.lamports ?? 0);
    if (from && to && lamports > 0) out.push({ from, to, lamports, type });
  }
  return out;
}

/** The SOL transfer that funded `wallet` in this transaction, if any (largest wins). */
export function fundingTransfer(tx: ParsedTransaction, wallet: string): SolTransfer | null {
  const incoming = solTransfers(tx).filter((t) => t.to === wallet && t.from !== wallet);
  if (incoming.length === 0) return null;
  return incoming.reduce((a, b) => (b.lamports > a.lamports ? b : a));
}
