import { dailyCreditBudget } from "@/lib/coingecko/budgetConfig";
import { REQUEST_LIMIT } from "@/lib/limit/guard";
import { LEVELS, WEIGHTS } from "@/lib/scan/overall";
import { SCREEN } from "@/lib/screen/screen";
import { HOLDERS } from "@/lib/signals/holders";
import { PUMP } from "@/lib/signals/pump";
import { SELF_TRADING } from "@/lib/signals/selfTrading";
import type { SignalId } from "@/lib/signals/types";
import { UNIFORM_SIZES } from "@/lib/signals/uniformSizes";
import { VOLUME_LIQUIDITY } from "@/lib/signals/volumeLiquidity";
import { WALLET_CLUSTER } from "@/lib/signals/walletCluster";
import { EMPTY_BELOW } from "@/lib/solana/poolVaults";
import { TRACE } from "@/lib/solana/trace";

// Every value below is read from the constants the signal code uses, so this page cannot drift from it.

const pct = (x: number) => `${Math.round(x * 100)}%`;

interface Rule {
  id: SignalId;
  title: string;
  annex: string;
  practice: string;
  score: string;
  params: [string, string][];
}

const RULES: Rule[] = [
  {
    id: "self-trading",
    title: "Self-trading round trips",
    annex: "A(c), A(d)",
    practice: "2016/522 Annex II 1.3(a) wash trades; 1.3(c) improper matched orders",
    score: "Flagged wallets' share of USD volume in the window",
    params: [
      ["Round-trip window", `${SELF_TRADING.windowSeconds / 60} min`],
      ["Minimum round trips per wallet", String(SELF_TRADING.minRoundTrips)],
      ["Maximum net position change", `${pct(SELF_TRADING.maxNetRatio)} of what the wallet traded`],
      ["Raised at", `${pct(SELF_TRADING.threshold)} of USD volume`],
    ],
  },
  {
    id: "uniform-sizes",
    title: "Repeated near-identical trade sizes",
    annex: "A(d)",
    practice: "2016/522 Annex II 1.3(a)(i) unusual repetition; 1.3(b) painting the tape",
    score: "Flagged wallets' share of USD volume",
    params: [
      ["Minimum trades per wallet (one quote token)", String(UNIFORM_SIZES.minTrades)],
      ["Same-size tolerance", `±${pct(UNIFORM_SIZES.tolerance)}`],
      ["Minimum share of a wallet's trades at one size", pct(UNIFORM_SIZES.minClusterShare)],
      ["Raised at", `${pct(UNIFORM_SIZES.threshold)} of USD volume`],
    ],
  },
  {
    id: "wallet-cluster",
    title: "Linked wallets",
    annex: "A(c)",
    practice: "2016/522 Annex II 1.3(a): parties acting in concert or collusion",
    score: "Largest linked group ÷ traced wallets (co-signing, direct SOL transfers, shared first funder)",
    params: [
      ["Wallets traced", `up to ${TRACE.maxWallets}`],
      ["Per wallet, configured RPC", `${TRACE.budget.custom.maxTxPerWallet} transactions, ${TRACE.budget.custom.maxHistoryPages} history pages`],
      ["Per wallet, public RPC", `${TRACE.budget.public.maxTxPerWallet} transactions, ${TRACE.budget.public.maxHistoryPages} history page`],
      ["Raised at", `${pct(WALLET_CLUSTER.threshold)} of traced wallets in one group`],
    ],
  },
  {
    id: "volume-liquidity",
    title: "Volume far above liquidity",
    annex: "A(a)",
    practice: "2016/522 Annex II 1.1(a)(i) unusual concentration of transactions",
    score: "log10(24h volume ÷ pool liquidity) ÷ 2: 1× → 0, 10× → 0.5, 100× → 1",
    params: [
      ["Drained-pool floor (no ratio below)", `$${VOLUME_LIQUIDITY.minLiquidityUsd}`],
      ["Almost empty on chain (not counted)", Object.values(EMPTY_BELOW).map((e) => `under ${e.amount} ${e.unit}`).join(", ")],
      ["Raised at", `score ${VOLUME_LIQUIDITY.threshold} (10× daily turnover)`],
    ],
  },
  {
    id: "pump",
    title: "Run-up followed by reversal or liquidity pull",
    annex: "A(e), A(b)",
    practice: "2016/522 Annex II 1.4(c) pump and dump; 1.5a: reversal can be full or partial",
    score: "Larger of: min(rise ÷ full rise, give-back ÷ full give-back), and liquidity removed ÷ reserve",
    params: [
      ["Full price rise", `+${pct(PUMP.fullRise)}`],
      ["Full give-back of the gain", pct(PUMP.fullRetrace)],
      ["Hourly candles needed (else 5-minute)", String(PUMP.minHourlyCandles)],
      ["Minimum seller size in evidence", `$${PUMP.minSellerUsd}`],
      ["Raised at", `score ${PUMP.threshold}`],
    ],
  },
  {
    id: "holders",
    title: "Trading-holder concentration and holder trend",
    annex: "A(b)",
    practice: "2016/522 Annex II 1.2a significant buying or selling position",
    score: "Larger of: concentration in top holders with DEX trades on record, and 7-day holder decline",
    params: [
      ["Top holders considered (pools excluded)", String(HOLDERS.topN)],
      ["Counted towards concentration", "holders with DEX buys or sells on record"],
      ["Concentration scored from / to", `${HOLDERS.concentrationFloorPct}% / ${HOLDERS.concentrationFullPct}% of supply`],
      ["Holder decline for full score", `−${pct(HOLDERS.fullDecline)} in ${HOLDERS.trendDays} days`],
      ["History needed for the trend", `${HOLDERS.minHistoryDays} days`],
      ["Raised at", `score ${HOLDERS.threshold}`],
    ],
  },
];

export default function RulesPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Rules</h1>
        <p className="max-w-4xl text-sm text-zinc-600 dark:text-zinc-400">
          The detection parameters in force, read directly from the code the signals run on. Thresholds are reasoned defaults, not values
          fitted on labelled cases; the{" "}
          <a className="underline" href="https://github.com/skraptt/solana-surveillance/blob/main/docs/methodology.md#12-parameter-register" target="_blank" rel="noopener noreferrer">
            methodology&apos;s parameter register
          </a>{" "}
          gives the rationale and change log for each. Annex I and 2016/522 are used by analogy: most of these tokens are crypto-assets under
          MiCA, not MAR financial instruments.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {RULES.map((r) => (
          <section key={r.id} className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
            <header className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">{r.title}</h2>
              <span className="font-mono text-xs text-zinc-500">
                Annex I {r.annex} · weight {WEIGHTS[r.id]}
              </span>
            </header>
            <p className="text-xs text-zinc-500">{r.practice}</p>
            <p className="text-sm">
              <span className="text-zinc-500">Score: </span>
              {r.score}
            </p>
            <table className="w-full text-sm">
              <tbody>
                {r.params.map(([k, v]) => (
                  <tr key={k} className="border-b border-zinc-100 last:border-0 dark:border-zinc-900">
                    <td className="py-1 pr-3 text-zinc-600 dark:text-zinc-400">{k}</td>
                    <td className="py-1 text-right font-mono tabular-nums">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>

      <section className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-5 text-sm dark:border-zinc-800">
        <h2 className="font-semibold">Overall score, alert severity and screener</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Overall score: weighted mean of the available signals, weights re-normalised over those that could be computed. Elevated from{" "}
            {LEVELS.elevated * 100}/100, High from {LEVELS.high * 100}/100. A prioritisation aid, not a suspicion threshold.
          </li>
          <li>Alert severity: the same bands applied to the raised signal&apos;s own score.</li>
          <li>
            Screener flags (pool-level, no evidence): turnover ≥ {SCREEN.turnover}×, ≥ {SCREEN.tradesPerTrader} trades per trader, 24h price ≥ +
            {SCREEN.priceChangePct}%; no turnover below ${SCREEN.minReserveUsd} liquidity.
          </li>
          <li>Not covered: Annex I A(f) and A(g) need order-book or benchmark data that AMM pools do not have.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-5 text-sm dark:border-zinc-800">
        <h2 className="font-semibold">Usage limits on this deployment</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            {REQUEST_LIMIT.limit} scans per {REQUEST_LIMIT.windowMinutes} minutes per connection (token, wallet and screener pages and their
            APIs).
          </li>
          <li>
            {dailyCreditBudget(process.env.COINGECKO_DAILY_CREDIT_BUDGET).toLocaleString("en-US")} CoinGecko requests per UTC day. Cached
            responses are free. When it is used up, data shows as unavailable with that reason until midnight UTC, never as a default value.
          </li>
          <li>Both are counted in memory per server instance, so they slow down abuse rather than set an exact total.</li>
        </ul>
      </section>
    </main>
  );
}
