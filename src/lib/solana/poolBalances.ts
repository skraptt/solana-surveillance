import "server-only";

import { solanaRpc } from "./client";
import { readPoolVaults, type PoolBalances } from "./poolVaults";

/** A page must not wait long for this check: the public RPC can stall. Without an answer it says "not checked". */
const TIMEOUT_MS = 5_000;

export async function readPoolBalances(pools: string[]): Promise<PoolBalances | null> {
  if (pools.length === 0) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TIMEOUT_MS);
  });
  const read = readPoolVaults(solanaRpc(), pools).then(
    (byPool): PoolBalances => ({ checkedAt: new Date().toISOString(), byPool: Object.fromEntries(byPool) }),
    () => null,
  );
  try {
    return await Promise.race([read, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
