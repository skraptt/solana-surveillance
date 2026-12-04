"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { counts, severity, sortQueue, STATUS_LABEL, type Alert, type AlertStatus, type Severity } from "@/lib/alerts/model";
import { CASE_STATUS_LABEL } from "@/lib/alerts/cases";
import { caseActions, clearAlerts, openCaseFrom, setStatus, useAlerts } from "@/lib/alerts/store";
import { formatTime, shortAddress } from "@/lib/format";
import type { SignalId } from "@/lib/signals/types";

import { SignalCard } from "../SignalCard";
import { WalletGraph } from "../WalletGraph";

type Tab = AlertStatus | "all";
const TABS: Tab[] = ["new", "in_review", "monitoring", "escalated", "closed", "all"];
const TAB_LABEL: Record<Tab, string> = { ...STATUS_LABEL, all: "All" };

export const SEVERITY_STYLE: Record<Severity, { label: string; cls: string }> = {
  high: { label: "HIGH", cls: "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-300" },
  elevated: { label: "ELEVATED", cls: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  low: { label: "LOW", cls: "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300" },
};

const STATUS_STYLE: Record<AlertStatus, string> = {
  new: "text-sky-700 dark:text-sky-400",
  in_review: "text-amber-700 dark:text-amber-400",
  monitoring: "text-teal-700 dark:text-teal-400",
  escalated: "text-red-700 dark:text-red-400",
  closed: "text-zinc-500",
};

export function SeverityBadge({ score }: { score: number }) {
  const s = SEVERITY_STYLE[severity(score)];
  return <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${s.cls}`}>{s.label}</span>;
}

const tokenLabel = (a: Alert) => a.token.symbol ?? shortAddress(a.token.address);

function CloseForm({ count, onDone }: { count: number; onDone: (note: string) => void }) {
  const [note, setNote] = useState("");
  return (
    <form
      className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"
      onSubmit={(e) => {
        e.preventDefault();
        if (note.trim()) onDone(note.trim());
      }}
    >
      <label htmlFor="close-note" className="text-xs font-medium">
        Reason for closing {count > 1 ? `${count} alerts` : "this alert"} (kept with the alert: 2025/885 Art. 3(5))
      </label>
      <textarea
        id="close-note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={3}
        placeholder="e.g. No STOR: flat two-way flow from a known market-making wallet; no price impact in the window."
        className="rounded-md border border-zinc-300 bg-transparent p-2 text-sm dark:border-zinc-700"
      />
      <button type="submit" disabled={!note.trim()} className="self-start rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900">
        Close with this reason
      </button>
    </form>
  );
}

function StatusActions({ ids, current, onClosed }: { ids: string[]; current?: AlertStatus; onClosed?: () => void }) {
  const [closing, setClosing] = useState(false);
  const btn = "rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-semibold hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-900";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} disabled={ids.length === 0 || current === "in_review"} onClick={() => setStatus(ids, "in_review")}>
          Start review
        </button>
        <button type="button" className={btn} disabled={ids.length === 0 || current === "monitoring"} onClick={() => setStatus(ids, "monitoring")}>
          Monitor
        </button>
        <button type="button" className={btn} disabled={ids.length === 0} onClick={() => setClosing((c) => !c)}>
          {current === "closed" ? "Change reason…" : "Close with reason…"}
        </button>
        {current === "closed" ? (
          <button type="button" className={btn} onClick={() => setStatus(ids, "in_review")}>
            Reopen
          </button>
        ) : null}
      </div>
      {closing ? (
        <CloseForm
          count={ids.length}
          onDone={(note) => {
            setStatus(ids, "closed", note);
            setClosing(false);
            onClosed?.();
          }}
        />
      ) : null}
    </div>
  );
}

/** Open a new case from alerts, or add them to an open one. */
function CaseActions({ ids, onDone }: { ids: string[]; onDone?: () => void }) {
  const router = useRouter();
  const { cases } = useAlerts();
  const [error, setError] = useState<string | null>(null);
  const open = cases.filter((c) => c.status !== "closed");
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={ids.length === 0}
          onClick={() => {
            const r = openCaseFrom(ids);
            if (r.error) return setError(r.error);
            onDone?.();
            router.push(`/cases?case=${encodeURIComponent(r.caseId!)}`);
          }}
          className="rounded-md bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-600 disabled:opacity-40"
        >
          Open case
        </button>
        {open.length > 0 ? (
          <select
            aria-label="Add to an open case"
            value=""
            disabled={ids.length === 0}
            onChange={(e) => {
              const err = caseActions.add(e.target.value, ids);
              if (err) setError(err);
              else onDone?.();
            }}
            className="rounded-md border border-zinc-300 bg-transparent px-2 py-1 text-xs dark:border-zinc-700"
          >
            <option value="">Add to case…</option>
            {open.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ref}: {c.title.slice(0, 40)}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </div>
  );
}

function Detail({ alert }: { alert: Alert }) {
  const { cases } = useAlerts();
  const inCase = alert.caseId ? cases.find((c) => c.id === alert.caseId) : undefined;
  const [tab, setTab] = useState<"summary" | "evidence" | "history">("summary");
  const s = alert.signal;
  const graph = s.graph && s.graph.edges.length > 0 ? s.graph : null;
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">
            {s.title} · {tokenLabel(alert)}
          </h2>
          <p className="font-mono text-xs text-zinc-500">{alert.token.address}</p>
        </div>
        <SeverityBadge score={s.score} />
      </header>

      <nav className="flex gap-4 border-b border-zinc-200 text-sm dark:border-zinc-800">
        {(["summary", "evidence", "history"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 pb-2 capitalize ${tab === t ? "border-teal-600 font-semibold text-teal-700 dark:text-teal-400" : "border-transparent text-zinc-500"}`}
          >
            {t}
            {t === "evidence" ? ` (${s.evidence.length})` : ""}
          </button>
        ))}
      </nav>

      {tab === "summary" ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-6">{s.summary}</p>
          {graph ? <WalletGraph graph={graph} /> : null}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
            {[
              ["Status", STATUS_LABEL[alert.status]],
              ["Score / threshold", `${s.score.toFixed(2)} / ${s.threshold.toFixed(2)}`],
              ["Annex I indicators", s.annex.join(", ")],
              ["Raised in scans", String(alert.scans)],
              ["First raised", formatTime(alert.raisedAt)],
              ["Last seen", formatTime(alert.lastSeenAt)],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col">
                <dt className="text-xs text-zinc-500">{k}</dt>
                <dd className="font-mono text-xs tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-zinc-500">
            Data window: {s.dataWindow.description}
            {s.dataWindow.from && s.dataWindow.to ? ` (${formatTime(s.dataWindow.from)} to ${formatTime(s.dataWindow.to)})` : ""}
          </p>
          {inCase ? (
            <Link href={`/cases?case=${encodeURIComponent(inCase.id)}`} className="self-start rounded-md border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-800 dark:border-red-800 dark:text-red-300">
              In {inCase.ref} ({CASE_STATUS_LABEL[inCase.status]}): the case decides this alert →
            </Link>
          ) : (
            <>
              <StatusActions ids={[alert.id]} current={alert.status} />
              {alert.status !== "closed" ? <CaseActions ids={[alert.id]} /> : null}
            </>
          )}
          <Link href={`/token/${alert.token.address}`} className="self-start text-sm font-semibold text-teal-700 underline dark:text-teal-400">
            Open the full scan (re-scans now) →
          </Link>
        </div>
      ) : null}

      {tab === "evidence" ? (
        <div className="min-w-0 overflow-x-auto">
          <p className="mb-2 text-xs text-zinc-500">The signal as it stood when last seen ({formatTime(alert.lastSeenAt)}).</p>
          <SignalCard signal={s} mint={alert.token.address} />
        </div>
      ) : null}

      {tab === "history" ? (
        <ol className="flex flex-col gap-2 text-sm">
          {alert.history.map((h, i) => (
            <li key={i} className="flex flex-col border-l-2 border-zinc-200 pl-3 dark:border-zinc-800">
              <span className="font-mono text-xs text-zinc-500">{formatTime(h.at)}</span>
              <span>
                {h.kind === "raised" ? `Raised by a scan (score ${h.score?.toFixed(2)})` : null}
                {h.kind === "updated" ? `Raised again by a newer scan (score ${h.score?.toFixed(2)})` : null}
                {h.kind === "status" ? `${STATUS_LABEL[h.from!]} → ${STATUS_LABEL[h.to!]}` : null}
              </span>
              {h.note ? <span className="text-xs text-zinc-600 dark:text-zinc-400">Reason: {h.note}</span> : null}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

export function AlertWorkbench() {
  const { alerts } = useAlerts();
  const linked = useSearchParams().get("alert");
  const [tab, setTab] = useState<Tab>(linked ? "all" : "new");
  const [signalFilter, setSignalFilter] = useState<SignalId | "">("");
  const [tokenFilter, setTokenFilter] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // /alerts?alert=<id> opens that alert (links from cases).
  const [activeId, setActiveId] = useState<string | null>(linked);

  const c = counts(alerts);
  const signalOptions = useMemo(() => [...new Map(alerts.map((a) => [a.signalId, a.signal.title])).entries()], [alerts]);
  const tokenOptions = useMemo(() => [...new Map(alerts.map((a) => [a.token.address, tokenLabel(a)])).entries()], [alerts]);
  const rows = useMemo(
    () =>
      sortQueue(alerts).filter(
        (a) => (tab === "all" || a.status === tab) && (!signalFilter || a.signalId === signalFilter) && (!tokenFilter || a.token.address === tokenFilter),
      ),
    [alerts, tab, signalFilter, tokenFilter],
  );
  const active = alerts.find((a) => a.id === activeId) ?? null;
  const picked = [...selected].filter((id) => rows.some((r) => r.id === id));

  if (alerts.length === 0) {
    return (
      <section className="flex flex-col gap-3 rounded-xl border border-dashed border-zinc-300 p-8 dark:border-zinc-700">
        <h2 className="font-semibold">No alerts yet</h2>
        <p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
          Alerts come from scans you run in this browser: every raised signal with evidence becomes an alert here. Scan a token, or use the
          screener&apos;s one-click scans.
        </p>
        <div className="flex gap-2">
          <Link href="/screen" className="rounded-md bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white">
            Open the screener
          </Link>
          <Link href="/token" className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-semibold dark:border-zinc-700">
            Scan a token
          </Link>
        </div>
      </section>
    );
  }

  const select = "rounded-full border border-zinc-300 bg-transparent px-3 py-1 text-xs dark:border-zinc-700";
  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <nav className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-full px-3 py-1 text-sm ${tab === t ? "border border-teal-600 bg-teal-50 font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-300" : "text-zinc-500"}`}
            >
              {TAB_LABEL[t]} {c[t]}
            </button>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Filter by signal" className={select} value={signalFilter} onChange={(e) => setSignalFilter(e.target.value as SignalId | "")}>
            <option value="">All signals</option>
            {signalOptions.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
          <select aria-label="Filter by token" className={select} value={tokenFilter} onChange={(e) => setTokenFilter(e.target.value)}>
            <option value="">All tokens</option>
            {tokenOptions.map(([addr, label]) => (
              <option key={addr} value={addr}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {picked.length > 0 ? (
          <div className="rounded-lg bg-slate-900 p-3 text-white">
            <p className="mb-2 text-xs font-semibold">{picked.length} selected</p>
            <div className="[&_button]:border-slate-600 [&_button]:text-white [&_button:hover]:bg-slate-800 [&_label]:text-slate-200 [&_textarea]:border-slate-600">
              <StatusActions ids={picked} onClosed={() => setSelected(new Set())} />
              <div className="mt-2">
                <CaseActions ids={picked} onDone={() => setSelected(new Set())} />
              </div>
              {picked.some((id) => alerts.find((a) => a.id === id)?.caseId) ? (
                <p className="mt-1 text-[11px] text-slate-300">Alerts already in a case are left as they are.</p>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
                <th className="py-1.5 pr-2">
                  <input
                    type="checkbox"
                    aria-label="Select all shown"
                    checked={rows.length > 0 && rows.every((r) => selected.has(r.id))}
                    onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                  />
                </th>
                <th className="py-1.5 pr-3 font-medium">Severity</th>
                <th className="py-1.5 pr-3 font-medium">Signal</th>
                <th className="py-1.5 pr-3 font-medium">Token</th>
                <th className="py-1.5 pr-3 text-right font-medium">Score</th>
                <th className="py-1.5 pr-3 font-medium">Last seen</th>
                <th className="py-1.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr
                  key={a.id}
                  onClick={() => setActiveId(a.id)}
                  className={`cursor-pointer border-b border-zinc-100 last:border-0 dark:border-zinc-900 ${a.id === activeId ? "bg-teal-50 dark:bg-teal-950/40" : "hover:bg-zinc-50 dark:hover:bg-zinc-900"}`}
                >
                  <td className="py-2 pr-2" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${a.signal.title} on ${tokenLabel(a)}`}
                      checked={selected.has(a.id)}
                      onChange={(e) => {
                        const next = new Set(selected);
                        if (e.target.checked) next.add(a.id);
                        else next.delete(a.id);
                        setSelected(next);
                      }}
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <SeverityBadge score={a.signal.score} />
                  </td>
                  <td className="py-2 pr-3">
                    {a.signal.title}
                    <span className="ml-1 font-mono text-[10px] text-zinc-500">{a.signal.annex.join(" ")}</span>
                  </td>
                  <td className="py-2 pr-3">
                    <span className="font-medium">{tokenLabel(a)}</span>{" "}
                    <span className="font-mono text-xs text-zinc-500" title={a.token.address}>
                      {shortAddress(a.token.address)}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{a.signal.score.toFixed(2)}</td>
                  <td className="py-2 pr-3 font-mono text-xs whitespace-nowrap text-zinc-500">{formatTime(a.lastSeenAt).slice(5, 16)}</td>
                  <td className={`py-2 text-xs font-semibold whitespace-nowrap ${STATUS_STYLE[a.status]}`}>{STATUS_LABEL[a.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 ? <p className="py-4 text-sm text-zinc-500">No alerts in this view.</p> : null}
        </div>
        <p className="text-xs text-zinc-500 italic">Select alerts with the checkboxes for bulk actions, or click a row to open it.</p>
      </section>

      <div className="min-w-0 xl:sticky xl:top-20">
        {active ? (
          <Detail key={active.id} alert={active} />
        ) : (
          <section className="rounded-xl border border-dashed border-zinc-300 p-6 text-sm text-zinc-500 dark:border-zinc-700">Select an alert to see its summary, evidence and history.</section>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 xl:col-span-2">
        <span>
          Stored only in this browser (localStorage); nothing is sent to a server. The queue holds the scans you ran: it is not continuous
          monitoring of the market.
        </span>
        <button
          type="button"
          className="underline"
          onClick={() => {
            if (window.confirm(`Delete all ${alerts.length} alerts, every case and all notes from this browser? This cannot be undone.`)) clearAlerts();
          }}
        >
          Clear alerts and cases
        </button>
      </footer>
    </div>
  );
}
