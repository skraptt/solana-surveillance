import "server-only";

import { createDailyBudget } from "./budget";
import { createCgClient, type CgClient } from "./core";
import { dailyCreditBudget } from "./budgetConfig";

// The single place the API key is read. It goes into a request header only, never to the browser.
// Next.js loads pages and route handlers as separate module instances. Keeping the client on
// globalThis gives them one response cache and one daily budget per server process.
const shared = globalThis as typeof globalThis & { __ltsCgClient?: CgClient };

export function cg(): CgClient {
  shared.__ltsCgClient ??= createCgClient({
    apiKey: process.env.COINGECKO_API_KEY?.trim() || undefined,
    plan: process.env.COINGECKO_API_KEY_TYPE?.trim().toLowerCase() === "demo" ? "demo" : "pro",
    budget: createDailyBudget(dailyCreditBudget(process.env.COINGECKO_DAILY_CREDIT_BUDGET)),
  });
  return shared.__ltsCgClient;
}

export * from "./endpoints";
export { CG_ATTRIBUTION_URL } from "./core";
export type { CgResult, CgFailure, CgSuccess, CgFailureKind } from "./core";
