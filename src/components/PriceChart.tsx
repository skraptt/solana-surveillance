"use client";

import Decimal from "decimal.js";
import { CandlestickSeries, createChart, createSeriesMarkers, HistogramSeries, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef, useState } from "react";

import { formatUsd, formatTime } from "@/lib/format";
import type { ChartData } from "@/lib/scan/report";

import { CoinGeckoAttribution, TxLink } from "./links";

export function PriceChart({ charts, symbol }: { charts: ChartData[]; symbol: string }) {
  const [tf, setTf] = useState(charts[0]?.timeframe);
  const data = charts.find((c) => c.timeframe === tf) ?? charts[0];
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || !data) return;
    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const chart = createChart(ref.current, {
      height: 320,
      layout: { background: { color: "transparent" }, textColor: dark ? "#a1a1aa" : "#52525b", attributionLogo: true },
      grid: { vertLines: { visible: false }, horzLines: { color: dark ? "#27272a" : "#f4f4f5" } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true },
    });
    // Prices of long-tail tokens can be tiny: show enough decimals.
    const minPrice = Math.min(...data.candles.map((c) => c[3]).filter((x) => x > 0));
    const precision = Math.min(12, Math.max(2, Math.ceil(-Math.log10(minPrice)) + 3));
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: "#16a34a",
      downColor: "#dc2626",
      borderVisible: false,
      wickUpColor: "#16a34a",
      wickDownColor: "#dc2626",
      priceFormat: { type: "price", precision, minMove: 10 ** -precision },
    });
    candles.setData(data.candles.map(([t, o, h, l, c]) => ({ time: t as UTCTimestamp, open: o, high: h, low: l, close: c })));

    const volume = chart.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, color: dark ? "#3f3f46" : "#d4d4d8" });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    volume.setData(data.candles.map(([t, , , , , v]) => ({ time: t as UTCTimestamp, value: v })));

    createSeriesMarkers(
      candles,
      data.markers.map((m) => ({
        time: m.time as UTCTimestamp,
        position: m.side === "buy" ? "belowBar" : "aboveBar",
        shape: m.side === "buy" ? "arrowUp" : "arrowDown",
        color: "#ea580c",
        size: 0.6,
      })),
    );
    chart.timeScale().fitContent();
    const ro = new ResizeObserver(() => chart.applyOptions({ width: ref.current?.clientWidth ?? 600 }));
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [data]);

  if (!data) return <p className="text-sm text-zinc-500">No price candles available for this pool.</p>;
  const flaggedUsd = data.markers.reduce((s, m) => s.plus(m.usd), new Decimal(0));

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{symbol} price, deepest pool</h2>
        <div className="flex gap-1" role="tablist">
          {charts.map((c) => (
            <button
              key={c.timeframe}
              role="tab"
              aria-selected={c.timeframe === data.timeframe}
              onClick={() => setTf(c.timeframe)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                c.timeframe === data.timeframe ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
              }`}
            >
              {c.timeframe === "5m" ? "24h · 5m" : "7d · 1h"}
            </button>
          ))}
        </div>
      </header>
      <div ref={ref} className="w-full" />
      <p className="text-xs text-zinc-600 dark:text-zinc-400">
        <span className="font-semibold text-orange-600">▲▼ Orange markers</span> are buys and sells by wallets the trading signals flagged
        {data.markers.length > 0
          ? ` (${data.markers.reduce((n, m) => n + m.trades, 0)} trades, ${formatUsd(flaggedUsd.toFixed(2))} in ${data.markers.length} candles). Trades come from all pools; candles from the deepest pool.`
          : ": none in this range."}
      </p>
      {data.markers.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs font-medium select-none">Flagged trades per candle</summary>
          <div className="mt-2 max-h-56 overflow-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="text-zinc-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">Candle</th>
                  <th className="py-1 pr-3 font-medium">Side</th>
                  <th className="py-1 pr-3 font-medium">Trades</th>
                  <th className="py-1 pr-3 font-medium">Wallets</th>
                  <th className="py-1 pr-3 font-medium">USD</th>
                  <th className="py-1 pr-3 font-medium">First tx</th>
                </tr>
              </thead>
              <tbody>
                {[...data.markers].reverse().map((m) => (
                  <tr key={`${m.time}${m.side}`} className="border-t border-zinc-100 dark:border-zinc-900">
                    <td className="py-1 pr-3">{formatTime(new Date(m.time * 1000).toISOString())}</td>
                    <td className="py-1 pr-3">{m.side}</td>
                    <td className="py-1 pr-3">{m.trades}</td>
                    <td className="py-1 pr-3">{m.wallets}</td>
                    <td className="py-1 pr-3">{formatUsd(m.usd)}</td>
                    <td className="py-1 pr-3">
                      <TxLink signature={m.firstTx} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
      <footer className="flex justify-between text-xs text-zinc-500">
        <span>Fetched {data.source ? formatTime(data.source.fetchedAt) : ""}</span>
        <CoinGeckoAttribution />
      </footer>
    </section>
  );
}
