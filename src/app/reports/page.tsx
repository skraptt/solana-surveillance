import { Suspense } from "react";

import { StorReport } from "@/components/alerts/StorReport";

export default function ReportsPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 print:max-w-none print:p-0">
      <header className="flex flex-col gap-2 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
        <p className="max-w-4xl text-sm text-zinc-600 dark:text-zinc-400">
          A STOR draft per case, arranged after the six sections of the template in the Annex to Delegated Regulation (EU) 2025/885. It fills
          in what the evidence holds (ledger, transaction hashes, wallets, indicators, the analyst&apos;s reasoning) and lists every field only
          the reporting entity can supply. Nothing is sent anywhere.
        </p>
      </header>
      <Suspense>
        <StorReport />
      </Suspense>
    </main>
  );
}
