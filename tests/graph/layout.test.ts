import { describe, expect, it } from "vitest";

import { forceLayout } from "@/lib/graph/layout";
import { walletClusterSignal } from "@/lib/signals/walletCluster";
import type { TraceData } from "@/lib/solana/trace";

import { fixture } from "../signals/load";

const opts = { width: 640, height: 360 };

describe("forceLayout", () => {
  it("is deterministic and keeps every node inside the padded box", () => {
    const ids = ["a", "b", "c", "d", "e"];
    const edges = [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "d", to: "e" },
    ];
    const p1 = forceLayout(ids, edges, opts);
    const p2 = forceLayout(ids, edges, opts);
    expect([...p1.entries()]).toEqual([...p2.entries()]);
    for (const { x, y } of p1.values()) {
      expect(x).toBeGreaterThanOrEqual(24);
      expect(x).toBeLessThanOrEqual(616);
      expect(y).toBeGreaterThanOrEqual(24);
      expect(y).toBeLessThanOrEqual(336);
    }
  });

  it("places linked nodes closer than unlinked ones", () => {
    const p = forceLayout(["a", "b", "c", "d"], [{ from: "a", to: "b" }, { from: "c", to: "d" }], opts);
    const d = (u: string, v: string) => Math.hypot(p.get(u)!.x - p.get(v)!.x, p.get(u)!.y - p.get(v)!.y);
    expect(d("a", "b")).toBeLessThan(d("a", "c"));
  });

  it("handles empty and single-node input", () => {
    expect(forceLayout([], [], opts).size).toBe(0);
    expect(forceLayout(["a"], [], opts).get("a")).toEqual({ x: 320, y: 180 });
  });

  it("lays out the real QTC wallet graph without NaN", () => {
    const s = walletClusterSignal({ trace: fixture<TraceData>("suspicious-qtc", "wallet-trace").response, sources: [] });
    if (s.status !== "ok" || !s.graph) throw new Error("expected a graph");
    const p = forceLayout(s.graph.nodes.map((n) => n.id), s.graph.edges, opts);
    expect(p.size).toBe(s.graph.nodes.length);
    for (const { x, y } of p.values()) expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
  });
});
