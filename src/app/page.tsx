import Link from "next/link";

import { ConnectPhantom } from "@/components/ConnectPhantom";
import { ScanForm } from "@/components/ScanForm";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-6 py-24">
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Long-tail Solana market surveillance</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Paste a Solana token or pool address. You get risk signals for wash trading and pump-and-dump patterns, modelled on the
          indicators in MAR Annex I, each with the on-chain evidence behind it. Signals are indicators, not findings of manipulation.
        </p>
      </div>
      {/* Example: an established token, as a reference point. */}
      <ScanForm examples={[{ label: "JUP (Jupiter)", address: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" }]} />
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        No address in mind?{" "}
        <Link href="/screen" className="font-semibold underline">
          Screen long-tail Solana pools
        </Link>{" "}
        and pick the ones worth a full scan.
      </p>
      <div className="flex flex-col gap-3 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <h2 className="text-sm font-semibold">Or check the tokens in a wallet</h2>
        <ConnectPhantom />
        <ScanForm basePath="/wallet" placeholder="Solana wallet address" button="List tokens" hint="Paste a Solana wallet address (base58, 32 to 44 characters)." />
      </div>
    </main>
  );
}
