// Gathers the on-chain data the wallet-link signal needs, within a fixed RPC budget.
// Framework-free so the fixture recorder can reuse it.

import { fundingTransfer } from "./links";
import { RpcError, type ParsedTransaction, type Rpc, type SignatureInfo } from "./rpc";

export const TRACE = {
  maxWallets: 10,
  /** Per-RPC budget. The public endpoint rate-limits hard, so it gets a smaller one. */
  budget: {
    /** Transactions sampled per wallet (taken from the trade evidence). */
    custom: { maxTxPerWallet: 3, maxHistoryPages: 3 },
    /** History pages (1,000 signatures each) read per wallet to find its first funding. */
    public: { maxTxPerWallet: 2, maxHistoryPages: 1 },
  },
} as const;

export interface TraceCandidate {
  wallet: string;
  /** Trade transactions of this wallet, from the trade signals' evidence. */
  sampleTxs: string[];
}

export type FundingResult =
  | { status: "found"; funder: string; lamports: number; signature: string; blockTime: number | null }
  | { status: "no_transfer"; signature: string } // first transaction holds no incoming SOL transfer
  | { status: "history_too_long"; scanned: number }
  | { status: "error"; message: string };

export interface TraceData {
  rpc: "public" | "custom";
  fetchedAt: string;
  candidates: TraceCandidate[];
  /** signature -> parsed transaction (null if the RPC no longer has it) */
  txs: Record<string, ParsedTransaction | null>;
  fundings: Record<string, FundingResult>;
  errors: string[];
}

const getTx = (rpc: Rpc, sig: string) =>
  rpc.call<ParsedTransaction | null>("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]);

async function firstFunding(rpc: Rpc, wallet: string, maxPages: number): Promise<FundingResult> {
  try {
    let before: string | undefined;
    let scanned = 0;
    let oldestOk: SignatureInfo | null = null;
    for (let page = 0; page < maxPages; page++) {
      const sigs = await rpc.call<SignatureInfo[]>("getSignaturesForAddress", [wallet, before ? { limit: 1000, before } : { limit: 1000 }]);
      scanned += sigs.length;
      for (const s of sigs) if (s.err === null) oldestOk = s; // list is newest first
      if (sigs.length < 1000) {
        if (!oldestOk) return { status: "error", message: "no successful transactions" };
        const tx = await getTx(rpc, oldestOk.signature);
        if (!tx) return { status: "error", message: "first transaction not available from the RPC" };
        const t = fundingTransfer(tx, wallet);
        return t
          ? { status: "found", funder: t.from, lamports: t.lamports, signature: oldestOk.signature, blockTime: tx.blockTime }
          : { status: "no_transfer", signature: oldestOk.signature };
      }
      before = sigs[sigs.length - 1].signature;
    }
    return { status: "history_too_long", scanned };
  } catch (err) {
    return { status: "error", message: err instanceof RpcError ? err.message : "RPC request failed" };
  }
}

export async function traceWallets(rpc: Rpc, candidates: TraceCandidate[], now: () => number = Date.now): Promise<TraceData> {
  const budget = TRACE.budget[rpc.label];
  const picked = candidates.slice(0, TRACE.maxWallets).map((c) => ({ ...c, sampleTxs: c.sampleTxs.slice(0, budget.maxTxPerWallet) }));
  const errors: string[] = [];
  const txs: Record<string, ParsedTransaction | null> = {};
  const sigs = [...new Set(picked.flatMap((c) => c.sampleTxs))];

  // Sequential phases: the public RPC rate-limits bursts, and the sampled transactions matter most.
  const txResults = await Promise.all(
    sigs.map(async (s) => {
      try {
        return [s, await getTx(rpc, s)] as const;
      } catch (err) {
        errors.push(err instanceof RpcError ? err.message : "getTransaction failed");
        return [s, null] as const;
      }
    }),
  );
  const fundResults = await Promise.all(picked.map(async (c) => [c.wallet, await firstFunding(rpc, c.wallet, budget.maxHistoryPages)] as const));
  for (const [s, tx] of txResults) txs[s] = tx;

  return {
    rpc: rpc.label,
    fetchedAt: new Date(now()).toISOString(),
    candidates: picked,
    txs,
    fundings: Object.fromEntries(fundResults),
    errors,
  };
}
