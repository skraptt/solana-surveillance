import { describe, expect, it } from "vitest";

import { buildReport } from "@/lib/scan/report";
import { takeaway } from "@/lib/scan/takeaway";
import type { SignalId } from "@/lib/signals/types";

import { scanData } from "../signals/load";

const ORDER: SignalId[] = ["self-trading", "uniform-sizes", "wallet-cluster", "volume-liquidity", "pump", "holders"];

describe("takeaway", () => {
  it("QTC: lists each raised signal with its own summary, in card order", () => {
    const signals = buildReport(scanData("suspicious-qtc")).signals;
    const t = takeaway(signals, ORDER);
    expect(t.raised.map((r) => r.id)[0]).toBe("self-trading");
    for (const r of t.raised) {
      const s = signals.find((x) => x.id === r.id)!;
      expect(s.status === "ok" && s.summary).toBe(r.text);
    }
    expect(t.raised.length + t.quiet + t.unavailable.length).toBe(signals.length);
  });

  it("JUP: counts quiet and unavailable signals separately", () => {
    const signals = buildReport(scanData("jup")).signals;
    const t = takeaway(signals, ORDER);
    expect(t.quiet).toBe(signals.filter((s) => s.status === "ok").length - t.raised.length);
    expect(t.unavailable.length).toBe(signals.filter((s) => s.status === "unavailable").length);
  });
});
