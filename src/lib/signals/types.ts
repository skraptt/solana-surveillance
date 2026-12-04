// A risk signal: an indicator in the sense of MAR Annex I, never a finding of manipulation.
// Pure data, serializable to JSON, rendered generically by the UI.

export type Unit =
  | "usd"
  | "token"
  | "pct" // value is a percentage already (12.5 means 12.5%)
  | "count"
  | "ratio" // "x" multiple, e.g. 31.2x
  | "time" // ISO timestamp
  | "address" // Solana account -> Solscan account link
  | "tx" // Solana signature -> Solscan tx link
  | "txs" // array of signatures
  | "text";

/** Decimal values are kept as strings to avoid float rounding; the UI formats them by unit. */
export type Value = string | number | null | string[];

export interface Metric {
  label: string;
  value: Value;
  unit: Unit;
}

export interface EvidenceColumn {
  key: string;
  label: string;
  unit: Unit;
}

export interface DataWindow {
  description: string;
  from: string | null;
  to: string | null;
  /** Number of records the signal looked at (trades, pools, holders...). */
  records: number;
  /** True when more data existed than we fetched (credit budget). */
  truncated: boolean;
}

export interface Source {
  label: string;
  url: string;
  fetchedAt: string;
}

export type SignalId = "self-trading" | "volume-liquidity" | "uniform-sizes" | "wallet-cluster" | "pump" | "holders";

interface SignalBase {
  id: SignalId;
  title: string;
  /** MAR Annex I indicators this signal relates to, e.g. "A(c)". */
  annex: string[];
  /** What this signal can never prove, shown on every card. */
  limitations: string[];
  sources: Source[];
}

export interface GraphNode {
  id: string;
  kind: "flagged" | "funder" | "cosigner";
}

export interface GraphEdge {
  from: string;
  to: string;
  type: "co-signed" | "funded" | "transfer";
  tx: string;
  sol: string | null;
}

export interface WalletGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface AvailableSignal extends SignalBase {
  status: "ok";
  /** 0..1 */
  score: number;
  /** Score at or above which the signal is raised. */
  threshold: number;
  triggered: boolean;
  /** One plain sentence, written as an indicator, never a verdict. */
  summary: string;
  /** The numbers the score is computed from. */
  metrics: Metric[];
  evidenceColumns: EvidenceColumn[];
  evidence: Record<string, Value>[];
  dataWindow: DataWindow;
  /** Only the wallet-link signal sets this. */
  graph?: WalletGraph;
  /** Per-transaction detail for the transactions cited in the evidence, from the same trade data. */
  transactions?: TxRecord[];
}

/** One leg of a transaction on the scanned token, as CoinGecko reported it. */
export interface TxLeg {
  side: "buy" | "sell";
  wallet: string;
  /** Scanned-token amount, decimal string. */
  tokenAmount: string;
  /** USD value, decimal string. */
  usd: string;
  /** usd / tokenAmount, decimal string; null when the token amount is zero. */
  priceUsd: string | null;
  pool: string | null;
}

export interface TxRecord {
  hash: string;
  /** Block time, ISO. */
  time: string;
  legs: TxLeg[];
}

export interface UnavailableSignal extends SignalBase {
  status: "unavailable";
  reason: string;
}

export type Signal = AvailableSignal | UnavailableSignal;
