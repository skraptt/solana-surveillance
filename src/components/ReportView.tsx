"use client";

import { useEffect, useMemo, useState } from "react";

import { formatNumber, formatTime, formatUsd, formatUsdAmount, shortAddress, solscanAccount, solscanToken } from "@/lib/format";
import { recordScan } from "@/lib/alerts/store";
import { LEVELS, overallRisk, type RiskLevel } from "@/lib/scan/overall";
import { takeaway } from "@/lib/scan/takeaway";
import type { ScanReport } from "@/lib/scan/report";
import type { AvailableSignal, Signal } from "@/lib/signals/types";

import { CoinGeckoAttribution } from "./links";
import { PriceChart } from "./PriceChart";
import { SignalCard } from "./SignalCard";
import { WalletGraph } from "./WalletGraph";

const LEVEL_STYLE: Record<RiskLevel, { label: string; cls: string }> = {
  high: { label: "High risk signals", cls: "bg-red-600 text-white" },
  elevated: { label: "Elevated risk signals", cls: "bg-amber-500 text-black" },
  low: { label: "Low risk signals", cls: "bg-emerald-600 text-white" },
  unavailable: { label: "Not enough data", cls: "bg-zinc-500 text-white" },
};

const ORDER: Signal["id"][] = ["self-trading", "uniform-sizes", "wallet-cluster", "volume-liquidity", "pump", "holders"];

type ClusterState = { state: "loading" } | { state: "done"; signal: Signal } | { state: "error"; message: string };

function useClusterSignal(address: string): ClusterState {
  const [s, setS] = useState<ClusterState>({ state: "loading" });
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/cluster/${address}`, { signal: ctrl.signal })
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body?.error?.message ?? `HTTP ${r.status}`);
        setS({ state: "done", signal: body.signal });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setS({ state: "error", message: e.message });
      });
    return () => ctrl.abort();
  }, [address]);
  return s;
}

const hasGraph = (s: Signal): s is Signal & { status: "ok"; graph: NonNullable<AvailableSignal["graph"]> } =>
  s.status === "ok" && !!s.graph && s.graph.edges.length > 0;

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs text-zinc-500">{label}</span>
      <span className="font-mono text-sm tabular-nums">{children}</span>
    </div>
  );
}

export function ReportView({ report }: { report: ScanReport }) {
  const cluster = useClusterSignal(report.token.address);
  const signals = useMemo(
    () => (cluster.state === "done" ? [...report.signals, cluster.signal] : report.signals),
    [cluster, report.signals],
  );
  const poolEmpty = report.pool?.onChain.status === "empty";
  const overall = useMemo(() => overallRisk(signals, poolEmpty), [signals, poolEmpty]);
  const style = LEVEL_STYLE[overall.level];
  const t = report.token;
  // Raised signals go to the alert queue (this browser only).
  useEffect(() => {
    recordScan({ address: t.address, symbol: t.symbol, name: t.name }, signals);
  }, [signals, t.address, t.symbol, t.name]);
  const byId = new Map(signals.map((s) => [s.id, s]));
  const plain = useMemo(() => takeaway(signals, ORDER), [signals]);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-5 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {t.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.imageUrl} alt="" width={40} height={40} className="rounded-full" />
            ) : null}
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">
                {t.name} <span className="text-zinc-500">{t.symbol}</span>
              </h1>
              <a className="font-mono text-xs text-zinc-500 underline" href={solscanToken(t.address)} target="_blank" rel="noopener noreferrer">
                {t.address}
              </a>
              {report.input.resolvedAs === "pool" ? (
                <p className="text-xs text-zinc-500">Resolved from pool {shortAddress(report.input.address)}</p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${style.cls}`}>{style.label}</span>
            <span className="font-mono text-sm tabular-nums">
              {overall.level === "unavailable" ? "n/a" : Math.round(overall.score * 100)}
              <span className="text-zinc-500">/100</span>
            </span>
            <span className="text-xs text-zinc-500">
              {overall.triggered.length} of {overall.counted} available signals raised
              {cluster.state === "loading" ? " · wallet links still loading" : ""}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
          <Fact label="Price">{t.priceUsd ? formatUsd(t.priceUsd) : "n/a"}</Fact>
          <Fact label="24h volume">{formatUsdAmount(t.volume24hUsd)}</Fact>
          <Fact label="FDV">{formatUsdAmount(t.fdvUsd)}</Fact>
          <Fact label="Deepest pool liquidity">
            {!report.pool ? "n/a" : report.pool.onChain.status === "empty" ? <span className="font-semibold text-red-700 dark:text-red-400">almost none</span> : formatUsdAmount(report.pool.reserveUsd)}
          </Fact>
          <Fact label="DEX">{report.pool?.dex ?? "n/a"}</Fact>
          <Fact label="GT Score (CoinGecko)">{t.gtScore !== null ? formatNumber(t.gtScore, { decimals: 1 }) : "n/a"}</Fact>
          <Fact label="Mint / freeze authority">
            {t.mintAuthority ?? "n/a"} / {t.freezeAuthority ?? "n/a"}
          </Fact>
        </div>

        {report.pool?.onChain.status === "empty" ? (
          <div role="alert" className="flex flex-col gap-1 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-950 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100">
            <h2 className="font-semibold">The deepest pool is almost empty</h2>
            <p>
              On the Solana ledger it holds {report.pool.onChain.amount} {report.pool.onChain.unit} (read {formatTime(report.pool.onChain.checkedAt)}),
              so selling the token there would return next to nothing. CoinGecko&apos;s liquidity figure for this pool,{" "}
              {formatUsdAmount(report.pool.reserveUsd)}, does not match the chain and is not used here. This does not say who emptied the pool or why.{" "}
              <a className="underline" href={solscanAccount(report.pool.address)} target="_blank" rel="noopener noreferrer">
                Check the pool on Solscan
              </a>
            </p>
          </div>
        ) : null}

        <div className="flex flex-col gap-2 rounded-lg bg-zinc-50 p-4 text-sm dark:bg-zinc-900">
          <h2 className="font-semibold">In plain words</h2>
          {plain.raised.length === 0 ? (
            <p>
              None of the {plain.quiet} signals that could be computed is raised. That does not show the token is safe: it means these
              patterns were not seen in the data window each card shows.
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {plain.raised.map((r) => (
                <li key={r.id}>
                  <a href={`#signal-${r.id}`} className="font-semibold underline">
                    {r.title}
                  </a>
                  : {r.text}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-zinc-500">
            {plain.raised.length > 0 ? `${plain.quiet} other signal${plain.quiet === 1 ? " is" : "s are"} not raised. ` : ""}
            {plain.unavailable.length > 0 ? `Not computed: ${plain.unavailable.map((u) => u.title).join("; ")}. ` : ""}
            {cluster.state === "loading" ? "Linked wallets is still loading. " : ""}
            These are patterns worth a closer look, not proof of manipulation; each card below says what its data cannot show.
          </p>
        </div>

        <p className="text-xs leading-5 text-zinc-500">
          {report.pool?.onChain.status === "funded"
            ? "The deepest pool was also read on chain and is not empty. "
            : report.pool?.onChain.status === "not-checked"
              ? "Liquidity is CoinGecko's figure; the pool was not checked on chain, so it may be out of date. "
              : ""}
          Risk signals are indicators modelled on MAR Annex I. Each one &quot;shall not necessarily be deemed, in itself, to constitute
          market manipulation&quot;. Most tokens are crypto-assets rather than MAR financial instruments; the EU rules for those are in MiCA
          (Art. 91). Overall score: weighted mean of the available signals (high from {LEVELS.high * 100}, elevated from{" "}
          {LEVELS.elevated * 100}). Scanned {formatTime(report.generatedAt)}. <CoinGeckoAttribution />
        </p>
      </section>

      {report.charts.length > 0 ? <PriceChart charts={report.charts} symbol={t.symbol} /> : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {ORDER.map((id) => {
          const s = byId.get(id);
          if (s)
            return (
              <SignalCard
                key={id}
                signal={s}
                mint={t.address}
                className={hasGraph(s) ? "lg:col-span-2" : ""}
                extra={hasGraph(s) ? <WalletGraph graph={s.graph} /> : undefined}
              />
            );
          if (id === "wallet-cluster") {
            return (
              <section key={id} className="flex flex-col gap-2 rounded-xl border border-dashed border-zinc-300 p-5 dark:border-zinc-700">
                <h3 className="text-base font-semibold">Linked wallets</h3>
                {cluster.state === "error" ? (
                  <p className="text-sm text-zinc-600">Could not trace wallets: {cluster.message}</p>
                ) : (
                  <p className="animate-pulse text-sm text-zinc-500">
                    Tracing flagged wallets over Solana RPC. This can take up to half a minute on the public endpoint.
                  </p>
                )}
              </section>
            );
          }
          return null;
        })}
      </div>

      <p className="text-xs text-zinc-500">
        Not covered: Annex I A(f) (orders that change the order book and are withdrawn) and A(g) (trading around reference prices) need
        order-book or benchmark data that AMM pools do not have.
      </p>
    </div>
  );
}
