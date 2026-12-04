import { describe, expect, it } from "vitest";

import { closeCase, openCase } from "@/lib/alerts/cases";
import { EMPTY_STATE, ingestScan } from "@/lib/alerts/model";
import { buildStorDraft } from "@/lib/report/stor";
import { buildTradeSignals } from "@/lib/scan/signals";
import type { AvailableSignal } from "@/lib/signals/types";

import { scanData } from "../signals/load";

// A case built from QTC's recorded scan: every value in the draft must trace back to it.
const signals = buildTradeSignals(scanData("suspicious-qtc"));
const token = { address: "BBKiikVgRGe4SMdekKUGQ3AKqwJ8xdM1nfD2gtHDANbr", symbol: "QTC", name: "Quantus" };
const T = "2026-12-04T10:00:00.000Z";
const s0 = ingestScan(EMPTY_STATE, token, signals, T);
const opened = openCase(s0, s0.alerts.map((a) => a.id), T);
const state = closeCase(opened.state, opened.caseId, "stor", "Co-signing wallets trade with each other.", T);
const c = state.cases[0];
const draft = buildStorDraft(c, state.alerts, T);
const raised = state.alerts.map((a) => a.signal) as AvailableSignal[];
const evidenceText = JSON.stringify(raised.map((s) => s.evidence));

describe("STOR draft from a case", () => {
  it("carries the case and the decision", () => {
    expect(draft.case).toMatchObject({ ref: "CASE-0001", status: "Closed", decision: "STOR to be submitted" });
    expect(draft.section3.analystReasoning).toBe("Co-signing wallets trade with each other.");
    expect(draft.section2.cryptoAssets).toEqual([{ name: "Quantus", symbol: "QTC", mintAddress: token.address }]);
  });

  it("lists only transactions and wallets that appear in the evidence", () => {
    expect(draft.section2.transactions.length).toBeGreaterThan(0);
    for (const t of draft.section2.transactions) expect(evidenceText).toContain(t.hash);
    expect(draft.section4.walletAddresses.length).toBeGreaterThan(0);
    for (const w of draft.section4.walletAddresses) expect(evidenceText).toContain(w.address);
  });

  it("does not invent a time or amount for sampled transactions", () => {
    const sampled = new Set(raised.filter((s) => s.id === "self-trading" || s.id === "uniform-sizes").flatMap((s) => s.evidence.flatMap((r) => (Array.isArray(r.sampleTxs) ? r.sampleTxs : []))));
    const pumpTxs = new Set(raised.filter((s) => s.id === "pump").flatMap((s) => s.evidence.map((r) => r.tx)));
    for (const t of draft.section2.transactions) {
      if (sampled.has(t.hash) && !pumpTxs.has(t.hash)) expect([t.time, t.usd]).toEqual([null, null]);
    }
  });

  it("leaves top holders out of the suspected wallets", () => {
    const holders = raised.find((s) => s.id === "holders");
    const flagged = new Set(raised.filter((s) => s.id !== "holders").flatMap((s) => s.evidence.flatMap((r) => Object.values(r))));
    for (const r of holders?.evidence ?? []) {
      if (!flagged.has(r.address)) expect(draft.section4.walletAddresses.map((w) => w.address)).not.toContain(r.address);
    }
  });

  it("names what only the reporting entity can supply", () => {
    expect(draft.section1.toComplete.length).toBeGreaterThan(0);
    expect(draft.section2.toComplete.join(" ")).toContain("DTI");
    expect(draft.section4.toComplete.join(" ")).toContain("client records");
  });
});
