// Overall risk level: a weighted mean of the available signal scores.
// Unavailable signals are left out and the weights re-normalized; the UI shows how many counted.

import type { Signal, SignalId } from "@/lib/signals/types";

/** Direct trading evidence weighs most; structural context (liquidity, holders) least. */
export const WEIGHTS: Record<SignalId, number> = {
  "self-trading": 0.25,
  "wallet-cluster": 0.2,
  pump: 0.2,
  "uniform-sizes": 0.15,
  "volume-liquidity": 0.1,
  holders: 0.1,
};

export type RiskLevel = "low" | "elevated" | "high" | "unavailable";

export const LEVELS = { elevated: 0.25, high: 0.5 } as const;

export interface Overall {
  score: number; // 0..1
  level: RiskLevel;
  triggered: SignalId[];
  counted: number;
  total: number;
}

export function overallRisk(signals: Signal[]): Overall {
  let sum = 0;
  let weight = 0;
  const triggered: SignalId[] = [];
  for (const s of signals) {
    if (s.status !== "ok") continue;
    sum += WEIGHTS[s.id] * s.score;
    weight += WEIGHTS[s.id];
    if (s.triggered) triggered.push(s.id);
  }
  const counted = signals.filter((s) => s.status === "ok").length;
  const score = weight > 0 ? sum / weight : 0;
  // With no signal available there is no basis for any level, least of all "low".
  const level: RiskLevel = counted === 0 ? "unavailable" : score >= LEVELS.high ? "high" : score >= LEVELS.elevated ? "elevated" : "low";
  return { score, level, triggered, counted, total: signals.length };
}
