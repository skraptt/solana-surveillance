import { describe, expect, it } from "vitest";

import { resolveQuery, SYSTEM_PROGRAM, TOKEN_PROGRAM_IDS } from "@/lib/search/resolve";

// Synthetic account shapes (jsonParsed getAccountInfo), for routing logic only.
const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const ADDR = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";

describe("global search routing", () => {
  it("sends a transaction signature to Solscan", () => {
    const sig = "5".repeat(87);
    expect(resolveQuery(sig)).toEqual({ kind: "transaction", href: `https://solscan.io/tx/${sig}` });
  });

  it("rejects text that is not an address", () => {
    expect(resolveQuery("hello").kind).toBe("unresolved");
  });

  it("sends a system-owned account to the wallet page", () => {
    expect(resolveQuery(ADDR, { owner: SYSTEM_PROGRAM, executable: false, data: ["", "base64"] })).toEqual({ kind: "wallet", href: `/wallet/${ADDR}` });
  });

  it("sends a mint to the token scan, for both token programs", () => {
    for (const owner of TOKEN_PROGRAM_IDS) {
      expect(resolveQuery(JUP, { owner, executable: false, data: { parsed: { type: "mint", info: {} } } })).toEqual({ kind: "token", href: `/token/${JUP}` });
    }
  });

  it("sends a token account to its mint", () => {
    const r = resolveQuery(ADDR, { owner: TOKEN_PROGRAM_IDS[0], executable: false, data: { parsed: { type: "account", info: { mint: JUP } } } });
    expect(r.kind === "token" && r.href).toBe(`/token/${JUP}`);
  });

  it("treats accounts of other programs as pools", () => {
    expect(resolveQuery(ADDR, { owner: "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA", executable: false, data: ["", "base64"] })).toEqual({ kind: "token", href: `/token/${ADDR}` });
  });

  it("offers both routes when the account does not exist, and none for programs", () => {
    const missing = resolveQuery(ADDR, null);
    expect(missing.kind === "unresolved" && missing.options.length).toBe(2);
    const program = resolveQuery(ADDR, { owner: "BPFLoaderUpgradeab1e11111111111111111111111", executable: true, data: null });
    expect(program.kind === "unresolved" && program.options.length).toBe(0);
  });
});
