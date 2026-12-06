import { describe, expect, it } from "vitest";

import { buildStudy, bySeparation, headlineSeparated, rate, wilson } from "@/lib/calibration/study";
import type { CalRun } from "@/lib/calibration/summary";

import run from "../../docs/calibration/results.json";

// The recorded run behind /study (2026-12-04, run 2 in docs/methodology.md §7).
const study = buildStudy(run as unknown as CalRun);
const cohort = (id: string) => study.cohorts.find((c) => c.id === id)!;
const signal = (id: string) => study.signals.find((s) => s.id === id)!.rates;

describe("study from the recorded calibration run", () => {
  it("matches the headline in the methodology: Elevated or High on 0 of 12 established, 14 of 18 long-tail", () => {
    expect(cohort("established")).toMatchObject({ scanned: 12, flagged: 0 });
    expect(cohort("long-tail")).toMatchObject({ scanned: 18, flagged: 14 });
  });

  it("matches the per-signal raise rates in the methodology table", () => {
    expect(signal("self-trading").map((r) => [r.raised, r.computed])).toEqual([
      [1, 12],
      [10, 18],
    ]);
    expect(signal("volume-liquidity").map((r) => [r.raised, r.computed])).toEqual([
      [0, 12],
      [16, 18],
    ]);
    expect(signal("holders").map((r) => [r.raised, r.computed])).toEqual([
      [2, 12],
      [0, 15],
    ]);
  });

  it("orders signals by how far apart the cohorts are; holders is the one that does not separate them", () => {
    const order = bySeparation(study).map((x) => x.id);
    expect(order[0]).toBe("volume-liquidity");
    expect(order.at(-1)).toBe("holders");
  });

  it("lists every token with the signals it raised", () => {
    expect(study.tokens).toHaveLength(30);
    expect(study.tokens.find((t) => t.symbol === "JUP")).toMatchObject({ level: "low", raised: [] });
  });

  it("treats a signal with no data as no rate, not zero", () => {
    expect(rate({ raised: 0, computed: 0 })).toBeNull();
  });

  it("computes 95% Wilson intervals: 14 of 18 is about 55–91%, 0 of 12 is 0–24%", () => {
    const a = wilson(14, 18)!;
    expect(a.lo).toBeCloseTo(0.548, 3);
    expect(a.hi).toBeCloseTo(0.91, 3);
    const b = wilson(0, 12)!;
    expect(b.lo).toBe(0);
    expect(b.hi).toBeCloseTo(0.2425, 3);
    expect(wilson(0, 0)).toBeNull();
  });

  it("keeps the interval inside [0, 1] at the edges", () => {
    expect(wilson(12, 12)!.hi).toBe(1);
    expect(wilson(12, 12)!.lo).toBeGreaterThan(0.7);
  });

  it("finds that the headline intervals do not overlap in the recorded run", () => {
    expect(headlineSeparated(study)).toBe(true);
  });
});
