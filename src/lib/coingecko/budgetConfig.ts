// Reads the daily credit budget from its environment variable. Kept apart from client.ts (server-only)
// so the Rules page and tests can show and check the default.

export const DEFAULT_DAILY_CREDIT_BUDGET = 5000;

/** A positive whole number from COINGECKO_DAILY_CREDIT_BUDGET, else the default. */
export function dailyCreditBudget(raw: string | undefined): number {
  const n = Number(raw?.trim());
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_DAILY_CREDIT_BUDGET;
}
