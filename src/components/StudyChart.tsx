"use client";

import { useState } from "react";

// Paired horizontal bars: share of tokens on which each signal was raised, per cohort.
// Colours: reference palette slots 1 (blue) and 2 (orange), light and dark steps, validated with the
// dataviz palette checker against #ffffff and #0a0a0a. Orange is below 3:1 on white, so every bar
// carries a visible value label and the page has a table view.
const SERIES = [
  { bar: "bg-[#257de0] dark:bg-[#338ced]" },
  { bar: "bg-[#f47230] dark:bg-[#e76624]" },
];

export interface StudyChartRow {
  id: string;
  title: string;
  /** ci: 95% Wilson interval as fractions, drawn as a whisker over the bar. */
  rates: { cohort: string; label: string; raised: number; computed: number; ci: { lo: number; hi: number } | null }[];
}

const pct = (raised: number, computed: number) => (computed === 0 ? null : Math.round((raised / computed) * 100));

export function StudyChart({ rows, cohorts }: { rows: StudyChartRow[]; cohorts: { id: string; label: string }[] }) {
  const [hover, setHover] = useState<{ row: string; cohort: string } | null>(null);

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="flex flex-wrap items-center gap-4 text-xs text-zinc-600 dark:text-zinc-400">
        {cohorts.map((c, i) => (
          <span key={c.id} className="flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 rounded-sm ${SERIES[i % SERIES.length].bar}`} aria-hidden />
            {c.label}
          </span>
        ))}
        <span className="text-zinc-500">Share of tokens where the signal had data and was raised. Whiskers: 95% interval</span>
      </figcaption>

      <div className="flex flex-col gap-4">
        {rows.map((r) => (
          <div key={r.id} className="grid grid-cols-1 gap-1.5 sm:grid-cols-[14rem_1fr] sm:items-center sm:gap-4">
            <span className="text-sm font-medium">{r.title}</span>
            <div className="flex flex-col gap-0.5">
              {r.rates.map((x, i) => {
                const p = pct(x.raised, x.computed);
                const active = hover?.row === r.id && hover.cohort === x.cohort;
                const ci = x.ci ? `${Math.round(x.ci.lo * 100)}–${Math.round(x.ci.hi * 100)}%` : null;
                const text =
                  p === null
                    ? `${x.label}: no data`
                    : `${x.label}: raised on ${x.raised} of ${x.computed} tokens with data (${p}%, 95% interval ${ci})`;
                return (
                  <div
                    key={x.cohort}
                    tabIndex={0}
                    aria-label={text}
                    onMouseEnter={() => setHover({ row: r.id, cohort: x.cohort })}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover({ row: r.id, cohort: x.cohort })}
                    onBlur={() => setHover(null)}
                    className={`relative flex h-6 items-center gap-2 rounded-sm outline-none ${active ? "bg-zinc-100 dark:bg-zinc-900" : ""}`}
                  >
                    <div className="relative h-3.5 flex-1">
                      {/* gridlines at 0, 50 and 100% */}
                      {[0, 50, 100].map((g) => (
                        <span key={g} className="absolute top-[-3px] bottom-[-3px] w-px bg-zinc-200 dark:bg-zinc-800" style={{ left: `${g}%` }} aria-hidden />
                      ))}
                      {p !== null && p > 0 ? (
                        <span className={`absolute inset-y-0 left-0 rounded-r-[4px] ${SERIES[i % SERIES.length].bar}`} style={{ width: `${p}%` }} aria-hidden />
                      ) : null}
                      {x.ci ? (
                        <span
                          className="absolute top-1/2 h-2 -translate-y-1/2 border-x border-zinc-700 dark:border-zinc-300"
                          style={{ left: `${x.ci.lo * 100}%`, width: `${(x.ci.hi - x.ci.lo) * 100}%` }}
                          aria-hidden
                        >
                          <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-zinc-700 dark:bg-zinc-300" />
                        </span>
                      ) : null}
                    </div>
                    <span className="w-24 shrink-0 text-right font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                      {p === null ? "no data" : `${x.raised}/${x.computed} · ${p}%`}
                    </span>
                    {active ? (
                      <span role="tooltip" className="absolute -top-7 left-0 z-10 rounded-md bg-zinc-900 px-2 py-1 text-xs whitespace-nowrap text-white shadow dark:bg-zinc-100 dark:text-zinc-900">
                        {text}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <div className="hidden grid-cols-[14rem_1fr] gap-4 sm:grid" aria-hidden>
          <span />
          <div className="flex items-center gap-2">
            <div className="relative h-4 flex-1 text-[10px] text-zinc-500">
              <span className="absolute left-0">0%</span>
              <span className="absolute left-1/2 -translate-x-1/2">50%</span>
              <span className="absolute right-0">100%</span>
            </div>
            <span className="w-24 shrink-0" />
          </div>
        </div>
      </div>
    </figure>
  );
}
