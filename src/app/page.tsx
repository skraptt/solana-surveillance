import Link from "next/link";

import { ScanForm } from "@/components/ScanForm";

const START = [
  { href: "/screen", title: "Screener", body: "Rank long-tail Solana pools by turnover, trades per trader and run-up, then run full scans on the flagged ones." },
  { href: "/token", title: "Tokens", body: "Scan one token or pool: six risk signals, each with wallets, transactions and amounts you can check on Solscan." },
  { href: "/wallet", title: "Wallets", body: "Connect Phantom (public key only) or paste a wallet to list its tokens and scan them." },
];

export default function Overview() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Long-tail Solana market surveillance</h1>
        <p className="max-w-3xl text-zinc-600 dark:text-zinc-400">
          Risk signals for wash trading and pump-and-dump patterns in long-tail Solana tokens, modelled on the indicators in MAR Annex I and
          built from CoinGecko onchain data and the Solana ledger. Signals are indicators for further analysis, not findings of manipulation.
        </p>
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">Quick scan</h2>
        <ScanForm examples={[{ label: "JUP (Jupiter)", address: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" }]} />
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {START.map((s) => (
          <Link key={s.href} href={s.href} className="flex flex-col gap-1.5 rounded-xl border border-zinc-200 p-4 hover:border-teal-600 dark:border-zinc-800">
            <span className="font-semibold">{s.title} →</span>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">{s.body}</span>
          </Link>
        ))}
      </section>

      <p className="max-w-3xl text-xs text-zinc-500">
        Most of these tokens are crypto-assets, not MAR financial instruments; MiCA&apos;s market abuse rules (Title VI) cover only crypto-assets
        admitted to trading. Annex I is used as an indicator framework. See the{" "}
        <a className="underline" href="https://github.com/skraptt/solana-surveillance/blob/main/docs/methodology.md" target="_blank" rel="noopener noreferrer">
          surveillance methodology
        </a>
        .
      </p>
    </main>
  );
}
