import { describe, expect, it, vi } from "vitest";

import { createCgClient } from "@/lib/coingecko/core";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("createCgClient", () => {
  it("refuses to call the API without a key", async () => {
    const fetchImpl = vi.fn();
    const r = await createCgClient({ apiKey: undefined, fetchImpl }).get("/networks/solana/tokens/x");
    expect(r).toMatchObject({ ok: false, kind: "config" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends the key only as a header, never in the URL", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ data: [] }));
    const r = await createCgClient({ apiKey: "SECRET", fetchImpl }).get("/p", { a: 1 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain("SECRET");
    expect((init.headers as Record<string, string>)["x-cg-pro-api-key"]).toBe("SECRET");
    expect(r.ok && r.url).not.toContain("SECRET");
  });

  it("maps 401/403 to a plan failure with CoinGecko's message", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ status: { error_code: 10005, error_message: "Upgrade your plan" } }, 401));
    const r = await createCgClient({ apiKey: "k", fetchImpl }).get("/p");
    expect(r).toMatchObject({ ok: false, kind: "plan", status: 401, message: "Upgrade your plan" });
  });

  it("maps 404 and 429", async () => {
    const c404 = createCgClient({ apiKey: "k", fetchImpl: vi.fn(async () => jsonResponse({}, 404)) });
    const c429 = createCgClient({ apiKey: "k", fetchImpl: vi.fn(async () => jsonResponse({}, 429)) });
    expect(await c404.get("/p")).toMatchObject({ ok: false, kind: "not_found" });
    expect(await c429.get("/p")).toMatchObject({ ok: false, kind: "rate_limited" });
  });

  it("caches successes for the TTL and never caches failures", async () => {
    let t = 1_000_000;
    const ok = vi.fn(async () => jsonResponse({ data: 1 }));
    const c = createCgClient({ apiKey: "k", fetchImpl: ok, now: () => t });
    await c.get("/p", {}, { ttlSeconds: 60 });
    const second = await c.get("/p", {}, { ttlSeconds: 60 });
    expect(second).toMatchObject({ ok: true, fromCache: true });
    expect(ok).toHaveBeenCalledTimes(1);
    t += 61_000;
    await c.get("/p", {}, { ttlSeconds: 60 });
    expect(ok).toHaveBeenCalledTimes(2);

    const fail = vi.fn(async () => jsonResponse({}, 500));
    const cf = createCgClient({ apiKey: "k", fetchImpl: fail });
    await cf.get("/p", {}, { ttlSeconds: 60 });
    await cf.get("/p", {}, { ttlSeconds: 60 });
    expect(fail).toHaveBeenCalledTimes(2);
  });

  it("reports network errors instead of throwing", async () => {
    const c = createCgClient({ apiKey: "k", fetchImpl: vi.fn(async () => { throw new Error("boom"); }) });
    expect(await c.get("/p")).toMatchObject({ ok: false, kind: "network", message: "boom" });
  });
});
