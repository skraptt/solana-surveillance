"use client";

// Browser-only persistence for alerts and cases. Nothing is sent to the server: alerts, cases and
// the analyst's notes stay in this browser's localStorage.

import { useSyncExternalStore } from "react";

import type { Signal } from "@/lib/signals/types";

import { addNote, addToCase, closeCase, escalateCase, openCase, reopenCase, setAssignee, type CaseDecision } from "./cases";
import { EMPTY_STATE, ingestScan, parseState, transition, type AlertState, type AlertStatus, type AlertToken } from "./model";

const KEY = "lts.alerts.v1";
const EVENT = "lts-alerts-change";

let cachedRaw: string | null | undefined;
let cached: AlertState = EMPTY_STATE;

function read(): AlertState {
  const raw = window.localStorage.getItem(KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseState(raw);
  }
  return cached;
}

function write(next: AlertState) {
  if (next === read()) return;
  window.localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb); // other tabs
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useAlerts(): AlertState {
  return useSyncExternalStore(subscribe, read, () => EMPTY_STATE);
}

export function recordScan(token: AlertToken, signals: Signal[]) {
  try {
    write(ingestScan(read(), token, signals, new Date().toISOString()));
  } catch (e) {
    // Storage full or disabled: the scan itself still shows; only the queue misses it.
    console.warn("Could not save alerts:", (e as Error).message);
  }
}

export function setStatus(ids: string[], to: AlertStatus, note?: string) {
  write(transition(read(), ids, to, new Date().toISOString(), note));
}

export function clearAlerts() {
  write(EMPTY_STATE);
}

const now = () => new Date().toISOString();

/** Runs a case action; returns the rule it broke, if any, for the UI to show. */
function act(fn: (s: AlertState, at: string) => AlertState): string | null {
  try {
    write(fn(read(), now()));
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

export function openCaseFrom(alertIds: string[]): { caseId?: string; error?: string } {
  try {
    const r = openCase(read(), alertIds, now());
    write(r.state);
    return { caseId: r.caseId };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export const caseActions = {
  add: (caseId: string, alertIds: string[]) => act((s, at) => addToCase(s, caseId, alertIds, at)),
  note: (caseId: string, text: string) => act((s, at) => addNote(s, caseId, text, at)),
  assign: (caseId: string, who: string) => act((s, at) => setAssignee(s, caseId, who, at)),
  escalate: (caseId: string, note: string) => act((s, at) => escalateCase(s, caseId, note, at)),
  close: (caseId: string, decision: CaseDecision, reason: string) => act((s, at) => closeCase(s, caseId, decision, reason, at)),
  reopen: (caseId: string, reason: string) => act((s, at) => reopenCase(s, caseId, reason, at)),
};
