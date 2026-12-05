// Transport for the CoinGecko onchain API. Framework-free on purpose: the server-only
// wrapper (client.ts) and the fixture recorder (scripts/) both build on it.
// The API key is passed in and only ever placed in a request header.

import type { CreditBudget } from "./budget";

export const CG_BASE_URL = "https://pro-api.coingecko.com/api/v3/onchain";
/** Free Demo plan: other host and header (docs.coingecko.com, "Authentication (Demo API)"). */
export const CG_DEMO_BASE_URL = "https://api.coingecko.com/api/v3/onchain";

export type CgPlan = "pro" | "demo";

/**
 * Onchain endpoints the Demo plan lacks: absent from the Demo endpoint overview and marked
 * Analyst+ in the Pro one (checked 2026-12-04). On a Demo key they are not requested at all.
 */
const NOT_ON_DEMO = [
  /\/top_holders$/,
  /\/holders_chart$/,
  /\/top_traders$/,
  /\/tokens\/[^/]+\/trades$/,
  /\/trades\/range$/,
  /\/wallets\//,
  /\/liquidity_events$/,
  /^\/pools\/megafilter$/,
];

export function notOnDemo(path: string): boolean {
  return NOT_ON_DEMO.some((re) => re.test(path));
}
export const CG_ATTRIBUTION_URL = "https://www.coingecko.com/en/api";

export type CgFailureKind =
  | "config" // no API key configured
  | "plan" // 401/403: endpoint not included in this API plan (or bad key)
  | "not_found"
  | "rate_limited"
  | "bad_request"
  | "upstream" // 5xx or unparseable body
  | "network"
  | "budget"; // this deployment's daily credit budget is used up

export interface CgSuccess<T> {
  ok: true;
  data: T;
  /** Request URL without credentials, for evidence and attribution. */
  url: string;
  fetchedAt: string;
  fromCache: boolean;
}

export interface CgFailure {
  ok: false;
  kind: CgFailureKind;
  status: number | null;
  message: string;
  url: string;
}

export type CgResult<T> = CgSuccess<T> | CgFailure;

export interface CgClientOptions {
  apiKey: string | undefined;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  /** "demo" uses the free Demo API host and header. Default "pro". */
  plan?: CgPlan;
  /** Optional daily cap on requests that reach the API. Absent: no cap (scripts, tests). */
  budget?: CreditBudget;
}

export type Query = Record<string, string | number | boolean | undefined>;

export interface CgClient {
  get<T>(path: string, query?: Query, opts?: { ttlSeconds?: number }): Promise<CgResult<T>>;
}

interface CacheEntry {
  expires: number;
  value: CgSuccess<unknown>;
}

const MAX_CACHE_ENTRIES = 500;

export function buildUrl(baseUrl: string, path: string, query: Query = {}): string {
  const url = new URL(baseUrl + path);
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }
  return url.toString();
}

function failureKind(status: number): CgFailureKind {
  if (status === 401 || status === 403) return "plan";
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  if (status >= 400 && status < 500) return "bad_request";
  return "upstream";
}

/** CoinGecko error bodies vary: {status:{error_message}}, {error}, {errors:[{title}]}. */
function errorMessage(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    const st = b.status as Record<string, unknown> | undefined;
    if (st && typeof st.error_message === "string") return st.error_message;
    if (typeof b.error === "string") return b.error;
    if (Array.isArray(b.errors) && b.errors[0] && typeof b.errors[0] === "object") {
      const e = b.errors[0] as Record<string, unknown>;
      if (typeof e.title === "string") return e.title;
      if (typeof e.detail === "string") return e.detail;
    }
  }
  return `HTTP ${status}`;
}

export function createCgClient(options: CgClientOptions): CgClient {
  const plan = options.plan ?? "pro";
  const baseUrl = options.baseUrl ?? (plan === "demo" ? CG_DEMO_BASE_URL : CG_BASE_URL);
  const keyHeader = plan === "demo" ? "x-cg-demo-api-key" : "x-cg-pro-api-key";
  const doFetch = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const cache = new Map<string, CacheEntry>();

  async function get<T>(path: string, query: Query = {}, opts: { ttlSeconds?: number } = {}): Promise<CgResult<T>> {
    const url = buildUrl(baseUrl, path, query);

    if (!options.apiKey) {
      return { ok: false, kind: "config", status: null, message: "COINGECKO_API_KEY is not set", url };
    }

    if (plan === "demo" && notOnDemo(path)) {
      return { ok: false, kind: "plan", status: null, message: "Not included in the CoinGecko Demo plan (Analyst plan or higher); not requested", url };
    }

    const ttl = opts.ttlSeconds ?? 0;
    if (ttl > 0) {
      const hit = cache.get(url);
      if (hit && hit.expires > now()) return { ...(hit.value as CgSuccess<T>), fromCache: true };
    }

    if (options.budget) {
      const b = options.budget.take(now());
      if (!b.ok) {
        return {
          ok: false,
          kind: "budget",
          status: null,
          message: `This deployment's daily budget of ${b.limit} CoinGecko requests is used up; it resets at ${b.resetsAt}`,
          url,
        };
      }
    }

    let res: Response;
    try {
      res = await doFetch(url, {
        headers: { accept: "application/json", [keyHeader]: options.apiKey },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    } catch (err) {
      return { ok: false, kind: "network", status: null, message: (err as Error).message, url };
    }

    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = undefined;
    }

    if (!res.ok) {
      return { ok: false, kind: failureKind(res.status), status: res.status, message: errorMessage(body, res.status), url };
    }
    if (body === undefined) {
      return { ok: false, kind: "upstream", status: res.status, message: "Response body is not JSON", url };
    }

    const value: CgSuccess<T> = { ok: true, data: body as T, url, fetchedAt: new Date(now()).toISOString(), fromCache: false };
    if (ttl > 0) {
      if (cache.size >= MAX_CACHE_ENTRIES) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      cache.set(url, { expires: now() + ttl * 1000, value });
    }
    return value;
  }

  return { get };
}
