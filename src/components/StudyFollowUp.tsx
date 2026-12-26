import {
  liveAtScan,
  outcomeGroups,
  outcomeText,
  splitBySignal,
  type FollowUp,
  type FollowUpRow,
  type Outcome,
} from "@/lib/calibration/followup";
import { formatUsd } from "@/lib/format";

import { CoinGeckoAttribution } from "./links";

// The follow-up section of /study: what happened to the scanned tokens since. Every number comes from
// the recorded follow-up (docs/calibration/followup.json).

const utc = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;

const TONE: Record<Outcome, string> = {
  emptied: "text-red-700 dark:text-red-400",
  collapsed: "text-amber-700 dark:text-amber-400",
  trading: "text-emerald-700 dark:text-emerald-400",
  unknown: "text-zinc-500",
};

function Row({ r }: { r: FollowUpRow }) {
  return (
    <tr className="border-t border-zinc-100 dark:border-zinc-900">
      <td className="py-1.5 pr-3 font-medium">
        <a className="underline decoration-zinc-300 dark:decoration-zinc-700" href={`https://solscan.io/token/${r.address}`} target="_blank" rel="noopener noreferrer">
          {r.symbol}
        </a>
      </td>
      <td className="py-1.5 pr-3 capitalize">{r.level ?? "–"}</td>
      <td className="py-1.5 pr-3">{r.raised.includes("self-trading") ? "raised" : "–"}</td>
      <td className={`py-1.5 pr-3 font-medium ${TONE[r.outcome]}`}>{outcomeText(r)}</td>
      <td className="py-1.5 text-xs whitespace-nowrap">
        {r.removal ? (
          <a className="text-teal-700 underline dark:text-teal-400" href={`https://solscan.io/tx/${r.removal.tx}`} target="_blank" rel="noopener noreferrer">
            {formatUsd(r.removal.usd)}, {utc(r.removal.at)} UTC
          </a>
        ) : (
          "–"
        )}
      </td>
    </tr>
  );
}

export function StudyFollowUp({ f }: { f: FollowUp }) {
  const groups = outcomeGroups(f);
  const longTail = f.rows.filter((r) => r.cohort === "long-tail");
  const all = splitBySignal(longTail, "self-trading");
  const live = splitBySignal(liveAtScan(longTail), "self-trading");
  const before = longTail.filter((r) => r.endedBeforeScan === true).length;
  const lastHours = Math.max(...longTail.map((r) => r.hoursAfterScan ?? 0));
  const low = groups.find((g) => g.id === "low")!.counts;

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-wide text-teal-700 uppercase dark:text-teal-400">
          Follow-up · checked {utc(f.checkedAt)} UTC
        </span>
        <h2 className="text-xl font-semibold tracking-tight">What happened to these tokens {f.days} days later?</h2>
        <p className="max-w-3xl text-sm text-zinc-700 dark:text-zinc-300">
          Of the {all.raised.total} long-tail tokens that raised the self-trading signal, {all.raised.emptied} now have an emptied main pool. Of the{" "}
          {all.notRaised.total} that did not raise it, {all.notRaised.emptied} do. In {before} cases the pool was already empty when we scanned.
          Counting only pools that were not, it is {live.raised.emptied} of {live.raised.total} against {live.notRaised.emptied} of{" "}
          {live.notRaised.total}, and their last trades came within {Math.ceil(lastHours)} hours of the scan.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-zinc-500">
            <tr>
              <th className="py-1.5 pr-3 font-medium">Level at scan</th>
              <th className="py-1.5 pr-3 text-right font-medium">Tokens</th>
              <th className="py-1.5 pr-3 text-right font-medium">Pool emptied</th>
              <th className="py-1.5 pr-3 text-right font-medium">Price down 80%+</th>
              <th className="py-1.5 text-right font-medium">Still trading</th>
            </tr>
          </thead>
          <tbody>
            {groups.map(({ id, label, counts: c }) => (
              <tr key={id} className="border-t border-zinc-100 dark:border-zinc-900">
                <td className="py-1.5 pr-3">{label}</td>
                <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{c.total}</td>
                <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{c.emptied}</td>
                <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{c.collapsed}</td>
                <td className="py-1.5 text-right font-mono tabular-nums">
                  {c.trading}
                  {c.unknown ? ` (${c.unknown} no data)` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-2 text-sm text-zinc-700 dark:text-zinc-300">
        <h3 className="font-semibold">What this cannot show</h3>
        <ul className="flex list-disc flex-col gap-1.5 pl-5">
          <li>
            <strong>That the signal predicts anything.</strong> It is one day of scans and {live.raised.total} pools emptied after them, and we
            noticed the self-trading split after looking at the data. It needs a test on new tokens.
          </li>
          <li>
            <strong>That the groups are alike.</strong> Only {low.total} long-tail tokens scored Low, and they were mostly larger than the flagged
            ones. Small new tokens often fail whatever their trading looks like. Some pools may also share an operator, which we did not check.
          </li>
          <li>
            <strong>Why a pool was emptied.</strong> An emptied pool or a collapsed price is an outcome, not a finding of manipulation.
          </li>
        </ul>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-zinc-600 select-none dark:text-zinc-400">Show all {longTail.length} long-tail tokens</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-xs text-zinc-500">
              <tr>
                <th className="py-1.5 pr-3 font-medium">Token</th>
                <th className="py-1.5 pr-3 font-medium">Level at scan</th>
                <th className="py-1.5 pr-3 font-medium">Self-trading</th>
                <th className="py-1.5 pr-3 font-medium">Outcome</th>
                <th className="py-1.5 font-medium">Largest liquidity removal</th>
              </tr>
            </thead>
            <tbody>
              {longTail.map((r) => (
                <Row key={r.address} r={r} />
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <p className="text-xs text-zinc-500">
        Main pool: the token&apos;s deepest pool today that already existed at the scan. Emptied: its SOL vault holds under 0.01 SOL, read from the
        Solana ledger. Price: last minute candle before the scan against the latest one in the same pool. Removals are listed from $1,000 and
        count both sides of the pool. {f.apiRequests} CoinGecko requests, recorded by <span className="font-mono">npm run followup</span>.
      </p>
      <CoinGeckoAttribution />
    </section>
  );
}
