import { describe, expect, it } from "vitest";

import type { Pool } from "@/lib/coingecko/types";
import { overallRisk } from "@/lib/scan/overall";
import { buildReport } from "@/lib/scan/report";
import { markEmptyPools, type ScreenRow } from "@/lib/screen/screen";
import { emptyVault, readPoolVaults, WSOL, type PoolBalances } from "@/lib/solana/poolVaults";
import type { Rpc } from "@/lib/solana/rpc";

import recorded from "../fixtures/pool-vaults/rpc.json";
import { scanData } from "../signals/load";

// Replays recorded mainnet responses (capture time in the fixture).
const { pools } = recorded;
const replay = (): Rpc => ({
  label: "public",
  call: async <T,>(method: string, params: unknown[]) => {
    const hit = recorded.calls.find((c) => c.method === method && JSON.stringify(c.params) === JSON.stringify(params));
    if (!hit) throw new Error(`not recorded: ${method} ${JSON.stringify(params)}`);
    return hit.result as T;
  },
});
const checkedAt = recorded.capturedAt;

describe("reading pool vaults on chain", () => {
  it("tells empty pools from funded ones, and leaves out DEXes it cannot read", async () => {
    const m = await readPoolVaults(replay(), Object.values(pools));
    expect(emptyVault(m.get(pools.emptyPumpSwap))).toMatchObject({ unit: "SOL" });
    expect(emptyVault(m.get(pools.emptyDammV2))).toMatchObject({ unit: "SOL" });
    expect(m.get(pools.fundedPumpSwap)).toHaveLength(2);
    expect(emptyVault(m.get(pools.fundedPumpSwap))).toBeNull();
    expect(m.has(pools.raydium)).toBe(false);
  });

  it("does not judge a pool it did not read or whose quote token has no limit", () => {
    expect(emptyVault(undefined)).toBeNull();
    expect(emptyVault([{ mint: "SomeOtherMint", amount: "0" }])).toBeNull();
    expect(emptyVault([{ mint: WSOL, amount: "0.01" }])).toBeNull();
  });
});

/** QTC's recorded scan, as it would look if CoinGecko still listed a high reserve for its pools. */
function staleScan(sol: string | null) {
  const data = structuredClone(scanData("suspicious-qtc"));
  if (!data.token.ok) throw new Error("fixture");
  const byPool: PoolBalances["byPool"] = {};
  for (const p of data.token.data.included ?? []) {
    p.attributes.reserve_in_usd = "157110.6";
    if (sol !== null) byPool[p.attributes.address] = [{ mint: WSOL, amount: sol }, { mint: data.tokenAddress, amount: "1" }];
  }
  data.primaryPool!.reserveUsd = "157110.6";
  data.poolBalances = sol === null ? null : { checkedAt, byPool };
  return buildReport(data);
}
const signal = (r: ReturnType<typeof buildReport>, id: string) => r.signals.find((s) => s.id === id)!;

describe("a scan of a pool whose CoinGecko liquidity is out of date", () => {
  it("reports the empty pool and does not score turnover against the old figure", () => {
    const r = staleScan("0.000001967");
    expect(r.pool!.onChain).toEqual({ status: "empty", amount: "0.000001967", unit: "SOL", checkedAt });
    const v = signal(r, "volume-liquidity");
    expect(v.status).toBe("unavailable");
    expect(v.sources.map((s) => s.label)).toContain("Solana RPC (pool balances)");
    const pump = signal(r, "pump");
    expect(pump.status === "ok" && pump.summary).toContain("on chain, the pool is now almost empty");
    expect(pump.status === "ok" && pump.summary).not.toContain("157,111");
  });

  it("changes only wording in the run-up signal, not its score", () => {
    const [a, b] = [signal(staleScan("0"), "pump"), signal(staleScan("50"), "pump")];
    expect(a.status === "ok" && a.score).toBe(b.status === "ok" && b.score);
  });

  it("keeps CoinGecko's figure when the pool is funded or was not checked, and says which", () => {
    expect(staleScan("50").pool!.onChain).toEqual({ status: "funded", checkedAt });
    expect(staleScan(null).pool!.onChain).toEqual({ status: "not-checked" });
    expect(signal(staleScan("50"), "volume-liquidity").status).toBe("ok");
  });
});

describe("a token that no longer trades", () => {
  it("never reads as low risk", () => {
    const data = scanData("jup");
    if (!data.trades.ok || !data.token.ok) throw new Error("fixture");
    data.trades = { ...data.trades, data: { ...data.trades.data, trades: [] } };
    data.token = { ...data.token, data: { ...data.token.data, included: [] } };
    data.ohlcv5m = data.ohlcv1h = data.liquidityEvents = data.primaryPool = null;
    const r = buildReport(data);
    expect(signal(r, "self-trading").status).toBe("unavailable");
    expect(signal(r, "uniform-sizes").status).toBe("unavailable");
    expect(signal(r, "holders").status).toBe("ok");
    expect(r.overall.level).toBe("unavailable");
  });

  it("uses the pools endpoint when the token response lists no pool", () => {
    const data = scanData("suspicious-qtc");
    if (!data.token.ok) throw new Error("fixture");
    const pools = data.token.data.included as Pool[];
    data.token = { ...data.token, data: { ...data.token.data, included: [] } };
    data.otherPools = { pools, url: "fixture:pools", fetchedAt: checkedAt };
    const r = buildReport(data);
    expect(r.pool!.dex).not.toBeNull();
    expect(signal(r, "volume-liquidity").status).toBe("ok");
    expect(signal(r, "volume-liquidity").sources.map((s) => s.url)).toContain("fixture:pools");
  });

  it("does not call quiet signals low when the pool is empty", () => {
    const jup = buildReport(scanData("jup")).signals;
    expect(overallRisk(jup).level).toBe("low");
    expect(overallRisk(jup, true).level).toBe("unavailable");
  });
});

describe("the screener", () => {
  const row = (pool: string, turnover: string) =>
    ({ token: { address: pool }, pool: { address: pool }, turnover, flags: ["turnover"] }) as unknown as ScreenRow;

  it("marks empty pools and drops the turnover computed from the old reserve", () => {
    const rows = markEmptyPools([row("A", "90"), row("B", "20")], { checkedAt, byPool: { A: [{ mint: WSOL, amount: "0" }] } });
    expect(rows.map((r) => r.token.address)).toEqual(["B", "A"]);
    expect(rows[1]).toMatchObject({ turnover: null, flags: [], empty: { amount: "0", unit: "SOL" } });
  });

  it("leaves rows alone when the check gave no answer", () => {
    const rows = [row("A", "90")];
    expect(markEmptyPools(rows, null)).toBe(rows);
  });
});
