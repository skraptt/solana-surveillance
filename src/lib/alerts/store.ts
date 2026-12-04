"use client";

// Browser-only persistence for the alert queue. Nothing is sent to the server: alerts and the
// analyst's notes stay in this browser's localStorage.

import { useSyncExternalStore } from "react";

import type { Signal } from "@/lib/signals/types";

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
