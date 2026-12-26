"use client";

import Link from "next/link";
import { useState } from "react";

import { formatNumber, formatPct, formatUsdAmount, shortAddress, solscanAccount } from "@/lib/format";
import { recordScan } from "@/lib/alerts/store";
import { overallRisk, type RiskLevel } from "@/lib/scan/overall";
import { SCREEN, type ScreenFlag, type ScreenRow } from "@/lib/screen/screen";
import type { Signal } from "@/lib/signals/types";

const FLAG_LABEL: Record<ScreenFlag, string> = {
  turnover: `Turnover ≥ ${SCREEN.turnover}x`,
  repetition: `≥ ${SCREEN.tradesPerTrader} trades per trader`,
  "run-up": `24h price ≥ +${SCREEN.priceChangePct}%`,
};

const LEVEL: Record<RiskLevel, { label: string; cls: string }> = {
  high: { label: "High", cls: "bg-red-600 text-white" },
  elevated: { label: "Elevated", cls: "bg-amber-500 text-black" },
  low: { label: "Low", cls: "bg-emerald-600 text-white" },
  unavailable: { label: "n/a", cls: "bg-zinc-500 text-white" },
};

/** Tokens scanned by one click. Each full scan costs up to ~13 CoinGecko credits. */
export const AUTO_SCAN_COUNT = 3;

type ScanState = { state: "running" } | { state: "done"; level: RiskLevel; score: number; raised: number; counted: number } | { state: "error"; message: string };

function Hot({ on, children }: { on: boolean; children: React.ReactNode }) {
  return <span className={on ? "font-semibold text-red-700 dark:text-red-400" : ""}>{children}</span>;
}

export function ScreenTable({ rows }: { rows: ScreenRow[] }) {
  const [scans, setScans] = useState<Record<string, ScanState>>({});
  const [running, setRunning] = useState(false);
  const targets = rows.filter((r) => r.flags.length > 0).slice(0, AUTO_SCAN_COUNT);

  async function autoScan() {
    setRunning(true);
    // One at a time: keeps the CoinGecko rate limit and the server cache happy.
    for (const r of targets) {
      setScans((s) => ({ ...s, [r.token.address]: { state: "running" } }));
      try {
        const res = await fetch(`/api/scan/${r.token.address}`);
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
        const signals = body.report.signals as Signal[];
        recordScan({ address: r.token.address, symbol: body.report.token.symbol ?? r.token.symbol, name: body.report.token.name ?? r.token.name }, signals);
        const o = overallRisk(signals, body.report.pool?.onChain.status === "empty");
        setScans((s) => ({ ...s, [r.token.address]: { state: "done", level: o.level, score: o.score, raised: o.triggered.length, counted: o.counted } }));
      } catch (e) {
        setScans((s) => ({ ...s, [r.token.address]: { state: "error", message: (e as Error).message } }));
      }
    }
    setRunning(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={autoScan}
          disabled={running || targets.length === 0}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {running ? "Scanning…" : `Run full scans on the top ${targets.length} flagged tokens`}
        </button>
        <span className="text-xs text-zinc-500">
          Runs the five CoinGecko-based signals for each, one after another (up to ~13 credits per token). Wallet links are not part of this
          score; open a token for them.
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
              <th className="py-1.5 pr-3 font-medium">Token</th>
              <th className="py-1.5 pr-3 font-medium">Screening flags</th>
              <th className="py-1.5 pr-3 text-right font-medium">Liquidity (USD)</th>
              <th className="py-1.5 pr-3 text-right font-medium">24h volume (USD)</th>
              <th className="py-1.5 pr-3 text-right font-medium">Turnover</th>
              <th className="py-1.5 pr-3 text-right font-medium">Trades / traders (24h)</th>
              <th className="py-1.5 pr-3 text-right font-medium">24h price</th>
              <th className="py-1.5 pr-3 text-right font-medium">Pool age</th>
              <th className="py-1.5 font-medium">Full scan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const scan = scans[r.token.address];
              return (
                <tr key={r.token.address} className="border-b border-zinc-100 align-top last:border-0 dark:border-zinc-900">
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2">
                      {r.token.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.token.imageUrl} alt="" width={20} height={20} className="rounded-full" />
                      ) : (
                        <span className="inline-block h-5 w-5 rounded-full bg-zinc-200 dark:bg-zinc-800" />
                      )}
                      <span className="font-medium">{r.token.symbol ?? "?"}</span>
                      <span className="font-mono text-xs text-zinc-500" title={r.token.address}>
                        {shortAddress(r.token.address)}
                      </span>
                    </div>
                    <a className="font-mono text-xs text-zinc-500 underline" href={solscanAccount(r.pool.address)} target="_blank" rel="noopener noreferrer" title={r.pool.address}>
                      {r.pool.name} · {r.pool.dex ?? "?"} · {shortAddress(r.pool.address)}
                    </a>
                    {r.poolsInResults > 1 ? <p className="text-xs text-zinc-500">{r.poolsInResults} pools in results; most traded shown</p> : null}
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex flex-wrap gap-1">
                      {r.flags.length === 0 ? <span className="text-xs text-zinc-400">none</span> : null}
                      {r.flags.map((f) => (
                        <span key={f} className="rounded bg-red-100 px-1.5 py-0.5 text-[11px] whitespace-nowrap text-red-800 dark:bg-red-950 dark:text-red-300">
                          {FLAG_LABEL[f]}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">
                    {r.empty ? (
                      <span className="font-semibold text-red-700 dark:text-red-400" title={`The pool holds ${r.empty.amount} ${r.empty.unit} on chain. CoinGecko lists ${formatUsdAmount(r.reserveUsd)}.`}>
                        almost none
                      </span>
                    ) : (
                      formatUsdAmount(r.reserveUsd)
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{formatUsdAmount(r.volume24hUsd)}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">
                    <Hot on={r.flags.includes("turnover")}>{r.turnover !== null ? `${formatNumber(r.turnover, { decimals: 1 })}x` : "n/a"}</Hot>
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">
                    {r.trades24h.toLocaleString("en-US")} / {r.traders24h.toLocaleString("en-US")}
                    <br />
                    <Hot on={r.flags.includes("repetition")}>{r.tradesPerTrader !== null ? `${formatNumber(r.tradesPerTrader, { decimals: 1 })} each` : "n/a"}</Hot>
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">
                    <Hot on={r.flags.includes("run-up")}>{r.priceChange24hPct !== null ? formatPct(r.priceChange24hPct) : "n/a"}</Hot>
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{r.poolAgeHours === null ? "n/a" : r.poolAgeHours < 48 ? `${r.poolAgeHours} h` : `${Math.round(r.poolAgeHours / 24)} d`}</td>
                  <td className="py-2">
                    <div className="flex flex-col items-start gap-1">
                      {scan?.state === "running" ? <span className="animate-pulse text-xs text-zinc-500">scanning…</span> : null}
                      {scan?.state === "done" ? (
                        <span className={`rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${LEVEL[scan.level].cls}`}>
                          {LEVEL[scan.level].label}
                          {scan.level !== "unavailable" ? ` ${Math.round(scan.score * 100)}/100` : ""} · {scan.raised}/{scan.counted} raised
                        </span>
                      ) : null}
                      {scan?.state === "error" ? <span className="text-xs text-red-700">{scan.message}</span> : null}
                      <Link href={`/token/${r.token.address}`} className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900">
                        Open scan
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
