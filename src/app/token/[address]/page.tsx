import { io } from "next/cache";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";

import { ReportView } from "@/components/ReportView";
import { checkRequestLimit } from "@/lib/limit/guard";
import { failureReason } from "@/lib/scan/signals";
import { collectScanData } from "@/lib/scan/collect";
import { buildReport } from "@/lib/scan/report";
import { isSolanaAddress } from "@/lib/solana/address";

async function Report({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isSolanaAddress(address)) {
    return <Problem title="That is not a Solana address">Paste a token mint or pool address (base58, 32 to 44 characters).</Problem>;
  }
  // Scans read the clock and live data: always render at request time.
  await io();
  const limited = checkRequestLimit(await headers());
  if (limited) return <Problem title="Scan limit reached">{limited.message}</Problem>;
  const result = await collectScanData(address);
  if (!result.ok) {
    return (
      <Problem title={result.error.kind === "not_found" ? "CoinGecko has no Solana token or pool at this address" : result.error.kind === "budget" ? "Daily CoinGecko budget reached" : "Could not load data from CoinGecko"}>
        {result.error.kind === "not_found" ? `Checked ${address} as a token and as a pool.` : failureReason(result.error)}
      </Problem>
    );
  }
  return <ReportView report={buildReport(result.data)} />;
}

function Problem({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-zinc-200 p-6 dark:border-zinc-800">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{children}</p>
      <Link href="/" className="mt-3 inline-block text-sm underline">
        Scan another token
      </Link>
    </section>
  );
}

function Loading() {
  return (
    <section className="rounded-xl border border-zinc-200 p-6 dark:border-zinc-800">
      <p className="animate-pulse text-sm text-zinc-500">Fetching trades, candles, holders and traders from CoinGecko…</p>
    </section>
  );
}

export default function TokenPage({ params }: PageProps<"/token/[address]">) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <nav className="text-sm">
        <Link href="/token" className="text-zinc-500 hover:underline">
          ← Scan another token
        </Link>
      </nav>
      <Suspense fallback={<Loading />}>
        <Report params={params} />
      </Suspense>
    </main>
  );
}
