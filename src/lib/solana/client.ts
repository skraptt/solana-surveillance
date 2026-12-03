import "server-only";

import { createRpc, type Rpc } from "./rpc";

// SOLANA_RPC_URL may embed a provider key; it is read only here and never sent to the browser.
let rpc: Rpc | undefined;

export function solanaRpc(): Rpc {
  rpc ??= createRpc({ url: process.env.SOLANA_RPC_URL });
  return rpc;
}
