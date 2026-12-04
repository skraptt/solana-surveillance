// Alert queue model: raised signals from scans become alerts that an analyst reviews and closes
// with a reason (Delegated Regulation (EU) 2025/885 Art. 3(2), 3(5)). Pure and framework-free;
// the browser store in ./store.ts persists the state.

import { LEVELS } from "@/lib/scan/overall";
import type { AvailableSignal, Signal, SignalId } from "@/lib/signals/types";

import type { Case } from "./cases";

/** "escalated" means the alert is part of a case; the case then drives it until the case closes. */
export type AlertStatus = "new" | "in_review" | "monitoring" | "escalated" | "closed";

export const STATUS_LABEL: Record<AlertStatus, string> = {
  new: "New",
  in_review: "In review",
  monitoring: "Monitoring",
  escalated: "Escalated",
  closed: "Closed",
};

/** Same bands as the overall score, applied to one signal's score. A raised signal is at least "elevated". */
export type Severity = "high" | "elevated" | "low";
export function severity(score: number): Severity {
  return score >= LEVELS.high ? "high" : score >= LEVELS.elevated ? "elevated" : "low";
}

export interface AlertToken {
  address: string;
  symbol: string | null;
  name: string | null;
}

export interface AlertEvent {
  at: string;
  kind: "raised" | "updated" | "status";
  from?: AlertStatus;
  to?: AlertStatus;
  /** Score at this event, for raised and updated events. */
  score?: number;
  note?: string;
}

export interface Alert {
  id: string;
  token: AlertToken;
  signalId: SignalId;
  status: AlertStatus;
  raisedAt: string;
  lastSeenAt: string;
  /** Scans in which this signal was raised while the alert was open. */
  scans: number;
  /** The latest raised signal, kept whole: score, evidence, window, sources, limitations. */
  signal: AvailableSignal;
  /** Identifies the data behind `signal`, so re-rendering the same scan does not count twice. */
  snapshotKey: string;
  history: AlertEvent[];
  /** Set while the alert belongs to a case. */
  caseId?: string;
}

export interface AlertState {
  version: 1;
  alerts: Alert[];
  cases: Case[];
}

export const EMPTY_STATE: AlertState = { version: 1, alerts: [], cases: [] };

const isRaised = (s: Signal): s is AvailableSignal => s.status === "ok" && s.triggered && s.evidence.length > 0;

export function snapshotKey(s: AvailableSignal): string {
  const fetched = s.sources.map((x) => x.fetchedAt).sort().at(-1) ?? "";
  return `${fetched}|${s.dataWindow.to ?? ""}|${s.score}`;
}

const isOpen = (a: Alert) => a.status !== "closed";

/**
 * Adds or updates alerts for the raised signals of one scan.
 * A signal raised again while its alert is open updates that alert; after the alert was closed it opens a new one.
 * A score without evidence is never turned into an alert.
 */
export function ingestScan(state: AlertState, token: AlertToken, signals: Signal[], now: string): AlertState {
  let alerts = state.alerts;
  for (const s of signals) {
    if (!isRaised(s)) continue;
    const key = snapshotKey(s);
    const open = alerts.find((a) => a.token.address === token.address && a.signalId === s.id && isOpen(a));
    if (open) {
      if (open.snapshotKey === key) continue;
      const updated: Alert = {
        ...open,
        token,
        signal: s,
        snapshotKey: key,
        lastSeenAt: now,
        scans: open.scans + 1,
        history: [...open.history, { at: now, kind: "updated", score: s.score }],
      };
      alerts = alerts.map((a) => (a.id === open.id ? updated : a));
    } else {
      const alert: Alert = {
        id: `${token.address}:${s.id}:${now}`,
        token,
        signalId: s.id,
        status: "new",
        raisedAt: now,
        lastSeenAt: now,
        scans: 1,
        signal: s,
        snapshotKey: key,
        history: [{ at: now, kind: "raised", score: s.score }],
      };
      alerts = [alert, ...alerts];
    }
  }
  return alerts === state.alerts ? state : { ...state, alerts };
}

export class TransitionError extends Error {}

/** Closing needs a reason: 2025/885 Art. 3(5) asks for the reasons for not submitting a STOR to be kept. */
export function transition(state: AlertState, ids: string[], to: AlertStatus, now: string, note?: string): AlertState {
  const text = note?.trim() || undefined;
  if (to === "closed" && !text) throw new TransitionError("A reason is required to close an alert.");
  if (to === "escalated") throw new TransitionError("Alerts are escalated by adding them to a case.");
  // Alerts in a case follow the case; the queue cannot change them on its own.
  const set = new Set(ids.filter((id) => !state.alerts.find((a) => a.id === id)?.caseId));
  return {
    ...state,
    alerts: state.alerts.map((a) =>
      set.has(a.id) && (a.status !== to || text)
        ? { ...a, status: to, history: [...a.history, { at: now, kind: "status", from: a.status, to, note: text }] }
        : a,
    ),
  };
}

export function counts(alerts: Alert[]): Record<AlertStatus | "all", number> {
  const c = { all: alerts.length, new: 0, in_review: 0, monitoring: 0, escalated: 0, closed: 0 };
  for (const a of alerts) c[a.status]++;
  return c;
}

/** Newest first within each severity, highest severity first. */
export function sortQueue(alerts: Alert[]): Alert[] {
  const rank: Record<Severity, number> = { high: 0, elevated: 1, low: 2 };
  return [...alerts].sort(
    (x, y) => rank[severity(x.signal.score)] - rank[severity(y.signal.score)] || y.lastSeenAt.localeCompare(x.lastSeenAt) || x.id.localeCompare(y.id),
  );
}

/** Reads stored JSON defensively: anything unexpected yields an empty queue rather than a crash. */
export function parseState(raw: string | null): AlertState {
  if (!raw) return EMPTY_STATE;
  try {
    const v = JSON.parse(raw) as Partial<AlertState>;
    if (!v || v.version !== 1 || !Array.isArray(v.alerts)) return EMPTY_STATE;
    return { version: 1, alerts: v.alerts, cases: Array.isArray(v.cases) ? v.cases : [] };
  } catch {
    return EMPTY_STATE;
  }
}
