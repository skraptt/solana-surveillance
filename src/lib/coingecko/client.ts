import "server-only";

import { createCgClient, type CgClient } from "./core";

// The single place the API key is read. It goes into a request header only, never to the browser.
let client: CgClient | undefined;

export function cg(): CgClient {
  client ??= createCgClient({ apiKey: process.env.COINGECKO_API_KEY?.trim() || undefined });
  return client;
}

export * from "./endpoints";
export { CG_ATTRIBUTION_URL } from "./core";
export type { CgResult, CgFailure, CgSuccess, CgFailureKind } from "./core";
