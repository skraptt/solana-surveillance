import { describe, expect, it } from "vitest";

import { buildFollowUp, liveAtScan, outcomeGroups, outcomeText, pctChange, splitBySignal, type FollowUpRun, type FollowUpToken } from "@/lib/calibration/followup";
import type { CalRun } from "@/lib/calibration/summary";
import { WSOL } from "@/lib/solana/poolVaults";

import followUpRun from "../../docs/calibration/followup.json";
import run from "../../docs/calibration/results.json";

const cal = run as unknown as CalRun;
const recorded = followUpRun as FollowUpRun;
const f = buildFollowUp(cal, recorded);
const longTail = f.rows.filter((r) => r.cohort === "long-tail");
const row = (symbol: string) => f.rows.find((r) => r.symbol === symbol)!;

/** The recorded follow-up with one token's fields changed, for the edge cases. */
const withToken = (symbol: string, patch: Partial<FollowUpToken>) => {
  const address = row(symbol).address;
  const tokens = recorded.tokens.map((t) => (t.address === address ? { ...t, ...patch } : t));
  return buildFollowUp(cal, { ...recorded, tokens }).rows.find((r) => r.address === address)!;
};

describe("follow-up of the recorded calibration run", () => {
  it("counts outcomes per group and covers every token", () => {
    const [flagged, low, established] = outcomeGroups(f).map((g) => g.counts);
    expect(flagged).toMatchObject({ total: 14, emptied: 10, emptiedBefore: 6, emptiedAfter: 4, collapsed: 4, trading: 0, unknown: 0 });
    expect(low).toMatchObject({ total: 4, emptied: 0, collapsed: 1, trading: 3, unknown: 0 });
    expect(established).toMatchObject({ total: 12, emptied: 0, collapsed: 0, trading: 12, unknown: 0 });
  });

  it("splits emptied pools by the self-trading signal, with and without pools already empty at the scan", () => {
    expect(splitBySignal(longTail, "self-trading")).toEqual({ raised: { total: 10, emptied: 10 }, notRaised: { total: 8, emptied: 0 } });
    expect(splitBySignal(liveAtScan(longTail), "self-trading")).toEqual({ raised: { total: 4, emptied: 4 }, notRaised: { total: 8, emptied: 0 } });
  });

  it("agrees with the removal time where a removal is on record", () => {
    for (const r of longTail.filter((x) => x.outcome === "emptied" && x.removal)) {
      const scan = cal.tokens.find((t) => t.address === r.address)!.scannedAt;
      expect(Date.parse(r.removal!.at) < Date.parse(scan)).toBe(r.endedBeforeScan);
    }
  });

  it("gives no price change for an emptied pool: cooked's last price never moved, but nothing is left to sell into", () => {
    expect(row("cooked")).toMatchObject({ outcome: "emptied", change: null, endedBeforeScan: true });
  });

  it("does not list dust removals", () => {
    expect(row("机遇").removal).toBeNull();
    expect(row("MRV").removal).not.toBeNull();
  });

  it("says unknown, never zero, when data is missing", () => {
    const r = withToken("QEPE", { priceNow: null, vaults: null });
    expect(r).toMatchObject({ outcome: "unknown", change: null, solInPool: null });
    expect(outcomeText(r)).toBe("Not available");
  });

  it("applies the empty-pool limit to the SOL vault only", () => {
    expect(withToken("QEPE", { vaults: [{ mint: WSOL, amount: "0.0099" }] }).outcome).toBe("emptied");
    expect(withToken("QEPE", { vaults: [{ mint: WSOL, amount: "0.01" }] }).outcome).toBe("collapsed");
    expect(withToken("QEPE", { vaults: [{ mint: row("QEPE").address, amount: "0" }] }).outcome).toBe("collapsed");
  });

  it("never rounds a surviving price to −100%", () => {
    expect(pctChange(-0.99999)).toBe("−99.99%");
    expect(pctChange(-0.25)).toBe("−25%");
    expect(pctChange(0.114)).toBe("+11%");
  });
});
