import { describe, expect, it, vi } from "vitest";

import { CG_DEMO_BASE_URL, createCgClient, notOnDemo } from "@/lib/coingecko/core";
import { gatherScanData } from "@/lib/scan/gather";
import { buildReport } from "@/lib/scan/report";
import { POOL_SCOPE_LIMITATION } from "@/lib/signals/trades";
import { getHoldersChart, getLiquidityEvents, getMegafilter, getPoolOhlcv, getPoolTrades, getToken, getTokenInfo, getTokenTrades, getTopHolders, getTopTraders } from "@/lib/coingecko/endpoints";

import { fixture } from "../signals/load";

const ok = () => new Response(JSON.stringify({ data: [] }), { status: 200 });
const A = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const P = "C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg";

describe("Demo plan", () => {
  it("uses the Demo host and header, never the Pro ones", async () => {
    const fetchImpl = vi.fn(async () => ok());
    await createCgClient({ apiKey: "K", plan: "demo", fetchImpl }).get(`/networks/solana/tokens/${A}`);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url.startsWith(CG_DEMO_BASE_URL + "/")).toBe(true);
    const h = init.headers as Record<string, string>;
    expect(h["x-cg-demo-api-key"]).toBe("K");
    expect(h["x-cg-pro-api-key"]).toBeUndefined();
  });

  it("requests the endpoints the Demo plan has", async () => {
    const fetchImpl = vi.fn(async () => ok());
    const c = createCgClient({ apiKey: "K", plan: "demo", fetchImpl });
    for (const r of [await getToken(c, A), await getTokenInfo(c, A), await getPoolTrades(c, P), await getPoolOhlcv(c, P, "minute", { aggregate: 5, limit: 288 })]) {
      expect(r.ok).toBe(true);
    }
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it("does not request Analyst+ endpoints and reports them as a plan limit", async () => {
    const fetchImpl = vi.fn(async () => ok());
    const c = createCgClient({ apiKey: "K", plan: "demo", fetchImpl });
    const results = [
      await getTokenTrades(c, A, { maxPages: 1 }),
      await getTopHolders(c, A),
      await getHoldersChart(c, A, "30"),
      await getTopTraders(c, A),
      await getLiquidityEvents(c, P),
      await getMegafilter(c, "h24_volume_usd_desc", 1),
    ];
    for (const r of results) expect(r).toMatchObject({ ok: false, kind: "plan" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("matches token trades but not pool trades", () => {
    expect(notOnDemo(`/networks/solana/tokens/${A}/trades`)).toBe(true);
    expect(notOnDemo(`/networks/solana/pools/${P}/trades`)).toBe(false);
    expect(notOnDemo(`/networks/solana/pools/${P}/trades/range`)).toBe(true);
  });
});

// The whole scan on a Demo key, served from JUP's recorded responses by path.

describe("a full scan on the Demo plan (recorded JUP responses)", () => {
  it("falls back to pool trades and marks Analyst+ data unavailable with the reason", async () => {
    const byPath: [RegExp, string][] = [
      [/\/tokens\/[^/]+\/info$/, "info"],
      [/\/tokens\/[^/?]+$/, "token"],
      [/\/pools\/[^/]+\/trades$/, "pool-trades"],
      [/\/ohlcv\/minute$/, "ohlcv-5m"],
      [/\/ohlcv\/hour$/, "ohlcv-1h"],
    ];
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      const path = new URL(String(input)).pathname;
      const hit = byPath.find(([re]) => re.test(path));
      if (!hit) return new Response(JSON.stringify({ errors: [{ title: "unexpected" }] }), { status: 500 });
      return new Response(JSON.stringify(fixture("jup", hit[1]).response), { status: 200 });
    });
    const c = createCgClient({ apiKey: "K", plan: "demo", fetchImpl });
    const r = await gatherScanData(c, A);
    if (!r.ok) throw new Error(r.error.message);
    expect(r.data.tradeScope).toBe("pool");

    const rep = buildReport(r.data);
    const st = rep.signals.find((s) => s.id === "self-trading")!;
    if (st.status !== "ok") throw new Error(st.reason);
    expect(st.limitations).toContain(POOL_SCOPE_LIMITATION);
    expect(rep.signals.find((s) => s.id === "volume-liquidity")!.status).toBe("ok");
    expect(rep.signals.find((s) => s.id === "pump")!.status).toBe("ok");
    // Holders: no top holders or chart on Demo; the distribution bucket alone cannot be scored.
    const h = rep.signals.find((s) => s.id === "holders")!;
    expect(h.status).toBe("unavailable");
    // Every request went to the Demo host; none to an Analyst+ endpoint.
    for (const [u] of fetchImpl.mock.calls as unknown as [string][]) {
      expect(u.startsWith(CG_DEMO_BASE_URL)).toBe(true);
      expect(notOnDemo(new URL(u).pathname.replace("/api/v3/onchain", ""))).toBe(false);
    }
  });
});
