// Loads recorded REAL CoinGecko responses (see scripts/record-fixtures.mts).
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { PagedTrades } from "@/lib/coingecko/endpoints";
import type { Envelope, Pool, Token } from "@/lib/coingecko/types";
import type { Source } from "@/lib/signals/types";

export const TOKENS = {
  jup: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  "pumpfun-mars": "DunRxusqQj6xrqyaTEQ55hPVNPxpzYVobpGU5JFYpump",
  "suspicious-qtc": "BBKiikVgRGe4SMdekKUGQ3AKqwJ8xdM1nfD2gtHDANbr",
} as const;
export type FixtureName = keyof typeof TOKENS;

interface Fixture<T> {
  capturedAt: string;
  sourceUrls: string[];
  response: T;
}

export function fixture<T>(name: FixtureName, file: string): Fixture<T> {
  return JSON.parse(readFileSync(join(__dirname, "..", "fixtures", name, `${file}.json`), "utf8"));
}

export function sourcesOf(f: Fixture<unknown>, label: string): Source[] {
  return f.sourceUrls.map((url) => ({ label, url, fetchedAt: f.capturedAt }));
}

export function tradesInput(name: FixtureName) {
  const f = fixture<PagedTrades>(name, "token-trades");
  return { tokenAddress: TOKENS[name], trades: f.response.trades, truncated: f.response.truncated, sources: sourcesOf(f, "Token trades") };
}

export function tokenInput(name: FixtureName) {
  const f = fixture<Envelope<Token, Pool>>(name, "token");
  const pools = (f.response.included ?? []).filter((x): x is Pool => (x as Pool).type === "pool");
  return { token: f.response.data, pools, fetchedAt: f.capturedAt, sources: sourcesOf(f, "Token and top pools") };
}
