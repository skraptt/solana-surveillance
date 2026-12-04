import { describe, expect, it } from "vitest";

import { addNote, addToCase, closeCase, escalateCase, openCase, reopenCase, setAssignee } from "@/lib/alerts/cases";
import { EMPTY_STATE, ingestScan, parseState, transition, TransitionError } from "@/lib/alerts/model";
import { buildTradeSignals } from "@/lib/scan/signals";
import type { AvailableSignal, Signal } from "@/lib/signals/types";

import { scanData } from "../signals/load";

const signals = buildTradeSignals(scanData("suspicious-qtc"));
const token = { address: "QTC", symbol: "QTC", name: "QTC" };
const T1 = "2026-12-04T10:00:00.000Z";
const T2 = "2026-12-04T11:00:00.000Z";
const T3 = "2026-12-04T12:00:00.000Z";
const base = ingestScan(EMPTY_STATE, token, signals, T1);
const [a1, a2, ...rest] = base.alerts.map((a) => a.id);

describe("cases", () => {
  it("opens a case from alerts and escalates them", () => {
    const { state, caseId } = openCase(base, [a1], T2);
    const c = state.cases[0];
    expect(c.id).toBe(caseId);
    expect(c.ref).toBe("CASE-0001");
    expect(c.status).toBe("investigating");
    const a = state.alerts.find((x) => x.id === a1)!;
    expect(a.status).toBe("escalated");
    expect(a.caseId).toBe(caseId);
    expect(openCase(state, [a2], T2).state.cases[0].ref).toBe("CASE-0002");
  });

  it("refuses an empty case and alerts already in a case", () => {
    expect(() => openCase(base, [], T2)).toThrow(TransitionError);
    const { state } = openCase(base, [a1], T2);
    expect(() => openCase(state, [a1], T2)).toThrow(TransitionError);
  });

  it("keeps alerts in a case out of queue status changes", () => {
    const { state } = openCase(base, [a1], T2);
    const after = transition(state, [a1, a2], "in_review", T2);
    expect(after.alerts.find((x) => x.id === a1)!.status).toBe("escalated");
    expect(after.alerts.find((x) => x.id === a2)!.status).toBe("in_review");
    expect(() => transition(state, [a2], "escalated", T2)).toThrow(TransitionError);
  });

  it("records notes, assignee, escalation and a reasoned decision that closes every alert", () => {
    const opened = openCase(base, [a1], T2);
    const caseId = opened.caseId;
    let state = opened.state;
    state = addToCase(state, caseId, [a2, ...rest], T2);
    state = setAssignee(state, caseId, "Analyst 1", T2);
    state = addNote(state, caseId, "8 wallets co-sign each other's trades.", T2);
    expect(() => escalateCase(state, caseId, "", T2)).toThrow(TransitionError);
    state = escalateCase(state, caseId, "Common control likely; needs STOR decision.", T2);
    expect(() => closeCase(state, caseId, "stor", " ", T3)).toThrow(TransitionError);
    state = closeCase(state, caseId, "stor", "Wash trades between co-signing wallets, 100% of volume.", T3);
    const c = state.cases[0];
    expect([c.status, c.decision, c.assignee]).toEqual(["closed", "stor", "Analyst 1"]);
    expect(c.history.map((h) => h.kind)).toEqual(["opened", "alerts_added", "assignee", "note", "status", "status"]);
    expect(state.alerts.every((a) => a.status === "closed" && a.history.at(-1)?.note?.startsWith("Closed with CASE-0001: STOR to be submitted."))).toBe(true);
  });

  it("reopens a case and its alerts, keeping the earlier decision in the history", () => {
    const opened = openCase(base, [a1], T2);
    const caseId = opened.caseId;
    let state = opened.state;
    state = closeCase(state, caseId, "no_stor", "Known market maker.", T2);
    state = reopenCase(state, caseId, "New co-signing evidence.", T3);
    expect(state.cases[0].status).toBe("investigating");
    expect(state.cases[0].decision).toBeUndefined();
    expect(state.cases[0].history.some((h) => h.decision === "no_stor")).toBe(true);
    expect(state.alerts.find((a) => a.id === a1)!.status).toBe("escalated");
  });

  it("keeps updating an escalated alert from newer scans", () => {
    const { state } = openCase(base, [a1], T2);
    const newer: Signal[] = signals.map((s) => (s.status === "ok" ? ({ ...s, sources: s.sources.map((x) => ({ ...x, fetchedAt: T3 })) } as AvailableSignal) : s));
    const after = ingestScan(state, token, newer, T3);
    const a = after.alerts.find((x) => x.id === a1)!;
    expect([a.status, a.scans]).toEqual(["escalated", 2]);
  });

  it("reads stored state from before cases existed", () => {
    expect(parseState(JSON.stringify({ version: 1, alerts: [] })).cases).toEqual([]);
  });
});
