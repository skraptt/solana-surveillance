"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { CASE_STATUS_LABEL, DECISION_LABEL, type Case, type CaseDecision, type CaseStatus } from "@/lib/alerts/cases";
import { STATUS_LABEL } from "@/lib/alerts/model";
import { caseActions, useAlerts } from "@/lib/alerts/store";
import { formatTime, shortAddress } from "@/lib/format";

import { SeverityBadge } from "./AlertWorkbench";

const STAGES: CaseStatus[] = ["investigating", "escalated", "closed"];

const STATUS_PILL: Record<CaseStatus, string> = {
  investigating: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300",
  escalated: "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-300",
  closed: "border-zinc-300 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300",
};

const btn = "rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-900";
const field = "rounded-md border border-zinc-300 bg-transparent p-2 text-sm dark:border-zinc-700";

function Lifecycle({ c }: { c: Case }) {
  const at = STAGES.indexOf(c.status);
  return (
    <ol className="flex flex-wrap items-center gap-1.5 text-xs" aria-label="Case lifecycle">
      {STAGES.map((st, i) => (
        <li key={st} className="flex items-center gap-1.5">
          <span
            aria-current={i === at ? "step" : undefined}
            className={`rounded-full border px-2.5 py-0.5 ${i === at ? `${STATUS_PILL[st]} font-semibold` : i < at ? "border-zinc-300 text-zinc-500 dark:border-zinc-700" : "border-dashed border-zinc-300 text-zinc-400 dark:border-zinc-700"}`}
          >
            {st === "closed" && c.decision ? `Closed: ${DECISION_LABEL[c.decision]}` : CASE_STATUS_LABEL[st]}
          </span>
          {i < STAGES.length - 1 ? <span className="text-zinc-400">→</span> : null}
        </li>
      ))}
    </ol>
  );
}

/** A required-text form for escalating, closing or reopening. */
function ReasonForm({
  label,
  placeholder,
  submit,
  onSubmit,
  children,
}: {
  label: string;
  placeholder: string;
  submit: string;
  onSubmit: (text: string) => string | null;
  children?: React.ReactNode;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"
      onSubmit={(e) => {
        e.preventDefault();
        const err = onSubmit(text);
        if (err) setError(err);
        else setText("");
      }}
    >
      <label className="text-xs font-medium">
        {label}
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={placeholder} className={`${field} mt-1 w-full font-normal`} />
      </label>
      {children}
      <button type="submit" disabled={!text.trim()} className="self-start rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900">
        {submit}
      </button>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
    </form>
  );
}

function CaseDetail({ c }: { c: Case }) {
  const { alerts } = useAlerts();
  const [form, setForm] = useState<"escalate" | "close" | "reopen" | null>(null);
  const [decision, setDecision] = useState<CaseDecision>("no_stor");
  const [assignee, setAssigneeDraft] = useState(c.assignee);
  const [note, setNote] = useState("");
  const members = c.alertIds.map((id) => alerts.find((a) => a.id === id)).filter((a) => a !== undefined);

  return (
    <section className="flex flex-col gap-5 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-lg font-semibold">
            <span className="font-mono text-zinc-500">{c.ref}</span> · {c.title}
          </h2>
          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_PILL[c.status]}`}>{CASE_STATUS_LABEL[c.status]}</span>
        </div>
        <Lifecycle c={c} />
        <p className="text-xs text-zinc-500">
          Opened {formatTime(c.createdAt)} · updated {formatTime(c.updatedAt)} ·{" "}
          <Link href={`/reports?case=${encodeURIComponent(c.id)}`} className="font-semibold text-teal-700 underline dark:text-teal-400">
            STOR draft →
          </Link>
        </p>
      </header>

      {c.status === "closed" && c.decision ? (
        <div className="rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-900">
          <p className="font-semibold">Decision: {DECISION_LABEL[c.decision]}</p>
          <p className="mt-1 text-zinc-700 dark:text-zinc-300">{c.reason}</p>
        </div>
      ) : null}

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          caseActions.assign(c.id, assignee);
        }}
      >
        <label className="flex flex-col text-xs font-medium">
          Assignee
          <input value={assignee} onChange={(e) => setAssigneeDraft(e.target.value)} placeholder="Name or role" className={`${field} mt-1 py-1.5 font-normal`} />
        </label>
        <button type="submit" className={btn} disabled={assignee.trim() === c.assignee}>
          Save
        </button>
      </form>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Alerts in this case ({members.length})</h3>
        <table className="w-full text-left text-sm">
          <tbody>
            {members.map((a) => (
              <tr key={a.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-900">
                <td className="py-1.5 pr-2">
                  <SeverityBadge score={a.signal.score} />
                </td>
                <td className="py-1.5 pr-2">
                  <Link href={`/alerts?alert=${encodeURIComponent(a.id)}`} className="underline">
                    {a.signal.title}
                  </Link>
                </td>
                <td className="py-1.5 pr-2">
                  {a.token.symbol ?? shortAddress(a.token.address)} <span className="font-mono text-xs text-zinc-500">{shortAddress(a.token.address)}</span>
                </td>
                <td className="py-1.5 pr-2 text-right font-mono tabular-nums">{a.signal.score.toFixed(2)}</td>
                <td className="py-1.5 text-xs text-zinc-500">{STATUS_LABEL[a.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-zinc-500">Add more from the alert queue with &quot;Add to case&quot;.</p>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Analysis notes</h3>
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!caseActions.note(c.id, note)) setNote("");
          }}
        >
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Facts checked, wallets looked at, what was ruled out…" aria-label="New note" className={field} />
          <button type="submit" className={`${btn} self-start`} disabled={!note.trim()}>
            Add note
          </button>
        </form>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {c.status === "investigating" ? (
            <button type="button" className={btn} onClick={() => setForm(form === "escalate" ? null : "escalate")}>
              Escalate…
            </button>
          ) : null}
          {c.status !== "closed" ? (
            <button type="button" className={btn} onClick={() => setForm(form === "close" ? null : "close")}>
              Close with decision…
            </button>
          ) : (
            <button type="button" className={btn} onClick={() => setForm(form === "reopen" ? null : "reopen")}>
              Reopen…
            </button>
          )}
        </div>
        {form === "escalate" ? (
          <ReasonForm
            label="Why escalate (internal review before the STOR decision)"
            placeholder="e.g. Co-signing links make common control likely; needs a decision on reporting."
            submit="Escalate"
            onSubmit={(t) => {
              const err = caseActions.escalate(c.id, t);
              if (!err) setForm(null);
              return err;
            }}
          />
        ) : null}
        {form === "close" ? (
          <ReasonForm
            label="Reasoning for the decision (kept with the case and its alerts: 2025/885 Art. 3(5))"
            placeholder="Facts the decision rests on, not speculation (recital 12)."
            submit="Close case"
            onSubmit={(t) => {
              const err = caseActions.close(c.id, decision, t);
              if (!err) setForm(null);
              return err;
            }}
          >
            <fieldset className="flex flex-wrap gap-4 text-sm">
              <legend className="sr-only">Decision</legend>
              {(Object.keys(DECISION_LABEL) as CaseDecision[]).map((d) => (
                <label key={d} className="flex items-center gap-1.5">
                  <input type="radio" name="decision" value={d} aria-label={DECISION_LABEL[d]} checked={decision === d} onChange={() => setDecision(d)} />
                  {DECISION_LABEL[d]}
                </label>
              ))}
            </fieldset>
            <p className="text-[11px] text-zinc-500">
              Recording a decision sends nothing. Under MiCA Art. 92(1) the firm itself reports a reasonable suspicion to its competent authority.
            </p>
          </ReasonForm>
        ) : null}
        {form === "reopen" ? (
          <ReasonForm
            label="Why reopen"
            placeholder="e.g. New trades from the same wallets after the decision."
            submit="Reopen case"
            onSubmit={(t) => {
              const err = caseActions.reopen(c.id, t);
              if (!err) setForm(null);
              return err;
            }}
          />
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">History</h3>
        <ol className="flex flex-col gap-2 text-sm">
          {[...c.history].reverse().map((h, i) => (
            <li key={i} className="flex flex-col border-l-2 border-zinc-200 pl-3 dark:border-zinc-800">
              <span className="font-mono text-xs text-zinc-500">{formatTime(h.at)}</span>
              <span>
                {h.kind === "opened" ? `Case opened with ${h.alertIds?.length ?? 0} alert(s)` : null}
                {h.kind === "alerts_added" ? `${h.alertIds?.length ?? 0} alert(s) added` : null}
                {h.kind === "note" ? "Note" : null}
                {h.kind === "assignee" ? `Assigned to ${h.text}` : null}
                {h.kind === "status" ? `${CASE_STATUS_LABEL[h.from!]} → ${CASE_STATUS_LABEL[h.to!]}${h.decision ? `: ${DECISION_LABEL[h.decision]}` : ""}` : null}
              </span>
              {h.text && h.kind !== "assignee" ? <span className="text-xs whitespace-pre-wrap text-zinc-600 dark:text-zinc-400">{h.text}</span> : null}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function CaseWorkbench() {
  const { cases } = useAlerts();
  const router = useRouter();
  const params = useSearchParams();
  const activeId = params.get("case");
  const active = cases.find((c) => c.id === activeId) ?? null;

  if (cases.length === 0) {
    return (
      <section className="flex flex-col gap-3 rounded-xl border border-dashed border-zinc-300 p-8 dark:border-zinc-700">
        <h2 className="font-semibold">No cases yet</h2>
        <p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
          Open a case from one or more alerts in the queue when they need investigation together, for example several signals on one token.
        </p>
        <Link href="/alerts" className="self-start rounded-md bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white">
          Go to alerts
        </Link>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
              <th className="py-1.5 pr-3 font-medium">Case</th>
              <th className="py-1.5 pr-3 font-medium">Assignee</th>
              <th className="py-1.5 font-medium">State</th>
            </tr>
          </thead>
          <tbody>
            {cases.map((c) => (
              <tr
                key={c.id}
                onClick={() => router.replace(`/cases?case=${encodeURIComponent(c.id)}`, { scroll: false })}
                className={`cursor-pointer border-b border-zinc-100 last:border-0 dark:border-zinc-900 ${c.id === activeId ? "bg-teal-50 dark:bg-teal-950/40" : "hover:bg-zinc-50 dark:hover:bg-zinc-900"}`}
              >
                <td className="py-2 pr-3">
                  <span className="font-mono text-xs text-zinc-500">{c.ref}</span>
                  <br />
                  {c.title}
                </td>
                <td className="py-2 pr-3 text-xs">{c.assignee || <span className="text-zinc-400">unassigned</span>}</td>
                <td className="py-2 text-xs whitespace-nowrap">
                  {CASE_STATUS_LABEL[c.status]}
                  {c.decision ? <span className="block text-zinc-500">{DECISION_LABEL[c.decision]}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="min-w-0">
        {active ? (
          <CaseDetail key={active.id} c={active} />
        ) : (
          <section className="rounded-xl border border-dashed border-zinc-300 p-6 text-sm text-zinc-500 dark:border-zinc-700">Select a case.</section>
        )}
      </div>
    </div>
  );
}
