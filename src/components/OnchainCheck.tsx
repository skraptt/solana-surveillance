"use client";

import { useState } from "react";

import { formatNumber, formatTime } from "@/lib/format";
import type { TxRecord } from "@/lib/signals/types";
import { checkRecord, type ChainTx, type RecordCheck } from "@/lib/verify/onchain";

import { AddressLink, TxLink } from "./links";

type RowState =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "done"; check: RecordCheck; fetchedAt: string; source: string }
  | { state: "error"; message: string };

const STATUS: Record<RecordCheck["status"], { label: string; cls: string }> = {
  match: { label: "Confirmed in the wallet", cls: "text-emerald-700 dark:text-emerald-400" },
  cosigner: { label: "Confirmed, a leg moved through a co-signer", cls: "text-emerald-700 dark:text-emerald-400" },
  routed: { label: "Confirmed in pool vaults (routed)", cls: "text-emerald-700 dark:text-emerald-400" },
  mismatch: { label: "Not matched on-chain", cls: "text-red-700 dark:text-red-400" },
  failed: { label: "Transaction failed on-chain", cls: "text-red-700 dark:text-red-400" },
};

const VIA: Record<string, string> = {
  wallet: "in the trader's own balance",
  cosigner: "in a co-signer's balance",
  "pool vault": "in a pool vault",
  "not found": "not found",
};

const amt = (v: string) => formatNumber(v, { sig: 8, trim: true });

/** Reads cited transactions from the Solana ledger and checks CoinGecko's token legs against them. */
export function OnchainCheck({ records, mint }: { records: TxRecord[]; mint: string }) {
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [busy, setBusy] = useState(false);

  async function verify(r: TxRecord) {
    setRows((s) => ({ ...s, [r.hash]: { state: "loading" } }));
    try {
      const res = await fetch(`/api/verify/${r.hash}?mint=${encodeURIComponent(mint)}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      const chain = body.chain as ChainTx;
      setRows((s) => ({ ...s, [r.hash]: { state: "done", check: checkRecord(r.legs, r.time, chain), fetchedAt: body.source.fetchedAt, source: body.source.label } }));
    } catch (e) {
      setRows((s) => ({ ...s, [r.hash]: { state: "error", message: (e as Error).message } }));
    }
  }

  async function verifyNext() {
    setBusy(true);
    // One at a time: the public RPC rate-limits bursts.
    for (const r of records.filter((x) => !rows[x.hash] || rows[x.hash].state === "error").slice(0, 5)) await verify(r);
    setBusy(false);
  }

  const done = Object.values(rows).filter((r) => r.state === "done");
  const confirmed = done.filter((r) => r.state === "done" && r.check.status !== "mismatch" && r.check.status !== "failed").length;

  return (
    <details className="group">
      <summary className="cursor-pointer text-sm font-medium select-none">
        Check against the Solana ledger <span className="text-zinc-500">({records.length} transactions)</span>
      </summary>
      <div className="mt-2 flex flex-col gap-2 text-xs">
        <p className="text-zinc-600 dark:text-zinc-400">
          Reads each transaction with <span className="font-mono">getTransaction</span> and looks for every token amount CoinGecko reports in
          the on-chain balance changes. Token amounts and block time are checked; USD values are CoinGecko&apos;s. Read-only, no signature.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={verifyNext}
            disabled={busy || done.length === records.length}
            className="rounded-md bg-teal-700 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Checking…" : done.length === 0 ? `Verify ${Math.min(5, records.length)} on chain` : "Verify 5 more"}
          </button>
          {done.length > 0 ? (
            <span>
              {confirmed} of {done.length} checked confirmed on-chain
            </span>
          ) : null}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                <th className="py-1.5 pr-3 font-medium">Transaction</th>
                <th className="py-1.5 pr-3 font-medium">CoinGecko legs (token)</th>
                <th className="py-1.5 pr-3 font-medium">On-chain</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => {
                const st = rows[r.hash] ?? { state: "idle" };
                return (
                  <tr key={r.hash} className="border-b border-zinc-100 align-top last:border-0 dark:border-zinc-900">
                    <td className="py-1.5 pr-3 whitespace-nowrap">
                      <TxLink signature={r.hash} />
                      <span className="block text-zinc-500">{formatTime(r.time)}</span>
                    </td>
                    <td className="py-1.5 pr-3 font-mono whitespace-nowrap tabular-nums">
                      {r.legs.map((l, i) => (
                        <span key={i} className="block">
                          {l.side} {amt(l.tokenAmount)} · <AddressLink address={l.wallet} />
                        </span>
                      ))}
                    </td>
                    <td className="py-1.5 pr-3">
                      {st.state === "idle" ? (
                        <button type="button" onClick={() => verify(r)} className="rounded border border-zinc-300 px-2 py-0.5 dark:border-zinc-700">
                          Verify
                        </button>
                      ) : st.state === "loading" ? (
                        <span className="text-zinc-500">Reading the ledger…</span>
                      ) : st.state === "error" ? (
                        <span className="text-amber-700 dark:text-amber-400">Could not check: {st.message}</span>
                      ) : (
                        <div className="flex flex-col gap-0.5">
                          <span className={`font-semibold ${STATUS[st.check.status].cls}`}>{STATUS[st.check.status].label}</span>
                          {st.check.legs.map((l, i) => (
                            <span key={i} className="font-mono tabular-nums">
                              {l.side} {amt(l.amount)}: {VIA[l.via]}
                              {l.account && l.via !== "wallet" ? (
                                <>
                                  {" "}
                                  <AddressLink address={l.account} />
                                </>
                              ) : null}
                              {l.onchain ? ` (${l.onchain.startsWith("-") ? "" : "+"}${amt(l.onchain)})` : ""}
                            </span>
                          ))}
                          <span className="text-zinc-500">
                            {st.check.timeMatches === null ? "Block time not compared" : st.check.timeMatches ? "Block time matches" : "Block time differs"} ·{" "}
                            {st.source}, {formatTime(st.fetchedAt)}
                          </span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}
