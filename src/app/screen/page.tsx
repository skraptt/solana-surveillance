import { io } from "next/cache";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";

import { CoinGeckoAttribution } from "@/components/links";
import { ScreenTable } from "@/components/ScreenTable";
import { SCREEN_FILTER, type ScreenSort } from "@/lib/coingecko/endpoints";
import { formatTime } from "@/lib/format";
import { checkRequestLimit } from "@/lib/limit/guard";
import { failureReason } from "@/lib/scan/signals";
import { collectScreen } from "@/lib/screen/collect";
import { SCREEN } from "@/lib/screen/screen";

const SORTS: Record<string, { sort: ScreenSort; label: string }> = {
  volume: { sort: "h24_volume_usd_desc", label: "Most traded (24h volume)" },
  new: { sort: "pool_created_at_desc", label: "Newest pools" },
};

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

async function Screen({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const key = typeof sp.sort === "string" && sp.sort in SORTS ? sp.sort : "volume";
  await io();
  const limited = checkRequestLimit(await headers());
  if (limited) {
    return <section className="rounded-xl border border-zinc-200 p-5 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">{limited.message}</section>;
  }
  const r = await collectScreen(SORTS[key].sort);

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
      <nav className="flex gap-2 text-sm">
        {Object.entries(SORTS).map(([k, v]) => (
          <Link
            key={k}
            href={`/screen?sort=${k}`}
            className={`rounded-lg px-3 py-1.5 ${k === key ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "border border-zinc-300 dark:border-zinc-700"}`}
          >
            {v.label}
          </Link>
        ))}
      </nav>
      {!r.ok ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          The screener is unavailable: {failureReason(r.error)} It uses CoinGecko&apos;s megafilter endpoint (Analyst plan or higher). You can still
          scan any token by address from the home page.
        </p>
      ) : (
        <>
          <p className="text-xs text-zinc-500">
            {r.rows.length} tokens from {r.pools} pools, fetched {formatTime(r.fetchedAt)}.{r.incomplete ? ` ${r.incomplete}` : ""}{" "}
            {r.poolsChecked
              ? "Liquidity marked “almost none” was read on chain (PumpSwap and Meteora DAMM v2 pools)."
              : "Pool balances could not be checked on chain, so CoinGecko's liquidity may be out of date."}
          </p>
          <ScreenTable rows={r.rows} />
        </>
      )}
      <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span>Source: CoinGecko onchain pools/megafilter{r.ok ? ` (${r.sources.length} ${r.sources.length === 1 ? "request" : "requests"})` : ""}.</span>
        <CoinGeckoAttribution />
      </footer>
    </section>
  );
}

export default function ScreenPage({ searchParams }: PageProps<"/screen">) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Screen long-tail Solana pools</h1>
        <p className="max-w-4xl text-sm text-zinc-600 dark:text-zinc-400">
          Pools on Solana with FDV up to {usd(SCREEN_FILTER.fdv_usd_max)}, liquidity {usd(SCREEN_FILTER.reserve_in_usd_min)} to{" "}
          {usd(SCREEN_FILTER.reserve_in_usd_max)} and at least {usd(SCREEN_FILTER.h24_volume_usd_min)} of 24h volume. One row per token.
          These are screening flags from pool-level totals, used to pick tokens for a full scan; they are not risk signals and carry no
          trade-level evidence.
        </p>
        <ul className="max-w-4xl list-disc pl-5 text-xs text-zinc-500">
          <li>Turnover: 24h volume ÷ the pool&apos;s liquidity; flagged from {SCREEN.turnover}x, the level of the volume / liquidity signal.</li>
          <li>
            Trades per trader: 24h trades ÷ (unique buyers + unique sellers); flagged from {SCREEN.tradesPerTrader}. A wallet that both bought
            and sold counts twice, so this understates repetition.
          </li>
          <li>24h price change: flagged from +{SCREEN.priceChangePct}%, the full run-up level of the run-up signal.</li>
          <li>New pools often show all three during ordinary launch trading.</li>
        </ul>
      </header>
      <Suspense
        fallback={
          <section className="rounded-xl border border-zinc-200 p-6 dark:border-zinc-800">
            <p className="animate-pulse text-sm text-zinc-500">Fetching pools from CoinGecko…</p>
          </section>
        }
      >
        <Screen searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
