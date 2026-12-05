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
        <ul className="flex flex-col">
          {records.map((r) => {
            const st = rows[r.hash] ?? { state: "idle" };
            const checked = st.state === "done" ? st.check : null;
            return (
              <li key={r.hash} className="flex flex-col gap-1 border-b border-zinc-100 py-2 last:border-0 dark:border-zinc-900">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <TxLink signature={r.hash} />
                  <span className="text-zinc-500">{formatTime(r.time)}</span>
                  {st.state === "idle" ? (
                    <button type="button" onClick={() => verify(r)} className="rounded border border-zinc-300 px-2 py-0.5 dark:border-zinc-700">
                      Verify
                    </button>
                  ) : st.state === "loading" ? (
                    <span className="text-zinc-500">Reading the ledger… On the public Solana RPC this can take up to a minute while the wallet-link trace on this page runs.</span>
                  ) : st.state === "error" ? (
                    <>
                      <span className="text-amber-700 dark:text-amber-400">Could not check: {st.message}</span>
                      <button type="button" onClick={() => verify(r)} className="rounded border border-zinc-300 px-2 py-0.5 dark:border-zinc-700">
                        Try again
                      </button>
                    </>
                  ) : (
                    <span className={`font-semibold ${STATUS[st.check.status].cls}`}>{STATUS[st.check.status].label}</span>
                  )}
                </div>
                <ul className="flex flex-col gap-1 pl-3">
                  {r.legs.map((l, i) => {
                    const c = checked?.legs.find((x) => x.side === l.side && x.wallet === l.wallet && x.amount === l.tokenAmount);
                    return (
                      <li key={i} className="font-mono tabular-nums">
                        <span className="text-zinc-500">CoinGecko:</span> {l.side} {amt(l.tokenAmount)} · <AddressLink address={l.wallet} />
                        {c ? (
                          <span className={`block ${c.via === "not found" ? "text-red-700 dark:text-red-400" : ""}`}>
                            <span className="text-zinc-500">Ledger:</span> {VIA[c.via]}
                            {c.account && c.via !== "wallet" ? (
                              <>
                                {" "}
                                <AddressLink address={c.account} />
                              </>
                            ) : null}
                            {c.onchain ? ` (${c.onchain.startsWith("-") ? "" : "+"}${amt(c.onchain)})` : ""}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                {st.state === "done" ? (
                  <span className="pl-3 text-zinc-500">
                    {st.check.timeMatches === null ? "Block time not compared" : st.check.timeMatches ? "Block time matches" : "Block time differs"} · {st.source},{" "}
                    {formatTime(st.fetchedAt)}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}
