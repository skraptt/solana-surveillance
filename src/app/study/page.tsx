import type { Metadata } from "next";
import Link from "next/link";

import { CoinGeckoAttribution } from "@/components/links";
import { StudyChart } from "@/components/StudyChart";
import { StudyFollowUp } from "@/components/StudyFollowUp";
import { buildFollowUp, type FollowUpRun } from "@/lib/calibration/followup";
import { buildStudy, bySeparation, headlineSeparated, rate, wilson } from "@/lib/calibration/study";
import type { CalRun } from "@/lib/calibration/summary";
import { formatUsd } from "@/lib/format";
import { WEIGHTS, type RiskLevel } from "@/lib/scan/overall";
import { SIGNAL_META } from "@/lib/scan/signals";

import followUpRun from "../../../docs/calibration/followup.json";
import run from "../../../docs/calibration/results.json";

// A data story built from one recorded calibration run (npm run calibrate) and one recorded follow-up of
// the same tokens (npm run followup). Nothing here is fetched at request time and nothing is typed in by
// hand: every number is computed from results.json and followup.json.

const study = buildStudy(run as unknown as CalRun);
const followUp = buildFollowUp(run as unknown as CalRun, followUpRun as FollowUpRun);
const [established, longTail] = study.cohorts;
const utc = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
const pct = (c: { raised: number; computed: number }) => {
  const r = rate(c);
  return r === null ? "no data" : `${Math.round(r * 100)}%`;
};
const interval = (k: number, n: number) => {
  const w = wilson(k, n);
  return w ? `${Math.round(w.lo * 100)}–${Math.round(w.hi * 100)}%` : "no data";
};

export const metadata: Metadata = {
  title: "Study: wash-trading risk signals in the Solana long tail",
  description: `${longTail.flagged} of ${longTail.scanned} long-tail Solana tokens on the screener reached Elevated or High risk signals, against ${established.flagged} of ${established.scanned} established tokens. Snapshot ${utc(study.startedAt)} UTC.`,
};

const LEVEL: Record<RiskLevel, { label: string; cls: string }> = {
  high: { label: "High", cls: "text-red-700 dark:text-red-400" },
  elevated: { label: "Elevated", cls: "text-amber-700 dark:text-amber-400" },
  low: { label: "Low", cls: "text-emerald-700 dark:text-emerald-400" },
  unavailable: { label: "Not enough data", cls: "text-zinc-500" },
};

const SHORT: Record<string, string> = {
  "self-trading": "self-trading",
  "uniform-sizes": "repeated sizes",
  "volume-liquidity": "volume/liquidity",
  pump: "run-up",
  holders: "holders",
  "wallet-cluster": "linked wallets",
};

export default function StudyPage() {
  const separation = bySeparation(study);
  const separating = separation.filter((s) => s.gap > 0).slice(0, 3);
  const notSeparating = separation.filter((s) => s.gap <= 0);
  const rowsOf = (id: string) => study.signals.find((s) => s.id === id)!.rates;
  const labelOf = Object.fromEntries(study.cohorts.map((c) => [c.id, c.label]));
  const separated = headlineSeparated(study);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-3">
        <span className="text-xs font-semibold tracking-wide text-teal-700 uppercase dark:text-teal-400">
          Study · snapshot {utc(study.startedAt)}–{study.finishedAt.slice(11, 16)} UTC
        </span>
        <h1 className="text-3xl font-semibold tracking-tight">How common are wash-trading patterns in the Solana long tail?</h1>
        <p className="max-w-3xl text-zinc-600 dark:text-zinc-400">
          We ran the app&apos;s own scan on {established.scanned} established Solana tokens and on the first {longTail.scanned} tokens the screener
          lists among the most traded long-tail pools, then counted how often each risk signal was raised. Same thresholds as every scan in the
          app.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        {study.cohorts.map((c) => (
          <div key={c.id} className="flex flex-col gap-1 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
            <span className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">{c.label}</span>
            <span className="text-4xl font-semibold tabular-nums">
              {c.flagged} <span className="text-2xl text-zinc-500">of {c.scanned}</span>
            </span>
            <span className="text-sm text-zinc-700 dark:text-zinc-300">
              tokens reached Elevated or High risk signals{c.high > 0 ? ` (${c.high} High)` : ""}
            </span>
            <span className="text-xs text-zinc-600 dark:text-zinc-400">
              {Math.round((c.flagged / c.scanned) * 100)}%, 95% interval {interval(c.flagged, c.scanned)}
            </span>
            <span className="text-xs text-zinc-500">{c.selection}</span>
          </div>
        ))}
      </section>

      <StudyFollowUp f={followUp} />

      <section className="flex flex-col gap-3 rounded-xl bg-zinc-50 p-5 dark:bg-zinc-900">
        <h2 className="font-semibold">What the numbers say</h2>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
          {separated !== null ? (
            <li>
              <strong>
                {separated ? "The gap is larger than the sample size explains." : "The sample is too small to separate the groups."}
              </strong>{" "}
              {study.cohorts.map((c) => `${c.label}: ${c.flagged} of ${c.scanned} (95% interval ${interval(c.flagged, c.scanned)})`).join("; ")}.{" "}
              {separated
                ? "The intervals do not overlap. That says the difference is not chance; it does not say why. The two groups were picked differently, so a selection effect is part of the gap."
                : "The intervals overlap, so the difference could be chance."}
            </li>
          ) : null}
          <li>
            <strong>The trading-pattern signals separate the two groups.</strong>{" "}
            {separating.map((s, i) => {
              const [a, b] = rowsOf(s.id);
              return (
                <span key={s.id}>
                  {SIGNAL_META[s.id].title}: {pct(a)} of {labelOf[a.cohort].toLowerCase()} vs {pct(b)} of {labelOf[b.cohort].toLowerCase()} tokens
                  {i < separating.length - 1 ? "; " : "."}
                </span>
              );
            })}
          </li>
          {notSeparating.map((s) => {
            const [a, b] = rowsOf(s.id);
            return (
              <li key={s.id}>
                <strong>{SIGNAL_META[s.id].title} does not separate them</strong> ({a.raised} of {a.computed} vs {b.raised} of {b.computed}). It
                carries {Math.round(WEIGHTS[s.id] * 100)}% of the overall score
                {WEIGHTS[s.id] === Math.min(...Object.values(WEIGHTS)) ? ", the lowest weight" : ""}.
              </li>
            );
          })}
          <li>
            <strong>Volume far above liquidity is partly built in:</strong> the screener picks pools by 24h volume, so high turnover is expected
            there. It ranks tokens; it does not establish anything on its own.
          </li>
          <li>
            <strong>These are raise rates, not detection rates.</strong> Nobody has labelled these tokens as manipulated or clean. Established
            tokens are the closest thing to a false-positive check; long-tail raises are patterns worth a closer look, not findings. MAR Annex I
            says its indicators &quot;shall not necessarily be deemed, in themselves, to constitute market manipulation&quot;.
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-semibold">Raise rate per signal</h2>
        <StudyChart
          rows={study.signals.map((s) => ({
            id: s.id,
            title: SIGNAL_META[s.id].title,
            rates: s.rates.map((r) => ({ ...r, label: labelOf[r.cohort], ci: wilson(r.raised, r.computed) })),
          }))}
          cohorts={study.cohorts.map((c) => ({ id: c.id, label: c.label }))}
        />
        <details className="text-sm">
          <summary className="cursor-pointer text-zinc-600 select-none dark:text-zinc-400">Show as a table</summary>
          <table className="mt-2 w-full text-left">
            <thead className="text-xs text-zinc-500">
              <tr>
                <th className="py-1.5 pr-3 font-medium">Signal</th>
                {study.cohorts.map((c) => (
                  <th key={c.id} className="py-1.5 pr-3 text-right font-medium">
                    {c.label}: raised / with data (%, 95% interval)
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {study.signals.map((s) => (
                <tr key={s.id} className="border-t border-zinc-100 dark:border-zinc-900">
                  <td className="py-1.5 pr-3">{SIGNAL_META[s.id].title}</td>
                  {s.rates.map((r) => (
                    <td key={r.cohort} className="py-1.5 pr-3 text-right font-mono tabular-nums">
                      {r.raised} / {r.computed} ({pct(r)}, {interval(r.raised, r.computed)})
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <p className="text-xs text-zinc-500">
          Linked wallets is left out: it traces wallets on the Solana RPC per token, so the overall level here is the weighted mean of the five
          CoinGecko-based signals.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Every token in the run</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Levels are as scanned on {utc(study.startedAt)} UTC. &quot;Scan now&quot; runs a fresh scan on today&apos;s data, which will differ.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-zinc-500">
              <tr>
                <th className="py-1.5 pr-3 font-medium">Group</th>
                <th className="py-1.5 pr-3 font-medium">Token</th>
                <th className="py-1.5 pr-3 text-right font-medium">FDV at scan</th>
                <th className="py-1.5 pr-3 font-medium">Level</th>
                <th className="py-1.5 pr-3 font-medium">Signals raised</th>
                <th className="py-1.5 font-medium" />
              </tr>
            </thead>
            <tbody>
              {study.tokens.map((t) => (
                <tr key={t.address} className="border-t border-zinc-100 dark:border-zinc-900">
                  <td className="py-1.5 pr-3 text-xs text-zinc-500">{labelOf[t.cohort]}</td>
                  <td className="py-1.5 pr-3">
                    <span className="font-medium">{t.symbol}</span>{" "}
                    <span className="font-mono text-xs text-zinc-500">
                      {t.address.slice(0, 4)}…{t.address.slice(-4)}
                    </span>
                  </td>
                  <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{formatUsd(t.fdvUsd)}</td>
                  <td className={`py-1.5 pr-3 font-medium ${t.level ? LEVEL[t.level].cls : "text-zinc-500"}`}>
                    {t.error ? "scan failed" : t.level ? LEVEL[t.level].label : "–"}
                    {t.score !== null ? <span className="ml-1 font-mono text-xs text-zinc-500">{Math.round(t.score * 100)}</span> : null}
                  </td>
                  <td className="py-1.5 pr-3 text-xs">{t.raised.length ? t.raised.map((id) => SHORT[id]).join(", ") : "none"}</td>
                  <td className="py-1.5 text-right text-xs whitespace-nowrap">
                    <Link className="text-teal-700 underline dark:text-teal-400" href={`/token/${t.address}`}>
                      Scan now →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-2 text-xs text-zinc-500">
        <p>
          <strong className="text-zinc-700 dark:text-zinc-300">Method.</strong> {study.tokens.length} tokens scanned with the app&apos;s pipeline
          in {study.apiRequests} CoinGecko requests by <span className="font-mono">npm run calibrate</span>. The established group was chosen
          before the run; the long-tail group is read live from CoinGecko&apos;s megafilter (most traded in 24 h, FDV under $50M, excluding SOL,
          USDC and USDT). Each signal reads its own window, often the latest trades of the last 24 hours, so a rerun on another day gives
          other numbers. Since 2026-12-26 a scan also checks on chain whether a pool is empty and leaves empty pools out of the volume and
          liquidity signal; this run did not. Full results:{" "}
          <a
            className="underline"
            href="https://github.com/skraptt/solana-surveillance/blob/main/docs/calibration/README.md"
            target="_blank"
            rel="noopener noreferrer"
          >
            docs/calibration
          </a>
          .
        </p>
        <CoinGeckoAttribution />
      </section>
    </main>
  );
}
