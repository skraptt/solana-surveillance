import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";

import { densestSizeCluster, uniformSizesSignal } from "@/lib/signals/uniformSizes";

import { tradesInput } from "./load";
import { TOKEN, trade } from "./synthetic";

const d = (xs: string[]) => xs.map((x) => new Decimal(x));

describe("densestSizeCluster", () => {
  it("finds the repeated size even when other sizes are mixed in", () => {
    const c = densestSizeCluster(d(["11.40", "11.42", "11.45", "11.47", "1.2", "2.5"]));
    expect(c.count).toBe(4);
    expect(c.share).toBeCloseTo(4 / 6, 12);
    expect(c.center.toString()).toBe("11.435");
  });
  it("treats sizes more than 2% apart as different", () => {
    expect(densestSizeCluster(d(["1", "1.05", "1.1", "1.16"])).count).toBe(1);
  });
});

describe("uniform sizes logic", () => {
  it("flags a wallet trading one size and reports how many wallets share it", () => {
    const bot = (w: string) => [0, 1, 2, 3, 4, 5].map((i) => trade({ wallet: w, side: i % 2 ? "sell" : "buy", t: i, token: "1", quote: "11.42" }));
    const s = uniformSizesSignal({ tokenAddress: TOKEN, trades: [...bot("A"), ...bot("B")], truncated: false, sources: [] });
    expect(s.evidence).toHaveLength(2);
    expect(s.evidence[0].sameSizeWallets).toBe(2);
  });
  it("ignores wallets with too few trades", () => {
    const few = [0, 1, 2].map((i) => trade({ wallet: "A", side: "buy", t: i, token: "1", quote: "5" }));
    expect(uniformSizesSignal({ tokenAddress: TOKEN, trades: few, truncated: false, sources: [] }).evidence).toHaveLength(0);
  });
});

describe("uniform sizes on real data", () => {
  it("QTC: all 8 active wallets share one size of about 11.4 SOL", () => {
    const s = uniformSizesSignal(tradesInput("suspicious-qtc"));
    expect(s.triggered).toBe(true);
    expect(s.evidence).toHaveLength(8);
    for (const row of s.evidence) {
      expect(row.sameSizeWallets).toBe(8);
      expect(Number(row.size)).toBeGreaterThan(11.3);
      expect(Number(row.size)).toBeLessThan(11.6);
    }
  });
  it("JUP and MARS stay below the threshold", () => {
    expect(uniformSizesSignal(tradesInput("jup")).triggered).toBe(false);
    expect(uniformSizesSignal(tradesInput("pumpfun-mars")).triggered).toBe(false);
  });
});
