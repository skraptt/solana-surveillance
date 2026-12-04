import { describe, expect, it } from "vitest";

import { buildReport } from "@/lib/scan/report";
import type { TxRecord } from "@/lib/signals/types";
import { chainSummary, checkRecord, type TxWithBalances } from "@/lib/verify/onchain";

import { fixture, scanData } from "../signals/load";

// Recorded getTransaction results (wallet-trace.json) checked against the scan's own trade records.
function cases(label: "suspicious-qtc" | "jup") {
  const rep = buildReport(scanData(label));
  const trace = fixture<{ txs: Record<string, TxWithBalances | null> }>(label, "wallet-trace").response;
  const seen = new Map<string, { r: TxRecord; tx: TxWithBalances }>();
  for (const s of rep.signals) if (s.status === "ok") for (const r of s.transactions ?? []) if (trace.txs[r.hash]) seen.set(r.hash, { r, tx: trace.txs[r.hash]! });
  return { mint: rep.token.address, list: [...seen.values()] };
}

describe("checkRecord on recorded QTC transactions", () => {
  const { mint, list } = cases("suspicious-qtc");

  it("has recorded transactions to check", () => {
    expect(list.length).toBeGreaterThan(5);
  });

  it("finds every leg on-chain, the sell leg in a co-signer's account, at the reported time", () => {
    for (const { r, tx } of list) {
      const c = checkRecord(r.legs, r.time, chainSummary(r.hash, tx, mint));
      expect(c.status).toBe("cosigner");
      expect(c.timeMatches).toBe(true);
      expect(c.legs.every((l) => l.via !== "not found")).toBe(true);
      const sell = c.legs.find((l) => l.side === "sell")!;
      expect(tx.transaction.message.accountKeys.find((k) => k.pubkey === sell.account)?.signer).toBe(true);
    }
  });

  it("summarises a transaction without the full payload", () => {
    const { r, tx } = list[0];
    const s = chainSummary(r.hash, tx, mint);
    expect(s.failed).toBe(false);
    expect(s.deltas.every((d) => d.delta !== "0")).toBe(true);
    expect(Object.keys(s).sort()).toEqual(["blockTime", "deltas", "failed", "signature", "signers"]);
  });

  it("reports a mismatch when the amounts do not appear on-chain", () => {
    const { r, tx } = list[0];
    const doubled = r.legs.map((l) => ({ ...l, tokenAmount: String(Number(l.tokenAmount) * 2) }));
    expect(checkRecord(doubled, r.time, chainSummary(r.hash, tx, mint)).status).toBe("mismatch");
  });
});
