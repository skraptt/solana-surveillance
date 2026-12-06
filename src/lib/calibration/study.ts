// The /study page's numbers: how often the risk signals fire on established vs long-tail Solana tokens,
// computed from a recorded calibration run (docs/calibration/results.json). Pure. Every figure the page
// shows comes from here, so nothing on the page is typed in by hand.

import type { RiskLevel } from "@/lib/scan/overall";
import type { SignalId } from "@/lib/signals/types";

import { CALIBRATED_SIGNALS, cohortStats, levelCounts, type CalRun, type CalToken } from "./summary";

export interface Count {
  n: number;
  of: number;
}

export interface CohortHeadline {
  id: string;
  label: string;
  selection: string;
  /** Tokens whose scan succeeded. */
  scanned: number;
  /** Overall level Elevated or High. */
  flagged: number;
  high: number;
}

export interface SignalRate {
  id: SignalId;
  /** Per cohort, in the run's cohort order: raised / computed (signals that had data). */
  rates: { cohort: string; raised: number; computed: number }[];
}

export interface StudyToken {
  cohort: string;
  symbol: string;
  address: string;
  fdvUsd: string | null;
  level: RiskLevel | null;
  score: number | null;
  raised: SignalId[];
  error: string | null;
}

export interface Study {
  startedAt: string;
  finishedAt: string;
  apiRequests: number;
  cohorts: CohortHeadline[];
  signals: SignalRate[];
  tokens: StudyToken[];
}

export const rate = (c: { raised: number; computed: number }): number | null => (c.computed === 0 ? null : c.raised / c.computed);

/**
 * 95% Wilson score interval for k successes in n trials, as fractions. Null when n is 0.
 * Wilson rather than the normal approximation because the samples are small (12 and 18 tokens)
 * and the rates sit near 0 and 1, where the normal interval leaves [0, 1].
 */
export function wilson(k: number, n: number, z = 1.96): { lo: number; hi: number } | null {
  if (n === 0) return null;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { lo: Math.max(0, center - half), hi: Math.min(1, center + half) };
}

/** True when the two cohorts' 95% intervals for the share flagged Elevated or High do not overlap. */
export function headlineSeparated(s: Study): boolean | null {
  const [a, b] = s.cohorts.map((c) => wilson(c.flagged, c.scanned));
  if (!a || !b) return null;
  return a.hi < b.lo || b.hi < a.lo;
}

export function buildStudy(run: CalRun): Study {
  const byCohort = (id: string) => run.tokens.filter((t) => t.cohort === id);
  const cohorts = run.cohorts.map((c) => {
    const ts = byCohort(c.id);
    const k = levelCounts(ts);
    return { id: c.id, label: c.label, selection: c.selection, scanned: ts.filter((t) => !t.error).length, flagged: k.elevated + k.high, high: k.high };
  });
  const stats = run.cohorts.map((c) => cohortStats(byCohort(c.id)));
  const signals = CALIBRATED_SIGNALS.map((id, i) => ({
    id,
    rates: run.cohorts.map((c, j) => ({ cohort: c.id, raised: stats[j][i].raised, computed: stats[j][i].computed })),
  }));
  const tokens = run.tokens.map((t: CalToken) => ({
    cohort: t.cohort,
    symbol: t.symbol,
    address: t.address,
    fdvUsd: t.fdvUsd,
    level: t.overall?.level ?? null,
    score: t.overall?.score ?? null,
    raised: t.signals.filter((s) => s.status === "ok" && s.triggered).map((s) => s.id),
    error: t.error,
  }));
  return { startedAt: run.startedAt, finishedAt: run.finishedAt, apiRequests: run.apiRequests, cohorts, signals, tokens };
}

/** Signals ordered by how far apart the cohorts' raise rates are (second cohort minus first), largest first. */
export function bySeparation(s: Study): { id: SignalId; gap: number }[] {
  return s.signals
    .map((x) => {
      const [a, b] = x.rates.map(rate);
      return { id: x.id, gap: a === null || b === null ? Number.NEGATIVE_INFINITY : b - a };
    })
    .sort((p, q) => q.gap - p.gap);
}
