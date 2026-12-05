import "server-only";

import { createRpc, type Rpc } from "./rpc";

// SOLANA_RPC_URL may embed a provider key; it is read only here and never sent to the browser.
// One client for every route, kept on globalThis because Next loads route handlers as separate
// module instances. Its single queue matters on the public RPC: a ledger check that waits behind a
// wallet trace succeeds, while the same request sent in parallel is rate-limited.
const shared = globalThis as typeof globalThis & { __ltsRpc?: Rpc };

export function solanaRpc(): Rpc {
  shared.__ltsRpc ??= createRpc({ url: process.env.SOLANA_RPC_URL });
  return shared.__ltsRpc;
}
