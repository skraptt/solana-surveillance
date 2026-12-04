import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";

import type { Envelope, IncludedToken, MegafilterPool } from "@/lib/coingecko/types";
import { SCREEN, screenPools } from "@/lib/screen/screen";

import { fixture } from "../signals/load";

const pages = [1, 2].map((n) => fixture<Envelope<MegafilterPool[], IncludedToken>>("megafilter", `volume-page-${n}`));
const pools = pages.flatMap((p) => p.response.data);
const included = pages.flatMap((p) => p.response.included ?? []);
const now = Date.parse(pages[0].capturedAt);
const rows = screenPools(pools, included, now);

describe("screener on recorded megafilter pages", () => {
  it("has one row per base token, covering every pool", () => {
    const tokens = new Set(rows.map((r) => r.token.address));
    expect(tokens.size).toBe(rows.length);
    expect(rows.reduce((n, r) => n + r.poolsInResults, 0)).toBe(pools.length);
  });

  it("recomputes turnover and trades per trader exactly from the raw pool", () => {
    for (const r of rows) {
      const p = pools.find((x) => x.attributes.address === r.pool.address)!;
      const a = p.attributes;
      if (r.turnover !== null) {
        expect(r.turnover).toBe(new Decimal(a.volume_usd.h24!).div(a.reserve_in_usd!).toDecimalPlaces(2).toString());
      }
      const tx = a.transactions.h24;
      expect(r.trades24h).toBe(tx.buys + tx.sells);
      expect(r.traders24h).toBe(tx.buyers + tx.sellers);
    }
  });

  it("flags exactly the rows at or above each threshold, and sorts by flag count", () => {
    for (const r of rows) {
      expect(r.flags.includes("turnover")).toBe(r.turnover !== null && new Decimal(r.turnover).gte(SCREEN.turnover));
      expect(r.flags.includes("run-up")).toBe(r.priceChange24hPct !== null && new Decimal(r.priceChange24hPct).gte(SCREEN.priceChangePct));
    }
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].flags.length).toBeGreaterThanOrEqual(rows[i].flags.length);
  });

  it("shows the most traded pool when a token has several", () => {
    const multi = rows.find((r) => r.poolsInResults > 1);
    if (!multi) return;
    const own = pools.filter((p) => p.relationships?.base_token?.data && !Array.isArray(p.relationships.base_token.data) && p.relationships.base_token.data.id === `solana_${multi.token.address}`);
    const top = own.reduce((a, b) => (new Decimal(b.attributes.volume_usd.h24 ?? "0").gt(a.attributes.volume_usd.h24 ?? "0") ? b : a));
    expect(multi.pool.address).toBe(top.attributes.address);
  });
});

describe("screener edge cases", () => {
  it("does not compute turnover against a drained pool", () => {
    const p = structuredClone(pools[0]);
    p.attributes.reserve_in_usd = "12";
    const [r] = screenPools([p], included, now);
    expect(r.turnover).toBeNull();
    expect(r.flags).not.toContain("turnover");
  });
});
