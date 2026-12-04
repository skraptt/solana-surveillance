import type { ReactNode } from "react";

import { formatTime, formatValue } from "@/lib/format";
import type { AvailableSignal, EvidenceColumn, Signal, Value } from "@/lib/signals/types";

import { AddressLink, CoinGeckoAttribution, TxLink } from "./links";
import { OnchainCheck } from "./OnchainCheck";

function Cell({ value, unit }: { value: Value; unit: EvidenceColumn["unit"] }): ReactNode {
  if (value === null || value === undefined || value === "") return <span className="text-zinc-400">n/a</span>;
  if (unit === "address" && typeof value === "string") return <AddressLink address={value} />;
  if (unit === "tx" && typeof value === "string") return <TxLink signature={value} />;
  if (unit === "txs" && Array.isArray(value)) {
    return (
      <span className="flex flex-wrap gap-x-2">
        {value.map((s) => (
          <TxLink key={s} signature={s} />
        ))}
      </span>
    );
  }
  return formatValue(value, unit);
}

function ScoreBar({ score, threshold, raised }: { score: number; threshold: number; raised: boolean }) {
  return (
    <div className="flex items-center gap-3" aria-label={`Score ${Math.round(score * 100)} of 100, threshold ${Math.round(threshold * 100)}`}>
      <div className="relative h-2 flex-1 rounded-full bg-zinc-200 dark:bg-zinc-800">
        <div
          className={`h-2 rounded-full ${raised ? "bg-red-600" : "bg-zinc-500"}`}
          style={{ width: `${Math.max(2, Math.min(100, score * 100))}%` }}
        />
        <div className="absolute -top-1 h-4 w-0.5 bg-zinc-900 dark:bg-zinc-100" style={{ left: `${threshold * 100}%` }} title="Threshold" />
      </div>
      <span className="w-24 text-right font-mono text-sm tabular-nums">
        {Math.round(score * 100)}
        <span className="text-zinc-500">/100</span>
      </span>
    </div>
  );
}

function StatusPill({ signal }: { signal: Signal }) {
  if (signal.status === "unavailable")
    return <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">Unavailable</span>;
  if (signal.triggered)
    return <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800 dark:bg-red-950 dark:text-red-300">Signal raised</span>;
  return <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">Below threshold</span>;
}

function Evidence({ signal }: { signal: AvailableSignal }) {
  if (signal.evidence.length === 0) return <p className="text-sm text-zinc-500">No records met this signal&apos;s criteria.</p>;
  return (
    <details className="group" open={signal.triggered}>
      <summary className="cursor-pointer text-sm font-medium select-none">
        Evidence <span className="text-zinc-500">({signal.evidence.length} {signal.evidence.length === 1 ? "record" : "records"})</span>
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
              {signal.evidenceColumns.map((c) => (
                <th key={c.key} className="py-1.5 pr-3 font-medium whitespace-nowrap">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {signal.evidence.map((row, i) => (
              <tr key={i} className="border-b border-zinc-100 last:border-0 dark:border-zinc-900">
                {signal.evidenceColumns.map((c) => (
                  <td key={c.key} className={`py-1.5 pr-3 align-top ${c.unit === "text" ? "" : "whitespace-nowrap tabular-nums"}`}>
                    <Cell value={row[c.key]} unit={c.unit} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function groupSources(sources: Signal["sources"]) {
  const m = new Map<string, { label: string; requests: number; fetchedAt: string }>();
  for (const s of sources) {
    const g = m.get(s.label);
    if (g) g.requests++;
    else m.set(s.label, { label: s.label, requests: 1, fetchedAt: s.fetchedAt });
  }
  return [...m.values()];
}

export function SignalCard({ signal, extra, className = "", mint }: { signal: Signal; extra?: ReactNode; className?: string; mint?: string }) {
  const fromCoinGecko = signal.sources.some((s) => s.url.includes("coingecko.com"));
  return (
    <section
      id={`signal-${signal.id}`}
      className={`flex flex-col gap-4 rounded-xl border p-5 ${className} ${
        signal.status === "ok" && signal.triggered ? "border-red-300 dark:border-red-900" : "border-zinc-200 dark:border-zinc-800"
      }`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold">{signal.title}</h3>
          {signal.annex.map((a) => (
            <span key={a} className="rounded border border-zinc-300 px-1.5 py-0.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-700 dark:text-zinc-400" title={`MAR Annex I indicator ${a}`}>
              Annex I {a}
            </span>
          ))}
        </div>
        <StatusPill signal={signal} />
      </header>

      {signal.status === "unavailable" ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{signal.reason}</p>
      ) : (
        <>
          <ScoreBar score={signal.score} threshold={signal.threshold} raised={signal.triggered} />
          <p className="text-sm leading-6">{signal.summary}</p>

          <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {signal.metrics.map((m) => (
              <div key={m.label} className="flex justify-between gap-3 border-b border-zinc-100 py-1 dark:border-zinc-900">
                <dt className="text-zinc-600 dark:text-zinc-400">{m.label}</dt>
                <dd className="text-right font-mono tabular-nums">{formatValue(m.value, m.unit)}</dd>
              </div>
            ))}
          </dl>

          {extra}
          <Evidence signal={signal} />
          {mint && signal.transactions && signal.transactions.length > 0 ? <OnchainCheck records={signal.transactions} mint={mint} /> : null}

          <p className="text-xs text-zinc-500">
            Data window: {signal.dataWindow.description}
            {signal.dataWindow.from && signal.dataWindow.to ? ` (${formatTime(signal.dataWindow.from)} to ${formatTime(signal.dataWindow.to)})` : ""}
            {signal.dataWindow.truncated ? " · more data existed than was fetched" : ""}
          </p>
        </>
      )}

      {signal.limitations.length > 0 && (
        <div className="rounded-lg bg-zinc-50 p-3 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
          <p className="mb-1 font-medium text-zinc-700 dark:text-zinc-300">What this cannot show</p>
          <ul className="list-disc space-y-0.5 pl-4">
            {signal.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      )}

      {(signal.sources.length > 0 || fromCoinGecko) && (
        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
          <span className="flex flex-wrap gap-x-3">
            {groupSources(signal.sources).map((g) => (
              <span key={g.label} title={`Fetched ${formatTime(g.fetchedAt)}`}>
                {g.label}
                {g.requests > 1 ? ` (${g.requests} requests)` : ""}
              </span>
            ))}
          </span>
          {fromCoinGecko && <CoinGeckoAttribution />}
        </footer>
      )}
    </section>
  );
}
