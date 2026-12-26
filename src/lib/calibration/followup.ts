// What happened to the calibration run's tokens after it. Pure: joins the recorded scans
// (docs/calibration/results.json) with the recorded follow-up (followup.json). An outcome describes the
// token's pool and price. It does not say why, and it does not make a signal right or wrong.

import Decimal from "decimal.js";

import type { RiskLevel } from "@/lib/scan/overall";
import type { SignalId } from "@/lib/signals/types";
import { EMPTY_BELOW, WSOL, type VaultBalance } from "@/lib/solana/poolVaults";

import type { CalRun } from "./summary";

/** A pool counts as emptied when its SOL vault holds less than this on chain. */
export const EMPTY_SOL = EMPTY_BELOW[WSOL].amount;
/** A price counts as collapsed at this change or worse. */
export const COLLAPSE = "-0.8";
/** Smaller removals are fee claims and dust, not a pool being emptied; they are not listed. */
export const MIN_REMOVAL_USD = "1000";

export interface FollowUpToken {
  address: string;
  pool: string | null;
  dex: string | null;
  /** Close of the last minute candle before the scan, and of the latest one. */
  priceAtScan: string | null;
  priceNow: string | null;
  lastCandleAt: string | null;
  /** Largest liquidity removal CoinGecko lists for the pool. */
  removal: { at: string; usd: string; tx: string } | null;
  /** On-chain pool balances; null when not read. */
  vaults: VaultBalance[] | null;
  errors: string[];
}

export interface FollowUpRun {
  startedAt: string;
  finishedAt: string;
  apiRequests: number;
  tokens: FollowUpToken[];
}

export type Outcome = "emptied" | "collapsed" | "trading" | "unknown";

export interface FollowUpRow {
  cohort: string;
  symbol: string;
  address: string;
  pool: string | null;
  level: RiskLevel | null;
  raised: SignalId[];
  outcome: Outcome;
  /** Fraction, e.g. -0.95. Null for emptied pools: with no liquidity the last price means nothing. */
  change: number | null;
  solInPool: string | null;
  lastTradeAt: string | null;
  removal: FollowUpToken["removal"];
  /** Emptied pools only: had trading already ended when we scanned? */
  endedBeforeScan: boolean | null;
  hoursAfterScan: number | null;
}

export interface FollowUp {
  scannedAt: string;
  checkedAt: string;
  days: number;
  apiRequests: number;
  rows: FollowUpRow[];
}

export function buildFollowUp(run: CalRun, f: FollowUpRun): FollowUp {
  const byAddress = new Map(f.tokens.map((t) => [t.address, t]));
  const rows = run.tokens.map((t): FollowUpRow => {
    const u = byAddress.get(t.address);
    const sol = u?.vaults?.find((v) => v.mint === WSOL)?.amount ?? null;
    const emptied = sol !== null && new Decimal(sol).lt(EMPTY_SOL);
    const change =
      !emptied && u?.priceAtScan && u.priceNow && !new Decimal(u.priceAtScan).isZero()
        ? new Decimal(u.priceNow).div(u.priceAtScan).minus(1)
        : null;
    const last = u?.lastCandleAt ?? null;
    const gapMs = emptied && last ? Date.parse(last) - Date.parse(t.scannedAt) : null;
    return {
      cohort: t.cohort,
      symbol: t.symbol,
      address: t.address,
      pool: u?.pool ?? null,
      level: t.overall?.level ?? null,
      raised: t.signals.filter((s) => s.status === "ok" && s.triggered).map((s) => s.id),
      outcome: emptied ? "emptied" : change === null ? "unknown" : change.lte(COLLAPSE) ? "collapsed" : "trading",
      change: change?.toNumber() ?? null,
      solInPool: sol,
      lastTradeAt: last,
      removal: u?.removal && new Decimal(u.removal.usd).gte(MIN_REMOVAL_USD) ? u.removal : null,
      endedBeforeScan: gapMs === null ? null : gapMs < 0,
      hoursAfterScan: gapMs === null || gapMs < 0 ? null : gapMs / 3_600_000,
    };
  });
  return {
    scannedAt: run.startedAt,
    checkedAt: f.startedAt,
    days: Math.round((Date.parse(f.startedAt) - Date.parse(run.startedAt)) / 86_400_000),
    apiRequests: f.apiRequests,
    rows,
  };
}

export const isFlagged = (r: { level: RiskLevel | null }) => r.level === "elevated" || r.level === "high";

export interface OutcomeCounts {
  total: number;
  emptied: number;
  emptiedBefore: number;
  emptiedAfter: number;
  collapsed: number;
  trading: number;
  unknown: number;
}

export function outcomeCounts(rows: FollowUpRow[]): OutcomeCounts {
  const n = (o: Outcome) => rows.filter((r) => r.outcome === o).length;
  return {
    total: rows.length,
    emptied: n("emptied"),
    emptiedBefore: rows.filter((r) => r.endedBeforeScan === true).length,
    emptiedAfter: rows.filter((r) => r.endedBeforeScan === false).length,
    collapsed: n("collapsed"),
    trading: n("trading"),
    unknown: n("unknown"),
  };
}

/** The three groups the page compares. */
export function outcomeGroups(f: FollowUp): { id: string; label: string; counts: OutcomeCounts }[] {
  const lt = f.rows.filter((r) => r.cohort === "long-tail");
  return [
    { id: "flagged", label: "Long tail, Elevated or High", counts: outcomeCounts(lt.filter(isFlagged)) },
    { id: "low", label: "Long tail, Low", counts: outcomeCounts(lt.filter((r) => r.level === "low")) },
    { id: "established", label: "Established, all Low", counts: outcomeCounts(f.rows.filter((r) => r.cohort === "established")) },
  ];
}

export interface SignalSplit {
  raised: { total: number; emptied: number };
  notRaised: { total: number; emptied: number };
}

/** Pools emptied among tokens that raised a signal and among those that did not. */
export function splitBySignal(rows: FollowUpRow[], id: SignalId): SignalSplit {
  const count = (xs: FollowUpRow[]) => ({ total: xs.length, emptied: xs.filter((r) => r.outcome === "emptied").length });
  return { raised: count(rows.filter((r) => r.raised.includes(id))), notRaised: count(rows.filter((r) => !r.raised.includes(id))) };
}

/** Tokens whose pool was not already empty when we scanned: the only ones where the scan came first. */
export const liveAtScan = (rows: FollowUpRow[]) => rows.filter((r) => r.endedBeforeScan !== true);

export const pctChange = (c: number) => {
  const x = c * 100;
  // Never round a surviving price to -100%.
  const s = x < -99 && x > -100 ? Math.max(-99.99, x).toFixed(2) : x.toFixed(0);
  return `${x > 0 ? "+" : ""}${s.replace("-", "−")}%`;
};

export function outcomeText(r: FollowUpRow): string {
  if (r.outcome === "emptied") {
    return r.endedBeforeScan === null
      ? "Pool emptied"
      : r.endedBeforeScan
        ? "Pool emptied, before our scan"
        : `Pool emptied, last trade ${r.hoursAfterScan!.toFixed(1)} h after our scan`;
  }
  if (r.outcome === "unknown") return "Not available";
  return `${r.outcome === "collapsed" ? "Price collapsed" : "Still trading"}, ${pctChange(r.change!)}`;
}

export function renderFollowUp(f: FollowUp): string {
  const L: string[] = [];
  L.push(`# Follow-up: the calibration tokens ${f.days} days later`, "");
  L.push(`Scanned ${f.scannedAt}, checked again ${f.checkedAt}, ${f.apiRequests} CoinGecko requests plus Solana RPC reads. Generated by \`npm run followup\`. Powered by [Coingecko API](https://www.coingecko.com/en/api).`, "");
  L.push("| Group | Tokens | Pool emptied (before / after the scan) | Price down 80% or more | Still trading | No data |", "|---|---:|---:|---:|---:|---:|");
  for (const { label, counts: c } of outcomeGroups(f)) {
    L.push(`| ${label} | ${c.total} | ${c.emptied} (${c.emptiedBefore} / ${c.emptiedAfter}) | ${c.collapsed} | ${c.trading} | ${c.unknown} |`);
  }
  const lt = f.rows.filter((r) => r.cohort === "long-tail");
  for (const [name, rows] of [["All long-tail tokens", lt], ["Long-tail tokens whose pool was not yet empty at the scan", liveAtScan(lt)]] as const) {
    const s = splitBySignal(rows, "self-trading");
    L.push("", `**${name}:** pool emptied for ${s.raised.emptied} of ${s.raised.total} that raised self-trading and ${s.notRaised.emptied} of ${s.notRaised.total} that did not.`);
  }
  L.push("", `**Pool emptied:** the pool's SOL vault holds under ${EMPTY_SOL} SOL on chain. **Before / after** compares the pool's last trade candle with the scan time. **Price:** last minute candle before the scan against the latest one, same pool.`, "");
  L.push("An outcome is not a finding of manipulation. The groups differ in size, age and how they were picked, the Low group has very few tokens, and the self-trading split was noticed after looking at the data, so this does not show that the signals predict outcomes.", "");
  L.push("| Token | Level at scan | Outcome | SOL in pool | Largest liquidity removal (from $1,000) |", "|---|---|---|---:|---|");
  for (const r of f.rows) {
    const name = `[${r.symbol.replace(/\|/g, "\\|")}](https://solscan.io/token/${r.address})`;
    const rem = r.removal ? `[${r.removal.at.slice(0, 16).replace("T", " ")} UTC, $${new Decimal(r.removal.usd).toFixed(0)}](https://solscan.io/tx/${r.removal.tx})` : "–";
    L.push(`| ${name} | ${r.level ?? "–"} | ${outcomeText(r)} | ${r.solInPool ?? "not read"} | ${rem} |`);
  }
  return L.join("\n") + "\n";
}
