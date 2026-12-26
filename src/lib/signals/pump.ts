// Signal 5: price run-up followed by a reversal or a liquidity pull.
// MAR Annex I A(e): trading concentrated in a short span that moves the price, which is then reversed;
// A(b): persons with a significant position whose trading moves the price.

import Decimal from "decimal.js";

import type { LiquidityEvent, OhlcvRow, TopTrader } from "@/lib/coingecko/types";
import type { AvailableSignal, EvidenceColumn, Metric, Source, UnavailableSignal, Value } from "./types";

export const PUMP = {
  /** Price part: full marks at a +100% run-up that gave back at least 50% of the gain. */
  fullRise: 1.0,
  fullRetrace: 0.5,
  threshold: 0.5,
  /** Use hourly candles only when there are at least this many (2 days); otherwise 5-minute candles. */
  minHourlyCandles: 48,
  maxSellerRows: 10,
  /** Sellers below this sold amount are noise, not evidence. */
  minSellerUsd: 100,
} as const;

export interface PumpInput {
  ohlcv5m: OhlcvRow[] | null;
  ohlcv1h: OhlcvRow[] | null;
  /** null when not fetched or not available on the plan. */
  topTraders: TopTrader[] | null;
  /** null: not fetched; "unsupported": CoinGecko does not track this pool's DEX. */
  liquidityEvents: LiquidityEvent[] | "unsupported" | null;
  poolReserveUsd: string | null;
  /** The pool was read as almost empty on chain. Changes the wording only, not the score. */
  poolEmpty?: boolean;
  developerAddress: string | null;
  sources: Source[];
}

export interface PricePattern {
  timeframe: "1h" | "5m";
  candles: number;
  firstTs: number;
  baseTs: number;
  base: Decimal;
  peakTs: number;
  peak: Decimal;
  lastTs: number;
  last: Decimal;
  rise: Decimal; // peak / base - 1
  retrace: Decimal; // share of the gain given back, 0..1
  /** Share of the series' volume traded between the low and the peak. */
  runUpVolumeShare: number;
  score: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Rows may arrive newest first; they are sorted here. */
export function pricePattern(rows: OhlcvRow[], timeframe: "1h" | "5m"): PricePattern | null {
  const r = [...rows].filter((x) => x[2] > 0 && x[3] > 0).sort((a, b) => a[0] - b[0]);
  if (r.length < 3) return null;

  let peakIdx = 0;
  for (let i = 1; i < r.length; i++) if (r[i][2] > r[peakIdx][2]) peakIdx = i;
  let baseIdx = 0;
  for (let i = 1; i <= peakIdx; i++) if (r[i][3] < r[baseIdx][3]) baseIdx = i;

  const base = new Decimal(r[baseIdx][3]);
  const peak = new Decimal(r[peakIdx][2]);
  const last = new Decimal(r[r.length - 1][4]);
  const rise = peak.div(base).minus(1);
  const gain = peak.minus(base);
  const retrace = gain.lte(0) ? new Decimal(0) : Decimal.max(0, Decimal.min(1, peak.minus(last).div(gain)));

  const totalVol = r.reduce((s, x) => s + x[5], 0);
  const runVol = r.slice(baseIdx, peakIdx + 1).reduce((s, x) => s + x[5], 0);

  const score = Math.min(clamp01(rise.div(PUMP.fullRise).toNumber()), clamp01(retrace.div(PUMP.fullRetrace).toNumber()));
  return {
    timeframe,
    candles: r.length,
    firstTs: r[0][0],
    baseTs: r[baseIdx][0],
    base,
    peakTs: r[peakIdx][0],
    peak,
    lastTs: r[r.length - 1][0],
    last,
    rise,
    retrace,
    runUpVolumeShare: totalVol > 0 ? runVol / totalVol : 0,
    score,
  };
}

const usd = (d: Decimal) => `$${Number(d.toFixed(0)).toLocaleString("en-US")}`;
const iso = (unixSeconds: number) => new Date(unixSeconds * 1000).toISOString();
const sig = (d: Decimal) => d.toSignificantDigits(6).toString();

export function pumpSignal(input: PumpInput): AvailableSignal | UnavailableSignal {
  const base = {
    id: "pump" as const,
    title: "Run-up followed by reversal or liquidity pull",
    annex: ["A(e)", "A(b)"],
    sources: input.sources,
    limitations: [
      "Fast rises and pull-backs also happen with real news and ordinary speculation, especially for new tokens.",
      "Liquidity providers, including developers, can remove liquidity for legitimate reasons.",
      "Top traders are CoinGecko's ranking by sold USD; it covers only those wallets, and only tokens created after September 2023.",
      "The reserve figure is CoinGecko's latest snapshot and may not yet reflect a very recent removal.",
    ],
  };

  const hourly = input.ohlcv1h && input.ohlcv1h.length >= PUMP.minHourlyCandles;
  const pattern = hourly
    ? pricePattern(input.ohlcv1h!, "1h")
    : input.ohlcv5m
      ? pricePattern(input.ohlcv5m, "5m")
      : null;

  const removals =
    Array.isArray(input.liquidityEvents) ? input.liquidityEvents.filter((e) => e.attributes.kind === "remove") : [];
  const removedUsd = removals.reduce((s, e) => s.plus(e.attributes.volume_in_usd || "0"), new Decimal(0));
  const devRemovals = input.developerAddress ? removals.filter((e) => e.attributes.tx_from_address === input.developerAddress) : [];
  const reserve = input.poolReserveUsd ? new Decimal(input.poolReserveUsd) : null;
  const liquidityKnown = Array.isArray(input.liquidityEvents) && reserve !== null && reserve.gt(0);
  const liquidityScore = liquidityKnown ? clamp01(removedUsd.div(reserve!).toNumber()) : 0;

  if (!pattern && !liquidityKnown) {
    return { ...base, status: "unavailable", reason: "Not enough price history and no liquidity event data for this pool." };
  }

  const score = Math.max(pattern?.score ?? 0, liquidityScore);
  const triggered = score >= PUMP.threshold;

  const sellers = (input.topTraders ?? [])
    .filter((t) => new Decimal(t.total_sell_usd || "0").gte(PUMP.minSellerUsd))
    .sort((a, b) => new Decimal(b.total_sell_usd || "0").cmp(new Decimal(a.total_sell_usd || "0")))
    .slice(0, PUMP.maxSellerRows);
  const profitTaken = sellers.reduce((s, t) => s.plus(Decimal.max(0, t.realized_pnl_usd || "0")), new Decimal(0));

  const parts: string[] = [];
  if (pattern && pattern.rise.gt(0)) {
    parts.push(
      `price rose ${pattern.rise.times(100).toFixed(0)}% from its low to its peak and has since given back ${pattern.retrace.times(100).toFixed(0)}% of that gain`,
    );
  }
  if (removedUsd.gt(0)) {
    parts.push(
      `${devRemovals.length > 0 ? "the address CoinGecko lists as the developer" : "liquidity providers"} removed ${usd(removedUsd)} of liquidity${input.poolEmpty ? " (on chain, the pool is now almost empty)" : reserve ? ` (pool liquidity at the snapshot: ${usd(reserve)})` : ""}`,
    );
  }
  const summary = parts.length
    ? `${parts.join("; ").replace(/^./, (c) => c.toUpperCase())}. ${triggered ? "A run-up followed by a reversal or a liquidity pull is the pattern this signal looks for." : "This stays below the level this signal looks for."}`
    : "No price run-up or liquidity removal in the data window.";

  const metrics: Metric[] = [];
  if (pattern) {
    metrics.push(
      { label: `Candles analysed (${pattern.timeframe})`, value: pattern.candles, unit: "count" },
      { label: "Low before peak", value: sig(pattern.base), unit: "usd" },
      { label: "Peak", value: sig(pattern.peak), unit: "usd" },
      { label: "Latest close", value: sig(pattern.last), unit: "usd" },
      { label: "Run-up", value: pattern.rise.times(100).toFixed(1), unit: "pct" },
      { label: "Gain given back", value: pattern.retrace.times(100).toFixed(1), unit: "pct" },
      { label: "Volume share traded during the run-up", value: (pattern.runUpVolumeShare * 100).toFixed(1), unit: "pct" },
    );
  } else {
    metrics.push({ label: "Price pattern", value: "not enough candles", unit: "text" });
  }
  if (input.liquidityEvents === "unsupported") {
    metrics.push({ label: "Liquidity events", value: "not tracked by CoinGecko for this DEX", unit: "text" });
  } else if (Array.isArray(input.liquidityEvents)) {
    metrics.push(
      { label: "Liquidity removed (recent events)", value: removedUsd.toFixed(2), unit: "usd" },
      { label: "Removals by the developer address", value: devRemovals.length, unit: "count" },
    );
  }
  if (input.topTraders) {
    metrics.push(
      sellers.length > 0
        ? { label: `Realized profit of top ${sellers.length} sellers`, value: profitTaken.toFixed(2), unit: "usd" }
        : { label: "Top sellers", value: `none above $${PUMP.minSellerUsd} in CoinGecko's ranking`, unit: "text" },
    );
  }

  const evidenceColumns: EvidenceColumn[] = [
    { key: "what", label: "Event", unit: "text" },
    { key: "address", label: "Address", unit: "address" },
    { key: "time", label: "Time", unit: "time" },
    { key: "usd", label: "USD", unit: "usd" },
    { key: "detail", label: "Detail", unit: "text" },
    { key: "tx", label: "Transaction", unit: "tx" },
  ];
  const evidence: Record<string, Value>[] = [];
  for (const e of removals) {
    const a = e.attributes;
    evidence.push({
      what: a.tx_from_address === input.developerAddress ? "Liquidity removed by developer address" : "Liquidity removed",
      address: a.tx_from_address,
      time: a.block_timestamp,
      usd: new Decimal(a.volume_in_usd || "0").toFixed(2),
      detail: `${sig(new Decimal(a.base_token_amount))} tokens + ${sig(new Decimal(a.quote_token_amount))} quote`,
      tx: a.tx_hash,
    });
  }
  if (pattern && pattern.rise.gt(0)) {
    evidence.push({
      what: `Run-up (${pattern.timeframe} candles)`,
      address: null,
      time: iso(pattern.peakTs),
      usd: null,
      detail: `low ${sig(pattern.base)} at ${iso(pattern.baseTs)} → peak ${sig(pattern.peak)} → latest ${sig(pattern.last)}`,
      tx: null,
    });
  }
  for (const t of sellers) {
    const avgBuy = new Decimal(t.average_buy_price_usd || "0");
    const avgSell = new Decimal(t.average_sell_price_usd || "0");
    evidence.push({
      what: "Top seller",
      address: t.address,
      time: null,
      usd: new Decimal(t.total_sell_usd || "0").toFixed(2),
      detail: `bought ${usd(new Decimal(t.total_buy_usd || "0"))}, realized ${usd(new Decimal(t.realized_pnl_usd || "0"))}${avgBuy.gt(0) && avgSell.gt(0) ? `, sold at ${avgSell.div(avgBuy).toFixed(1)}x its average buy price` : ""}`,
      tx: null,
    });
  }

  const windowFrom = pattern ? iso(pattern.firstTs) : null;
  return {
    ...base,
    status: "ok",
    score,
    threshold: PUMP.threshold,
    triggered,
    summary,
    metrics,
    evidenceColumns,
    evidence,
    dataWindow: {
      description: pattern
        ? `${pattern.candles} ${pattern.timeframe} candles of the deepest pool${Array.isArray(input.liquidityEvents) ? ", plus its latest liquidity events" : ""}`
        : "latest liquidity events of the deepest pool",
      from: windowFrom,
      to: pattern ? iso(pattern.lastTs) : null,
      records: (pattern?.candles ?? 0) + removals.length,
      truncated: false,
    },
  };
}
