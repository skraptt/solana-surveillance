// Signal 4: flagged wallets that are linked on-chain.
// MAR Annex I A(c): transactions with no change in beneficial ownership; linked persons.
//
// Link types, strongest first:
//  - co-signed: two wallets signed the same transaction, which needs both private keys;
//  - transfer: SOL sent directly between two flagged wallets;
//  - funded: the first incoming SOL transfer of each wallet came from the same address.

import Decimal from "decimal.js";

import { LAMPORTS_PER_SOL, signers, solTransfers } from "@/lib/solana/links";
import type { TraceData } from "@/lib/solana/trace";
import type { AvailableSignal, GraphEdge, GraphNode, Source, UnavailableSignal } from "./types";

export const WALLET_CLUSTER = {
  /** Raised when at least this share of traced wallets falls in one linked group. */
  threshold: 0.5,
  maxEvidenceRows: 40,
} as const;

export interface WalletClusterInput {
  trace: TraceData;
  sources: Source[];
}

class UnionFind {
  private parent = new Map<string, string>();
  find(x: string): string {
    if (!this.parent.has(x)) this.parent.set(x, x);
    const p = this.parent.get(x)!;
    if (p === x) return x;
    const r = this.find(p);
    this.parent.set(x, r);
    return r;
  }
  union(a: string, b: string) {
    this.parent.set(this.find(a), this.find(b));
  }
}

const sol = (lamports: number) => new Decimal(lamports).div(LAMPORTS_PER_SOL).toSignificantDigits(6).toString();

export function walletClusterSignal(input: WalletClusterInput): AvailableSignal | UnavailableSignal {
  const { trace } = input;
  const base = {
    id: "wallet-cluster" as const,
    title: "Linked wallets",
    annex: ["A(c)"],
    sources: input.sources,
    limitations: [
      "Co-signing shows that the keys of both wallets were used together; it cannot show who holds them.",
      "Some apps and relayers co-sign or pay fees for many unrelated users; check co-signers outside the flagged set on Solscan.",
      "A common funder can be an exchange or a service that funds many unrelated wallets.",
      "Only a few transactions per wallet are inspected, so links may be missed; a missing link is not evidence of independence.",
    ],
  };

  const wallets = trace.candidates.map((c) => c.wallet);
  if (wallets.length < 2) {
    return {
      ...base,
      status: "unavailable",
      reason:
        wallets.length === 0
          ? "No wallets were flagged by the trading signals, so there is nothing to trace."
          : "Only one wallet was flagged by the trading signals; links need at least two.",
    };
  }

  const flagged = new Set(wallets);
  const uf = new UnionFind();
  wallets.forEach((w) => uf.find(w));
  const nodes = new Map<string, GraphNode>(wallets.map((w) => [w, { id: w, kind: "flagged" }]));
  const edges = new Map<string, GraphEdge>();
  const addEdge = (e: GraphEdge) => {
    const key = `${e.type}|${[e.from, e.to].sort().join("|")}`;
    if (!edges.has(key)) edges.set(key, e);
  };

  // Co-signed transactions and direct transfers, from the sampled trade transactions.
  for (const [sig, tx] of Object.entries(trace.txs)) {
    if (!tx) continue;
    const s = signers(tx);
    const flaggedSigners = s.filter((x) => flagged.has(x));
    if (flaggedSigners.length > 0 && s.length > 1) {
      for (const other of s) {
        if (other === flaggedSigners[0]) continue;
        if (!nodes.has(other)) nodes.set(other, { id: other, kind: "cosigner" });
        addEdge({ from: flaggedSigners[0], to: other, type: "co-signed", tx: sig, sol: null });
        uf.union(flaggedSigners[0], other);
      }
    }
    for (const t of solTransfers(tx)) {
      if (flagged.has(t.from) && flagged.has(t.to) && t.from !== t.to) {
        addEdge({ from: t.from, to: t.to, type: "transfer", tx: sig, sol: sol(t.lamports) });
        uf.union(t.from, t.to);
      }
    }
  }

  // Common first funder.
  const fundingStatus = { found: 0, no_transfer: 0, history_too_long: 0, error: 0 };
  for (const w of wallets) {
    const f = trace.fundings[w];
    if (!f) continue;
    fundingStatus[f.status]++;
    if (f.status !== "found") continue;
    if (!nodes.has(f.funder)) nodes.set(f.funder, { id: f.funder, kind: flagged.has(f.funder) ? "flagged" : "funder" });
    addEdge({ from: f.funder, to: w, type: "funded", tx: f.signature, sol: sol(f.lamports) });
    uf.union(f.funder, w);
  }

  // Groups of flagged wallets.
  const groups = new Map<string, string[]>();
  for (const w of wallets) {
    const r = uf.find(w);
    groups.set(r, [...(groups.get(r) ?? []), w]);
  }
  const largest = [...groups.values()].reduce((a, b) => (b.length > a.length ? b : a), [] as string[]);
  const linkedWallets = [...groups.values()].filter((g) => g.length > 1).reduce((n, g) => n + g.length, 0);
  const score = largest.length > 1 ? largest.length / wallets.length : 0;
  const triggered = largest.length > 1 && score >= WALLET_CLUSTER.threshold;

  const edgeList = [...edges.values()];
  const count = (t: GraphEdge["type"]) => edgeList.filter((e) => e.type === t).length;
  const cosignedFlagged = edgeList.filter((e) => e.type === "co-signed" && flagged.has(e.from) && flagged.has(e.to)).length;
  const commonFunders = new Set(
    edgeList.filter((e) => e.type === "funded").map((e) => e.from).filter((f, i, all) => all.indexOf(f) !== i),
  ).size;

  const how: string[] = [];
  if (cosignedFlagged) how.push(`${cosignedFlagged} pair${cosignedFlagged > 1 ? "s" : ""} co-signed the same transactions`);
  if (count("transfer")) how.push(`${count("transfer")} direct SOL transfer${count("transfer") > 1 ? "s" : ""} between them`);
  if (commonFunders) how.push(`${commonFunders} shared first funder${commonFunders > 1 ? "s" : ""}`);
  const summary =
    largest.length > 1
      ? `${largest.length} of ${wallets.length} traced wallets are linked on-chain${how.length ? ` (${how.join("; ")})` : " through a shared co-signer"}. Wallets whose keys are used together are consistent with a single operator on both sides of the trades.`
      : `No on-chain link was found among the ${wallets.length} traced wallets in the transactions inspected.`;

  return {
    ...base,
    status: "ok",
    score,
    threshold: WALLET_CLUSTER.threshold,
    triggered,
    summary,
    metrics: [
      { label: "Wallets traced", value: wallets.length, unit: "count" },
      { label: "Sampled transactions inspected", value: Object.values(trace.txs).filter(Boolean).length, unit: "count" },
      { label: "Sampled transactions the RPC did not return", value: Object.values(trace.txs).filter((t) => !t).length, unit: "count" },
      { label: "Largest linked group", value: largest.length, unit: "count" },
      { label: "Wallets in any linked group", value: linkedWallets, unit: "count" },
      { label: "Co-signed links", value: count("co-signed"), unit: "count" },
      { label: "Direct transfers between flagged wallets", value: count("transfer"), unit: "count" },
      { label: "First funder found", value: fundingStatus.found, unit: "count" },
      { label: "History too long to trace the first funder", value: fundingStatus.history_too_long, unit: "count" },
      { label: "Solana RPC", value: trace.rpc === "public" ? "public endpoint" : "configured endpoint", unit: "text" },
    ],
    evidenceColumns: [
      { key: "type", label: "Link", unit: "text" },
      { key: "from", label: "Wallet", unit: "address" },
      { key: "to", label: "Linked to", unit: "address" },
      { key: "toKind", label: "Linked account", unit: "text" },
      { key: "sol", label: "SOL", unit: "token" },
      { key: "tx", label: "Transaction", unit: "tx" },
    ],
    evidence: edgeList.slice(0, WALLET_CLUSTER.maxEvidenceRows).map((e) => {
      // Funding edges point funder -> wallet; show them wallet-first like the others.
      const [a, b] = e.type === "funded" ? [e.to, e.from] : [e.from, e.to];
      return {
        type: e.type,
        from: a,
        to: b,
        toKind: e.type === "funded" ? "first funder" : flagged.has(b) ? "flagged wallet" : "co-signer outside the flagged set",
        sol: e.sol,
        tx: e.tx,
      };
    }),
    dataWindow: {
      description: `${Object.keys(trace.txs).length} sampled trade transactions and up to the first funding of ${wallets.length} wallets`,
      from: null,
      to: trace.fetchedAt,
      records: Object.keys(trace.txs).length,
      truncated: fundingStatus.history_too_long > 0,
    },
    graph: { nodes: [...nodes.values()], edges: edgeList },
  };
}
