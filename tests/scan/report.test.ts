import { describe, expect, it } from "vitest";

import { overallRisk } from "@/lib/scan/overall";
import { buildReport } from "@/lib/scan/report";
import { unavailable } from "@/lib/scan/signals";

import { scanData } from "../signals/load";

describe("overall risk", () => {
  it("is 'unavailable', never 'low', when no signal could be computed", () => {
    const o = overallRisk([unavailable("pump", "x"), unavailable("holders", "y")]);
    expect(o.level).toBe("unavailable");
    expect(o.counted).toBe(0);
  });
});

describe("report on real data", () => {
  it("QTC is high, JUP is low, MARS is elevated", () => {
    expect(buildReport(scanData("suspicious-qtc")).overall.level).toBe("high");
    expect(buildReport(scanData("jup")).overall.level).toBe("low");
    expect(buildReport(scanData("pumpfun-mars")).overall.level).toBe("elevated");
  });
  it("marks the flagged wallets' trades on the chart", () => {
    const r = buildReport(scanData("suspicious-qtc"));
    expect(r.flaggedWallets).toHaveLength(8);
    const c5 = r.charts.find((c) => c.timeframe === "5m")!;
    expect(c5.markers.length).toBeGreaterThan(0);
    expect(c5.candles[0][0]).toBeLessThan(c5.candles[c5.candles.length - 1][0]); // oldest first
  });
  it("turns a missing endpoint into an unavailable signal with a reason", () => {
    const data = scanData("jup");
    data.topHolders = { ok: false, kind: "plan", status: 401, message: "upgrade", url: "x" };
    data.holdersChart = { ok: false, kind: "plan", status: 401, message: "upgrade", url: "x" };
    data.info = { ok: false, kind: "plan", status: 401, message: "upgrade", url: "x" };
    const holders = buildReport(data).signals.find((s) => s.id === "holders")!;
    expect(holders.status).toBe("unavailable");
  });
});
