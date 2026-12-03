import { describe, expect, it } from "vitest";

import { isSolanaAddress } from "@/lib/solana/address";

describe("isSolanaAddress", () => {
  it("accepts real mint and pool addresses", () => {
    expect(isSolanaAddress("JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN")).toBe(true);
    expect(isSolanaAddress("So11111111111111111111111111111111111111112")).toBe(true);
  });
  it("rejects non-base58, path tricks and wrong lengths", () => {
    expect(isSolanaAddress("0x1234567890abcdef1234567890abcdef12345678")).toBe(false);
    expect(isSolanaAddress("../../simple/price")).toBe(false);
    expect(isSolanaAddress("short")).toBe(false);
  });
});
