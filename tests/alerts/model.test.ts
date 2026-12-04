import { describe, expect, it } from "vitest";

import { counts, EMPTY_STATE, ingestScan, parseState, severity, sortQueue, transition, TransitionError } from "@/lib/alerts/model";
import { buildTradeSignals } from "@/lib/scan/signals";
import type { AvailableSignal, Signal } from "@/lib/signals/types";

import { scanData } from "../signals/load";

// QTC's recorded trades raise the wash-trading signals: real signals as alert input.
const signals = buildTradeSignals(scanData("suspicious-qtc"));
const raised = signals.filter((s): s is AvailableSignal => s.status === "ok" && s.triggered);
const token = { address: "QTC", symbol: "QTC", name: "QTC" };
const T1 = "2026-12-04T10:00:00.000Z";
const T2 = "2026-12-04T11:00:00.000Z";

describe("alert queue", () => {
  it("opens one new alert per raised signal with evidence, and none for the rest", () => {
    expect(raised.length).toBeGreaterThan(0);
    const s = ingestScan(EMPTY_STATE, token, signals, T1);
    expect(s.alerts.map((a) => a.signalId).sort()).toEqual(raised.filter((r) => r.evidence.length > 0).map((r) => r.id).sort());
    expect(s.alerts.every((a) => a.status === "new" && a.scans === 1)).toBe(true);
  });

  it("does not count the same scan twice", () => {
    const s = ingestScan(EMPTY_STATE, token, signals, T1);
    expect(ingestScan(s, token, signals, T2)).toBe(s);
  });

  it("updates an open alert when newer data raises it again", () => {
    const s = ingestScan(EMPTY_STATE, token, signals, T1);
    const newer: Signal[] = raised.map((r) => ({ ...r, sources: r.sources.map((x) => ({ ...x, fetchedAt: T2 })) }));
    const s2 = ingestScan(s, token, newer, T2);
    expect(s2.alerts).toHaveLength(s.alerts.length);
    expect(s2.alerts.every((a) => a.scans === 2 && a.lastSeenAt === T2)).toBe(true);
  });

  it("opens a new alert after the old one was closed", () => {
    const s = ingestScan(EMPTY_STATE, token, signals, T1);
    const closed = transition(s, [s.alerts[0].id], "closed", T1, "Market maker, flat inventory by design");
    const newer: Signal[] = raised.map((r) => ({ ...r, sources: r.sources.map((x) => ({ ...x, fetchedAt: T2 })) }));
    const s2 = ingestScan(closed, token, newer, T2);
    expect(s2.alerts.filter((a) => a.signalId === s.alerts[0].signalId)).toHaveLength(2);
  });

  it("requires a reason to close and records every status change", () => {
    const s = ingestScan(EMPTY_STATE, token, signals, T1);
    const ids = s.alerts.map((a) => a.id);
    expect(() => transition(s, ids, "closed", T2, "  ")).toThrow(TransitionError);
    const r = transition(transition(s, ids, "in_review", T2), ids, "closed", T2, "No STOR: arbitrage bot");
    expect(counts(r.alerts).closed).toBe(ids.length);
    expect(r.alerts[0].history.map((h) => h.to ?? h.kind)).toEqual(["raised", "in_review", "closed"]);
    expect(r.alerts[0].history.at(-1)?.note).toBe("No STOR: arbitrage bot");
  });

  it("sorts by severity and maps scores to the overall bands", () => {
    expect([severity(0.9), severity(0.3), severity(0.1)]).toEqual(["high", "elevated", "low"]);
    const s = ingestScan(EMPTY_STATE, token, signals, T1);
    const q = sortQueue(s.alerts);
    for (let i = 1; i < q.length; i++) expect(q[i - 1].signal.score >= 0.5 || q[i].signal.score < 0.5).toBe(true);
  });

  it("reads broken storage as an empty queue", () => {
    expect(parseState("{not json")).toEqual(EMPTY_STATE);
    expect(parseState(JSON.stringify({ version: 9, alerts: [] }))).toEqual(EMPTY_STATE);
  });
});
