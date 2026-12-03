export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-24">
      <h1 className="text-3xl font-semibold tracking-tight">Long-tail Solana market surveillance</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Risk signals for wash trading and pump-and-dump patterns on Solana tokens, each shown with the on-chain
        evidence behind it. Signals are indicators, not findings of manipulation.
      </p>
      <p className="text-sm text-zinc-500">Token scanner UI is under construction.</p>
    </main>
  );
}
