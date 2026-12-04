import { ScanForm } from "@/components/ScanForm";

export default function TokensPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Scan a token</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Paste a Solana token mint or pool address. The scan runs six risk signals for wash trading and pump-and-dump patterns, modelled on
          the indicators in MAR Annex I, each with the on-chain evidence behind it.
        </p>
      </header>
      {/* Example: an established token, as a reference point. */}
      <ScanForm examples={[{ label: "JUP (Jupiter)", address: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" }]} />
    </main>
  );
}
