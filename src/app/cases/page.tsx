import { Suspense } from "react";

import { CaseWorkbench } from "@/components/alerts/CaseWorkbench";

export default function CasesPage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Cases</h1>
        <p className="max-w-4xl text-sm text-zinc-600 dark:text-zinc-400">
          Alerts investigated together, from the first look to a recorded decision on whether a suspicious transaction and order report (STOR)
          should be submitted. Under investigation → Escalated (internal review) → Closed with a decision and its reasoning. Escalation is an
          internal step; neither MiCA nor Delegated Regulation 2025/885 prescribes a committee. Stored only in this browser.
        </p>
      </header>
      <Suspense>
        <CaseWorkbench />
      </Suspense>
    </main>
  );
}
