import { describe, expect, it } from "vitest";

import { cohortStats, levelCounts, median, renderCalibration, type CalRun, type CalToken } from "@/lib/calibration/summary";

const tok = (cohort: string, symbol: string, scores: Partial<Record<string, number | null>>, error: string | null = null): CalToken => ({
  cohort,
  address: `${symbol}111111111111111111111111111111111`,
  symbol,
  scannedAt: "2026-12-04T19:50:00.000Z",
  fdvUsd: "1000000",
  volume24hUsd: "50000",
  poolReserveUsd: "20000",
  error,
  signals: Object.entries(scores).map(([id, score]) =>
    score === null
      ? { id: id as CalToken["signals"][number]["id"], status: "unavailable", score: null, threshold: null, triggered: false, reason: "no data", window: null }
      : { id: id as CalToken["signals"][number]["id"], status: "ok", score: score!, threshold: 0.5, triggered: score! >= 0.5, reason: null, window: "w" },
  ),
  overall: error ? null : { score: 0.3, level: "elevated", counted: 1 },
});

describe("calibration summary", () => {
  it("takes the median of odd and even lists", () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });

  it("counts raised over computed, skipping unavailable signals and failed scans", () => {
    const ts = [tok("a", "X", { pump: 0.9 }), tok("a", "Y", { pump: 0.1 }), tok("a", "Z", { pump: null }), tok("a", "F", {}, "network: down")];
    const pump = cohortStats(ts).find((s) => s.id === "pump")!;
    expect(pump).toMatchObject({ scanned: 3, computed: 2, raised: 1, max: 0.9, threshold: 0.5 });
    expect(pump.median).toBeCloseTo(0.5);
    expect(levelCounts(ts)).toEqual({ low: 0, elevated: 3, high: 0, unavailable: 0 });
  });

  it("renders the caveats, the unavailable reasons and every token", () => {
    const run: CalRun = {
      startedAt: "2026-12-04T19:50:00.000Z",
      finishedAt: "2026-12-04T19:53:00.000Z",
      apiRequests: 5,
      cohorts: [{ id: "a", label: "A", selection: "test" }],
      tokens: [tok("a", "X", { pump: 0.9 }), tok("a", "Z", { pump: null })],
    };
    const md = renderCalibration(run);
    expect(md).toContain("No ground truth");
    expect(md).toContain("| Pump | 0.50 | 1 / 1 (100%)");
    expect(md).toContain("| Pump | no data | 1 |");
    expect(md).toContain("**0.90**");
    expect(md).toContain("Powered by [Coingecko API]");
  });
});
