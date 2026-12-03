import { describe, expect, it } from "vitest";

import type { Pool } from "@/lib/coingecko/types";
import { pickPrimaryPool } from "@/lib/scan/pools";

const pool = (address: string, reserve: string | null) =>
  ({ id: `solana_${address}`, type: "pool", attributes: { address, reserve_in_usd: reserve } }) as unknown as Pool;

describe("pickPrimaryPool", () => {
  it("picks the deepest pool using decimal comparison", () => {
    // 9.9 > 10 lexically but not numerically; long decimals must not lose precision
    const p = pickPrimaryPool([pool("a", "9.9"), pool("b", "10.000000000000000000001"), pool("c", null)]);
    expect(p?.attributes.address).toBe("b");
  });
  it("returns null for no pools and still returns a pool without reserves", () => {
    expect(pickPrimaryPool([])).toBeNull();
    expect(pickPrimaryPool([pool("x", null)])?.attributes.address).toBe("x");
  });
});
