import { describe, expect, it } from "vitest";

import { walletClusterSignal } from "@/lib/signals/walletCluster";
import type { ParsedTransaction } from "@/lib/solana/rpc";
import type { TraceData } from "@/lib/solana/trace";

import { fixture, type FixtureName } from "./load";

const realTrace = (name: FixtureName) => fixture<TraceData>(name, "wallet-trace").response;

// Hand-built parsed transaction for logic edge cases.
const tx = (sig: string, signerKeys: string[], transfers: [string, string, number][] = []): ParsedTransaction => ({
  slot: 1,
  blockTime: 1_800_000_000,
  transaction: {
    signatures: [sig],
    message: {
      accountKeys: signerKeys.map((pubkey) => ({ pubkey, signer: true, writable: true })),
      instructions: transfers.map(([source, destination, lamports]) => ({
        program: "system",
        parsed: { type: "transfer", info: { source, destination, lamports } },
      })),
    },
  },
  meta: { err: null, innerInstructions: [] },
});

const trace = (wallets: string[], txs: ParsedTransaction[], fundings: TraceData["fundings"] = {}): TraceData => ({
  rpc: "public",
  fetchedAt: "2026-12-03T00:00:00.000Z",
  candidates: wallets.map((wallet) => ({ wallet, sampleTxs: [] })),
  txs: Object.fromEntries(txs.map((t) => [t.transaction.signatures[0], t])),
  fundings,
  errors: [],
});

describe("wallet links logic", () => {
  it("links wallets that co-signed one transaction", () => {
    const s = walletClusterSignal({ trace: trace(["A", "B", "C"], [tx("t1", ["A", "B"])]), sources: [] });
    if (s.status !== "ok") throw new Error(s.reason);
    expect(s.metrics.find((m) => m.label === "Largest linked group")?.value).toBe(2);
    expect(s.score).toBeCloseTo(2 / 3, 12);
    expect(s.evidence[0]).toMatchObject({ type: "co-signed", tx: "t1", toKind: "flagged wallet" });
  });
  it("links wallets through a direct SOL transfer and a shared first funder", () => {
    const s = walletClusterSignal({
      trace: trace(["A", "B", "C", "D"], [tx("t1", ["A"], [["A", "B", 5e9]])], {
        C: { status: "found", funder: "F", lamports: 1e9, signature: "f1", blockTime: null },
        D: { status: "found", funder: "F", lamports: 2e9, signature: "f2", blockTime: null },
      }),
      sources: [],
    });
    if (s.status !== "ok") throw new Error(s.reason);
    expect(s.metrics.find((m) => m.label === "Wallets in any linked group")?.value).toBe(4);
    expect(s.evidence.find((e) => e.type === "transfer")).toMatchObject({ from: "A", to: "B", sol: "5" });
    expect(s.evidence.find((e) => e.type === "funded")).toMatchObject({ from: "C", to: "F", toKind: "first funder" });
  });
  it("reports no link when wallets never meet", () => {
    const s = walletClusterSignal({ trace: trace(["A", "B"], [tx("t1", ["A"]), tx("t2", ["B"])]), sources: [] });
    expect(s.status === "ok" && s.triggered).toBe(false);
    expect(s.status === "ok" && s.score).toBe(0);
  });
  it("is unavailable with fewer than two flagged wallets", () => {
    expect(walletClusterSignal({ trace: trace(["A"], []), sources: [] }).status).toBe("unavailable");
  });
});

describe("wallet links on real data", () => {
  it("QTC: all 8 flagged wallets are linked by co-signed transactions", () => {
    const s = walletClusterSignal({ trace: realTrace("suspicious-qtc"), sources: [] });
    if (s.status !== "ok") throw new Error(s.reason);
    expect(s.metrics.find((m) => m.label === "Largest linked group")?.value).toBe(8);
    expect(s.triggered).toBe(true);
    expect(s.evidence.every((e) => typeof e.tx === "string" && (e.tx as string).length > 40)).toBe(true);
  });
  it("JUP: the flagged market-making wallets are not linked", () => {
    const s = walletClusterSignal({ trace: realTrace("jup"), sources: [] });
    expect(s.status === "ok" && s.triggered).toBe(false);
  });
});
