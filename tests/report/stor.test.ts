import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";

import { closeCase, openCase } from "@/lib/alerts/cases";
import { EMPTY_STATE, ingestScan } from "@/lib/alerts/model";
import { buildStorDraft } from "@/lib/report/stor";
import { buildTradeSignals } from "@/lib/scan/signals";
import type { AvailableSignal } from "@/lib/signals/types";

import { scanData, tradesInput } from "../signals/load";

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

  it("fills time, amount and legs from the recorded trades, and nothing else", () => {
    const raw = tradesInput("suspicious-qtc").trades;
    const withLegs = draft.section2.transactions.filter((t) => t.legs.length > 0);
    expect(withLegs.length).toBeGreaterThan(draft.section2.transactions.length / 2);
    for (const t of withLegs) {
      const rawLegs = raw.filter((r) => r.attributes.tx_hash === t.hash);
      expect(rawLegs).toHaveLength(t.legs.length);
      const earliest = Math.min(...rawLegs.map((r) => Date.parse(r.attributes.block_timestamp)));
      expect(Date.parse(t.time!)).toBe(earliest);
      const sum = t.legs.reduce((a, l) => a.plus(l.usd), new Decimal(0));
      expect(t.usd).toBe(sum.toFixed(2));
      for (const l of t.legs) expect(rawLegs.some((r) => new Decimal(r.attributes.volume_in_usd).toFixed(2) === l.usd)).toBe(true);
    }
    // Transactions without trade data (e.g. only from the wallet trace) stay without a time or amount.
    for (const t of draft.section2.transactions.filter((x) => x.legs.length === 0)) {
      const fromRow = raised.some((s) => s.evidence.some((r) => r.tx === t.hash && (r.time || r.usd)));
      if (!fromRow) expect([t.time, t.usd]).toEqual([null, null]);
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
