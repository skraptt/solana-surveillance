// Solana addresses are base58-encoded 32-byte public keys: 32–44 characters, no 0, O, I or l.
const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isSolanaAddress(value: string): boolean {
  return BASE58_ADDRESS.test(value);
}
