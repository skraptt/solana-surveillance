// Shares one in-flight computation per key and keeps a successful result for ttlMs.
// Used for slow RPC work (wallet tracing) so that repeated or concurrent requests for the
// same token do not multiply calls to a rate-limited endpoint. Failures are not kept.

export function singleFlight<T>(ttlMs: number, now: () => number = Date.now, maxEntries = 200) {
  const inFlight = new Map<string, Promise<T>>();
  const done = new Map<string, { value: T; at: number }>();

  return function run(key: string, fn: () => Promise<T>): Promise<T> {
    const hit = done.get(key);
    if (hit && now() - hit.at < ttlMs) return Promise.resolve(hit.value);
    const pending = inFlight.get(key);
    if (pending) return pending;
    const p = fn()
      .then((value) => {
        done.set(key, { value, at: now() });
        if (done.size > maxEntries) done.delete(done.keys().next().value as string);
        return value;
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, p);
    return p;
  };
}
