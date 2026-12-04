import { describe, expect, it } from "vitest";

import { singleFlight } from "@/lib/cache/singleFlight";

describe("singleFlight", () => {
  it("runs concurrent calls for one key once and caches the result for the TTL", async () => {
    let t = 0;
    let calls = 0;
    const run = singleFlight<number>(1000, () => t);
    const fn = async () => ++calls;
    const [a, b] = await Promise.all([run("k", fn), run("k", fn)]);
    expect([a, b, calls]).toEqual([1, 1, 1]);
    t = 999;
    expect(await run("k", fn)).toBe(1);
    t = 1000;
    expect(await run("k", fn)).toBe(2);
  });

  it("does not keep failures", async () => {
    const run = singleFlight<number>(1000, () => 0);
    await expect(run("k", async () => Promise.reject(new Error("rpc down")))).rejects.toThrow("rpc down");
    expect(await run("k", async () => 7)).toBe(7);
  });
});
