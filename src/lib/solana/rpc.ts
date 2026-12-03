// Minimal Solana JSON-RPC client. Framework-free (used by the server and by scripts).
// The RPC URL may embed an API key (e.g. Helius), so it is never returned in results or errors.

export const PUBLIC_RPC_URL = "https://api.mainnet-beta.solana.com";

export class RpcError extends Error {
  constructor(
    message: string,
    readonly kind: "rate_limited" | "rpc" | "network" | "http",
  ) {
    super(message);
  }
}

export interface Rpc {
  call<T>(method: string, params: unknown[]): Promise<T>;
  /** "public" or "custom": safe to show; never the URL itself. */
  label: "public" | "custom";
}

export interface RpcOptions {
  url?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxRetries?: number;
  /** Max requests in flight; the public RPC rate-limits hard. */
  concurrency?: number;
  sleep?: (ms: number) => Promise<void>;
}

export function createRpc(options: RpcOptions = {}): Rpc {
  const url = options.url?.trim() || PUBLIC_RPC_URL;
  const doFetch = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 20_000;
  const maxRetries = options.maxRetries ?? 6;
  const sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const limit = options.concurrency ?? (url === PUBLIC_RPC_URL ? 1 : 8);

  let active = 0;
  const queue: (() => void)[] = [];
  const acquire = () =>
    new Promise<void>((resolve) => {
      if (active < limit) {
        active++;
        resolve();
      } else queue.push(() => (active++, resolve()));
    });
  const release = () => {
    active--;
    queue.shift()?.();
  };

  async function call<T>(method: string, params: unknown[]): Promise<T> {
    await acquire();
    try {
      for (let attempt = 0; ; attempt++) {
        let res: Response;
        try {
          res = await doFetch(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
            signal: AbortSignal.timeout(timeoutMs),
            cache: "no-store",
          });
        } catch (err) {
          if (attempt < maxRetries) {
            await sleep(500 * 2 ** attempt);
            continue;
          }
          throw new RpcError(`${method}: ${(err as Error).name}`, "network");
        }
        if (res.status === 429) {
          if (attempt < maxRetries) {
            await sleep(1000 * 2 ** attempt);
            continue;
          }
          throw new RpcError(`${method}: rate limited by the RPC`, "rate_limited");
        }
        if (!res.ok) throw new RpcError(`${method}: HTTP ${res.status}`, "http");
        const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
        if (body.error) throw new RpcError(`${method}: ${body.error.message}`, "rpc");
        return body.result as T;
      }
    } finally {
      release();
    }
  }

  return { call, label: url === PUBLIC_RPC_URL ? "public" : "custom" };
}

// --- Parsed transaction shapes (encoding: "jsonParsed") ---

export interface ParsedInstruction {
  program?: string;
  programId?: string;
  parsed?: { type?: string; info?: Record<string, unknown> } | string;
}

export interface ParsedTransaction {
  slot: number;
  blockTime: number | null;
  transaction: {
    signatures: string[];
    message: {
      accountKeys: { pubkey: string; signer: boolean; writable: boolean }[];
      instructions: ParsedInstruction[];
    };
  };
  meta: { err: unknown; innerInstructions?: { instructions: ParsedInstruction[] }[] | null } | null;
}

export interface SignatureInfo {
  signature: string;
  blockTime: number | null;
  err: unknown;
}
