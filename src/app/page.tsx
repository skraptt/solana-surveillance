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
    </main>
  );
}
