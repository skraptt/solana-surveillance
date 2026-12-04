import { io } from "next/cache";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";

import { CoinGeckoAttribution } from "@/components/links";
import { formatNumber, formatTime, formatUsd, formatUsdAmount, shortAddress, solscanAccount, solscanToken } from "@/lib/format";
import { checkRequestLimit } from "@/lib/limit/guard";
import { collectHoldings, HOLDINGS_LOOKUP_MAX } from "@/lib/scan/collectHoldings";
import type { HoldingRow } from "@/lib/scan/holdings";
import { isSolanaAddress } from "@/lib/solana/address";

function Row({ r }: { r: HoldingRow }) {
  return (
    <tr className="border-b border-zinc-100 last:border-0 dark:border-zinc-900">
      <td className="py-2 pr-3">
        <div className="flex items-center gap-2">
          {r.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.imageUrl} alt="" width={20} height={20} className="rounded-full" />
          ) : (
            <span className="inline-block h-5 w-5 rounded-full bg-zinc-200 dark:bg-zinc-800" />
          )}
          <span className="font-medium">{r.symbol ?? "?"}</span>
          <span className="truncate text-zinc-500">{r.name}</span>
        </div>
        <a className="font-mono text-xs text-zinc-500 underline" href={solscanToken(r.mint)} target="_blank" rel="noopener noreferrer" title={r.mint}>
          {shortAddress(r.mint)}
        </a>
      </td>
      <td className="py-2 pr-3 text-right font-mono tabular-nums">{formatNumber(r.amount, { decimals: 4, sig: 6, trim: true })}</td>
      <td className="py-2 pr-3 text-right font-mono tabular-nums">{r.priceUsd ? formatUsd(r.priceUsd) : "n/a"}</td>
      <td className="py-2 pr-3 text-right font-mono tabular-nums">{formatUsdAmount(r.valueUsd)}</td>
      <td className="py-2 pr-3 text-right font-mono tabular-nums">{formatUsdAmount(r.volume24hUsd)}</td>
      <td className="py-2 text-right">
        <Link href={`/token/${r.mint}`} className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900">
          Scan
        </Link>
      </td>
    </tr>
  );
}

function Table({ rows }: { rows: HoldingRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
            <th className="py-1.5 pr-3 font-medium">Token</th>
            <th className="py-1.5 pr-3 text-right font-medium">Balance (token)</th>
            <th className="py-1.5 pr-3 text-right font-medium">Price (USD)</th>
            <th className="py-1.5 pr-3 text-right font-medium">Value (USD)</th>
            <th className="py-1.5 pr-3 text-right font-medium">24h volume (USD)</th>
            <th className="py-1.5" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <Row key={r.mint} r={r} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Holdings({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isSolanaAddress(address)) {
    return <Problem title="That is not a Solana address">Paste a wallet address (base58, 32 to 44 characters).</Problem>;
  }
  await io();
  const limited = checkRequestLimit(await headers());
  if (limited) return <Problem title="Scan limit reached">{limited.message}</Problem>;
  const r = await collectHoldings(address);
  if (r.rpcErrors.length === 2) {
    return <Problem title="Could not read this wallet from the Solana RPC">{r.rpcErrors.join(" · ")}</Problem>;
  }

  const known = r.rows.filter((x) => x.onCoinGecko);
  const unknown = r.rows.filter((x) => !x.onCoinGecko && x.lookedUp);
  const notLookedUp = r.rows.filter((x) => !x.lookedUp);

  return (
    <section className="flex flex-col gap-5 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Tokens in wallet</h1>
        <a className="font-mono text-xs text-zinc-500 underline" href={solscanAccount(r.wallet)} target="_blank" rel="noopener noreferrer">
          {r.wallet}
        </a>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {r.heldTokens} tokens with a balance in {r.tokenAccounts} token accounts. {known.length} are on CoinGecko. Pick one to scan it for
          risk signals. Value = balance × CoinGecko price; tokens without a price have no value shown.
        </p>
      </header>

      {r.rpcErrors.length > 0 ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          The list may be incomplete: {r.rpcErrors.join(" · ")}
        </p>
      ) : null}
      {r.lookupErrors.length > 0 ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          CoinGecko lookup failed for some tokens, so they show without market data: {r.lookupErrors.join(" · ")}
        </p>
      ) : null}

      {known.length > 0 ? <Table rows={known} /> : <p className="text-sm text-zinc-500">None of this wallet&apos;s tokens are on CoinGecko.</p>}

      {unknown.length > 0 ? (
        <details>
          <summary className="cursor-pointer text-sm font-medium select-none">
            Not on CoinGecko <span className="text-zinc-500">({unknown.length})</span>
          </summary>
          <p className="mt-1 text-xs text-zinc-500">CoinGecko has no Solana market data for these mints, so they cannot be scanned here. Many are airdropped spam.</p>
          <Table rows={unknown} />
        </details>
      ) : null}
      {notLookedUp.length > 0 ? (
        <details>
          <summary className="cursor-pointer text-sm font-medium select-none">
            Not looked up <span className="text-zinc-500">({notLookedUp.length})</span>
          </summary>
          <p className="mt-1 text-xs text-zinc-500">
            To keep the credit budget, market data is fetched for the first {HOLDINGS_LOOKUP_MAX} tokens only (or a lookup failed). You can still scan
            these.
          </p>
          <Table rows={notLookedUp} />
        </details>
      ) : null}

      <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
        <span>
          Balances: Solana RPC ({r.rpc === "public" ? "public endpoint" : "configured endpoint"}), {formatTime(r.fetchedAt)}. Prices and volume:
          CoinGecko onchain tokens/multi ({r.sources.length - 1} {r.sources.length - 1 === 1 ? "request" : "requests"}).
        </span>
        <CoinGeckoAttribution />
      </footer>
    </section>
  );
}

function Problem({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-zinc-200 p-6 dark:border-zinc-800">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{children}</p>
      <Link href="/" className="mt-3 inline-block text-sm underline">
        Back
      </Link>
    </section>
  );
}

export default function WalletPage({ params }: PageProps<"/wallet/[address]">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <nav className="text-sm">
        <Link href="/wallet" className="text-zinc-500 hover:underline">
          ← Check another wallet
        </Link>
      </nav>
      <Suspense
        fallback={
          <section className="rounded-xl border border-zinc-200 p-6 dark:border-zinc-800">
            <p className="animate-pulse text-sm text-zinc-500">Reading token balances from Solana and prices from CoinGecko…</p>
          </section>
        }
      >
        <Holdings params={params} />
      </Suspense>
    </main>
  );
}
