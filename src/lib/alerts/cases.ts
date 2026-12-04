// Cases: one or more alerts under investigation, ending in a recorded decision on whether to
// submit a STOR (Delegated Regulation (EU) 2025/885 Art. 3(5), recital 15). Pure.

import { TransitionError, type Alert, type AlertEvent, type AlertState } from "./model";

/**
 * investigating → escalated (internal escalation, awaiting the STOR decision) → closed.
 * A closed case can be reopened.
 */
export type CaseStatus = "investigating" | "escalated" | "closed";

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  investigating: "Under investigation",
  escalated: "Escalated",
  closed: "Closed",
};

/** The firm decides; the app only records it. "stor" means the analyst concluded a STOR should be submitted. */
export type CaseDecision = "stor" | "no_stor";

export const DECISION_LABEL: Record<CaseDecision, string> = {
  stor: "STOR to be submitted",
  no_stor: "No STOR",
};

export interface CaseEvent {
  at: string;
  kind: "opened" | "alerts_added" | "note" | "status" | "assignee";
  from?: CaseStatus;
  to?: CaseStatus;
  decision?: CaseDecision;
  text?: string;
  alertIds?: string[];
}

export interface Case {
  id: string;
  /** Human reference, e.g. CASE-0003. */
  ref: string;
  title: string;
  status: CaseStatus;
  assignee: string;
  alertIds: string[];
  createdAt: string;
  updatedAt: string;
  decision?: CaseDecision;
  /** The reasoning recorded with the decision. */
  reason?: string;
  history: CaseEvent[];
}

const alertEvent = (a: Alert, at: string, to: Alert["status"], note: string): Alert => ({
  ...a,
  status: to,
  history: [...a.history, { at, kind: "status", from: a.status, to, note } satisfies AlertEvent],
});

function defaultTitle(tokens: string[], signals: string[]): string {
  return `${tokens.join(", ")}: ${signals.length <= 2 ? signals.join(", ") : `${signals.length} signals`}`;
}

function nextRef(cases: Case[]): string {
  const max = cases.reduce((m, c) => Math.max(m, Number(c.ref.replace(/\D/g, "")) || 0), 0);
  return `CASE-${String(max + 1).padStart(4, "0")}`;
}

function caseOf(state: AlertState, caseId: string): Case {
  const c = state.cases.find((x) => x.id === caseId);
  if (!c) throw new TransitionError(`Case ${caseId} not found.`);
  return c;
}

function replaceCase(state: AlertState, c: Case): AlertState {
  return { ...state, cases: state.cases.map((x) => (x.id === c.id ? c : x)) };
}

/** Alerts that can join a case: open and not already in one. */
export function eligibleAlerts(state: AlertState, ids: string[]): Alert[] {
  const set = new Set(ids);
  return state.alerts.filter((a) => set.has(a.id) && a.status !== "closed" && !a.caseId);
}

function attach(state: AlertState, c: Case, alerts: Alert[], now: string): AlertState {
  const ids = new Set(alerts.map((a) => a.id));
  return {
    ...state,
    alerts: state.alerts.map((a) => (ids.has(a.id) ? { ...alertEvent(a, now, "escalated", `Added to ${c.ref}`), caseId: c.id } : a)),
  };
}

export function openCase(state: AlertState, alertIds: string[], now: string, title?: string): { state: AlertState; caseId: string } {
  const alerts = eligibleAlerts(state, alertIds);
  if (alerts.length === 0) throw new TransitionError("Select at least one open alert that is not already in a case.");
  const ref = nextRef(state.cases);
  const tokens = [...new Set(alerts.map((a) => a.token.symbol ?? a.token.address.slice(0, 6)))];
  const c: Case = {
    id: `${ref}:${now}`,
    ref,
    title: title?.trim() || defaultTitle(tokens, [...new Set(alerts.map((a) => a.signal.title))]),
    status: "investigating",
    assignee: "",
    alertIds: alerts.map((a) => a.id),
    createdAt: now,
    updatedAt: now,
    history: [{ at: now, kind: "opened", alertIds: alerts.map((a) => a.id) }],
  };
  return { state: attach({ ...state, cases: [c, ...state.cases] }, c, alerts, now), caseId: c.id };
}

export function addToCase(state: AlertState, caseId: string, alertIds: string[], now: string): AlertState {
  const c = caseOf(state, caseId);
  if (c.status === "closed") throw new TransitionError("Reopen the case before adding alerts.");
  const alerts = eligibleAlerts(state, alertIds);
  if (alerts.length === 0) return state;
  const updated: Case = {
    ...c,
    alertIds: [...c.alertIds, ...alerts.map((a) => a.id)],
    updatedAt: now,
    history: [...c.history, { at: now, kind: "alerts_added", alertIds: alerts.map((a) => a.id) }],
  };
  return attach(replaceCase(state, updated), updated, alerts, now);
}

export function addNote(state: AlertState, caseId: string, text: string, now: string): AlertState {
  const t = text.trim();
  if (!t) return state;
  const c = caseOf(state, caseId);
  return replaceCase(state, { ...c, updatedAt: now, history: [...c.history, { at: now, kind: "note", text: t }] });
}

export function setAssignee(state: AlertState, caseId: string, assignee: string, now: string): AlertState {
  const c = caseOf(state, caseId);
  const a = assignee.trim();
  if (a === c.assignee) return state;
  return replaceCase(state, { ...c, assignee: a, updatedAt: now, history: [...c.history, { at: now, kind: "assignee", text: a || "(unassigned)" }] });
}

export function escalateCase(state: AlertState, caseId: string, note: string, now: string): AlertState {
  const c = caseOf(state, caseId);
  if (c.status !== "investigating") throw new TransitionError("Only a case under investigation can be escalated.");
  const t = note.trim();
  if (!t) throw new TransitionError("Say why the case is escalated.");
  return replaceCase(state, { ...c, status: "escalated", updatedAt: now, history: [...c.history, { at: now, kind: "status", from: c.status, to: "escalated", text: t }] });
}

/** Closes the case with a decision and its reasoning; every alert in it closes with the same record. */
export function closeCase(state: AlertState, caseId: string, decision: CaseDecision, reason: string, now: string): AlertState {
  const c = caseOf(state, caseId);
  if (c.status === "closed") throw new TransitionError("The case is already closed.");
  const r = reason.trim();
  if (!r) throw new TransitionError("A decision needs its reasoning (2025/885 Art. 3(5)).");
  const closed: Case = {
    ...c,
    status: "closed",
    decision,
    reason: r,
    updatedAt: now,
    history: [...c.history, { at: now, kind: "status", from: c.status, to: "closed", decision, text: r }],
  };
  const ids = new Set(c.alertIds);
  const note = `Closed with ${c.ref}: ${DECISION_LABEL[decision]}. ${r}`;
  return {
    ...replaceCase(state, closed),
    alerts: state.alerts.map((a) => (ids.has(a.id) && a.status !== "closed" ? alertEvent(a, now, "closed", note) : a)),
  };
}

/** Reopens a closed case and its alerts. The earlier decision stays in the history. */
export function reopenCase(state: AlertState, caseId: string, reason: string, now: string): AlertState {
  const c = caseOf(state, caseId);
  if (c.status !== "closed") throw new TransitionError("Only a closed case can be reopened.");
  const r = reason.trim();
  if (!r) throw new TransitionError("Say why the case is reopened.");
  const reopened: Case = {
    ...c,
    status: "investigating",
    decision: undefined,
    reason: undefined,
    updatedAt: now,
    history: [...c.history, { at: now, kind: "status", from: "closed", to: "investigating", text: r }],
  };
  const ids = new Set(c.alertIds);
  return {
    ...replaceCase(state, reopened),
    alerts: state.alerts.map((a) => (ids.has(a.id) && a.caseId === c.id ? alertEvent(a, now, "escalated", `${c.ref} reopened`) : a)),
  };
}
