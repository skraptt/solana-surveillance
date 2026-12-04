// Daily cap on CoinGecko requests that reach the API (cache hits are free). Every successful response
// costs one credit; failed ones are counted too, which errs on the safe side. The day is the UTC day.
// Framework-free. In memory, so each server instance keeps its own count (see the README).

export type BudgetResult = { ok: true } | { ok: false; limit: number; resetsAt: string };

export interface CreditBudget {
  readonly limit: number;
  take(nowMs: number): BudgetResult;
}

export function createDailyBudget(limit: number): CreditBudget {
  let day = "";
  let used = 0;
  return {
    limit,
    take(nowMs) {
      const today = new Date(nowMs).toISOString().slice(0, 10);
      if (today !== day) {
        day = today;
        used = 0;
      }
      if (used >= limit) {
        const reset = new Date(`${today}T00:00:00.000Z`);
        reset.setUTCDate(reset.getUTCDate() + 1);
        return { ok: false, limit, resetsAt: reset.toISOString() };
      }
      used += 1;
      return { ok: true };
    },
  };
}
