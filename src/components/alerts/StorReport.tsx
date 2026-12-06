"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";

import { CASE_STATUS_LABEL, DECISION_LABEL } from "@/lib/alerts/cases";
import { useAlerts } from "@/lib/alerts/store";
import { formatNumber, formatTime, formatUsd, shortAddress, solscanAccount, solscanToken, solscanTx } from "@/lib/format";
import { buildStorDraft, type StorDraft } from "@/lib/report/stor";

function ToComplete({ items }: { items: string[] }) {
  return (
    <div className="mt-2 rounded-md border border-dashed border-amber-400 p-2 text-xs dark:border-amber-700">
      <p className="font-semibold text-amber-800 dark:text-amber-300">To be completed by the reporting entity</p>
      <ul className="list-disc pl-4 text-zinc-700 dark:text-zinc-300">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-zinc-200 pt-4 break-inside-avoid-page dark:border-zinc-800">
      <h2 className="text-base font-semibold">
        Section {n}. {title}
      </h2>
      {children}
    </section>
  );
}

const Addr = ({ a }: { a: string }) => (
  <a href={solscanAccount(a)} target="_blank" rel="noopener noreferrer" className="font-mono text-xs break-all underline">
    {a}
  </a>
);

function Draft({ d }: { d: StorDraft }) {
  const s2 = d.section2;
  return (
    <article className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-6 text-sm dark:border-zinc-800 print:border-0 print:p-0">
      <header className="flex flex-col gap-1">
        <p className="text-xs font-semibold tracking-wide text-red-700 uppercase">Draft · not a submission</p>
        <h1 className="text-xl font-semibold">
          STOR draft for {d.case.ref}: {d.case.title}
        </h1>
        <p className="text-xs text-zinc-500">
          Case {d.case.status.toLowerCase()}
          {d.case.decision ? `, decision: ${d.case.decision}` : ", no decision recorded yet"}
          {d.case.assignee ? ` · assignee ${d.case.assignee}` : ""} · opened {formatTime(d.case.openedAt)} · draft generated {formatTime(d.generatedAt)}
        </p>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">{d.basis}</p>
      </header>

      <Section n={1} title="Identity of the reporting entity">
        <ToComplete items={d.section1.toComplete} />
      </Section>

      <Section n={2} title="Transactions">
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-xs">
          <dt className="text-zinc-500">Crypto-asset</dt>
          <dd>
            {s2.cryptoAssets.map((a) => (
              <span key={a.mintAddress} className="block">
                {a.name ?? "?"} ({a.symbol ?? "?"}), mint{" "}
                <a href={solscanToken(a.mintAddress)} target="_blank" rel="noopener noreferrer" className="font-mono break-all underline">
                  {a.mintAddress}
                </a>
              </span>
            ))}
          </dd>
          <dt className="text-zinc-500">Distributed ledger</dt>
          <dd>{s2.distributedLedger}</dd>
          <dt className="text-zinc-500">Trading platform</dt>
          <dd>{s2.tradingPlatform}</dd>
          {s2.pools.length > 0 ? (
            <>
              <dt className="text-zinc-500">Pools</dt>
              <dd>
                {s2.pools.map((p) => (
                  <span key={p.address} className="block">
                    {p.pair ?? "?"} · {p.dex ?? "?"} · <Addr a={p.address} />
                  </span>
                ))}
              </dd>
            </>
          ) : null}
          <dt className="text-zinc-500">Data windows (UTC)</dt>
          <dd>
            {s2.dataWindows.map((w) => (
              <span key={w.signal} className="block">
                {w.signal}: {w.window}
                {w.from && w.to ? ` (${formatTime(w.from)} to ${formatTime(w.to)})` : ""}
              </span>
            ))}
          </dd>
        </dl>
        <h3 className="mt-2 text-xs font-semibold">Transactions cited in the evidence ({s2.transactions.length})</h3>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
              <th className="py-1 pr-2 font-medium">Transaction hash</th>
              <th className="py-1 pr-2 font-medium">Wallet</th>
              <th className="py-1 pr-2 font-medium">Time (UTC)</th>
              <th className="py-1 pr-2 text-right font-medium">USD</th>
              <th className="py-1 pr-2 font-medium">Legs on the token (side, amount, USD, implied price)</th>
              <th className="py-1 font-medium">Cited by</th>
            </tr>
          </thead>
          <tbody>
            {s2.transactions.map((t) => (
              <tr key={t.hash} className="border-b border-zinc-100 align-top dark:border-zinc-900">
                <td className="py-1 pr-2">
                  <a href={solscanTx(t.hash)} target="_blank" rel="noopener noreferrer" className="font-mono underline" title={t.hash}>
                    {shortAddress(t.hash)}
                  </a>
                </td>
                <td className="py-1 pr-2 font-mono">{t.wallet ? shortAddress(t.wallet) : "—"}</td>
                <td className="py-1 pr-2 font-mono">{t.time ? formatTime(t.time) : "see ledger"}</td>
                <td className="py-1 pr-2 text-right font-mono">{t.usd ? formatUsd(t.usd) : "see ledger"}</td>
                <td className="py-1 pr-2 font-mono">
                  {t.legs.length === 0
                    ? "—"
                    : t.legs.map((l, i) => (
                        <span key={i} className="block whitespace-nowrap">
                          {l.side} {formatNumber(l.tokenAmount, { sig: 6, trim: true })} · {formatUsd(l.usd)}
                          {l.priceUsd ? ` @ ${formatUsd(l.priceUsd)}` : ""}
                          {l.wallet !== t.wallet ? ` · ${shortAddress(l.wallet)}` : ""}
                        </span>
                      ))}
                </td>
                <td className="py-1">{t.signals.join("; ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ToComplete items={s2.toComplete} />
      </Section>

      <Section n={3} title="Nature of the suspicion">
        <p>{d.section3.natureOfSuspicion}</p>
        {d.section3.indicators.map((i) => (
          <div key={i.signal} className="rounded-md bg-zinc-50 p-2 text-xs dark:bg-zinc-900">
            <p className="font-semibold">
              {i.signal} · Annex I {i.annexI.join(", ")} · score {i.score.toFixed(2)} (threshold {i.threshold.toFixed(2)})
            </p>
            <p>{i.summary}</p>
            <p className="mt-1 text-zinc-500">Cannot show: {i.limitations.join(" ")}</p>
          </div>
        ))}
        <h3 className="text-xs font-semibold">Analyst&apos;s reasoning</h3>
        <p className="text-xs whitespace-pre-wrap">{d.section3.analystReasoning ?? "No decision recorded yet."}</p>
        {d.section3.analysisNotes.length > 0 ? (
          <>
            <h3 className="text-xs font-semibold">Analysis notes</h3>
            <ul className="list-disc pl-4 text-xs">
              {d.section3.analysisNotes.map((n) => (
                <li key={n.at + n.text}>
                  {formatTime(n.at)}: {n.text}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <ToComplete items={d.section3.toComplete} />
      </Section>

      <Section n={4} title="Identity of the person(s) whose orders or transactions are suspicious">
        <h3 className="text-xs font-semibold">Wallet addresses ({d.section4.walletAddresses.length})</h3>
        <ul className="flex flex-col gap-1 text-xs">
          {d.section4.walletAddresses.map((w) => (
            <li key={w.address}>
              <Addr a={w.address} />
              <span className="block text-zinc-500">{w.roles.join("; ")}</span>
            </li>
          ))}
        </ul>
        <ToComplete items={d.section4.toComplete} />
      </Section>

      <Section n={5} title="Additional information">
        <p className="text-xs">{d.section5.ledger}</p>
        {d.section5.linkedWallets.length > 0 ? (
          <>
            <h3 className="text-xs font-semibold">On-chain links between wallets ({d.section5.linkedWallets.length})</h3>
            <ul className="flex flex-col gap-1 text-xs">
              {d.section5.linkedWallets.map((l, i) => (
                <li key={i} className="font-mono">
                  {shortAddress(l.from)} → {shortAddress(l.to)} ({l.link})
                  {l.tx ? (
                    <>
                      {" "}
                      <a href={solscanTx(l.tx)} target="_blank" rel="noopener noreferrer" className="underline">
                        tx
                      </a>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <ToComplete items={d.section5.toComplete} />
      </Section>

      <Section n={6} title="Documentation attached">
        <ul className="list-disc pl-4 text-xs">
          {d.section6.attachments.map((a) => (
            <li key={a.url}>
              {a.label}: <span className="font-mono break-all">{a.url}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-zinc-500">Sources: the Solana ledger, and market data powered by Coingecko API (https://www.coingecko.com/en/api).</p>
      </Section>
    </article>
  );
}

function download(d: StorDraft) {
  const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `stor-draft-${d.case.ref}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function StorReport() {
  const state = useAlerts();
  const caseId = useSearchParams().get("case");
  const c = state.cases.find((x) => x.id === caseId);
  // Regenerated from the stored case each time; the timestamp is when this view was built.
  const draft = useMemo(() => (c ? buildStorDraft(c, state.alerts, new Date().toISOString()) : null), [c, state.alerts]);

  if (!draft) {
    return (
      <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
        <h2 className="font-semibold">Cases</h2>
        {state.cases.length === 0 ? (
          <p className="text-sm text-zinc-500">
            No cases yet. Open one from the <Link href="/alerts" className="underline">alert queue</Link>.
          </p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {state.cases.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2">
                <Link href={`/reports?case=${encodeURIComponent(x.id)}`} className="font-semibold underline">
                  {x.ref}: {x.title}
                </Link>
                <span className="text-xs text-zinc-500">
                  {CASE_STATUS_LABEL[x.status]}
                  {x.decision ? ` · ${DECISION_LABEL[x.decision]}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link href="/reports" className="text-sm text-zinc-500 hover:underline">
          ← All cases
        </Link>
        <button type="button" onClick={() => window.print()} className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white">
          Print / save as PDF
        </button>
        <button type="button" onClick={() => download(draft)} className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-semibold dark:border-zinc-700">
          Download JSON
        </button>
        {c && c.decision !== "stor" ? (
          <span className="text-xs text-amber-700 dark:text-amber-400">This case has no &quot;STOR to be submitted&quot; decision; the draft is for preparation only.</span>
        ) : null}
      </div>
      <Draft d={draft} />
    </div>
  );
}
