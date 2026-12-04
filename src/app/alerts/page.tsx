import { Suspense } from "react";

import { AlertWorkbench } from "@/components/alerts/AlertWorkbench";
import { LEVELS } from "@/lib/scan/overall";

export default function AlertsPage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Alerts</h1>
        <p className="max-w-4xl text-sm text-zinc-600 dark:text-zinc-400">
          Each raised risk signal from your scans, queued for human analysis. An alert is a reason to look further, not a suspicion of market
          abuse: close each one with your reasoning. Severity uses the overall score bands on the signal&apos;s own score (high from{" "}
          {LEVELS.high}, elevated from {LEVELS.elevated}).
        </p>
      </header>
      <Suspense>
        <AlertWorkbench />
      </Suspense>
    </main>
  );
}
