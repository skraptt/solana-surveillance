// STOR draft: a case's evidence arranged after the six sections of the STOR template in the Annex
// to Commission Delegated Regulation (EU) 2025/885. Pure. It fills only what the evidence holds;
// every field only the reporting entity can supply is listed as to be completed, never guessed.

import type { Alert } from "@/lib/alerts/model";
import { CASE_STATUS_LABEL, DECISION_LABEL, type Case } from "@/lib/alerts/cases";
import Decimal from "decimal.js";

import type { AvailableSignal, TxLeg, TxRecord, Value } from "@/lib/signals/types";

export const STOR_BASIS =
  "Draft arranged after the STOR template in the Annex to Commission Delegated Regulation (EU) 2025/885. " +
  "It is not a submission. The reporting entity completes, verifies and submits it to its competent authority (Art. 92(1) MiCA).";

export interface StorTransaction {
  hash: string;
  /** Signals whose evidence cites this transaction. */
  signals: string[];
  wallet: string | null;
  /** Block time, from the trade data or from an evidence row about this one transaction. */
  time: string | null;
  /** Total USD of the legs on the scanned token, or the evidence row's amount. */
  usd: string | null;
  /** Each buy or sell of the scanned token in the transaction, with amount and implied price. */
  legs: TxLeg[];
}

export interface StorWallet {
  address: string;
  /** Why the wallet appears, per signal. */
  roles: string[];
}

export interface StorDraft {
  basis: string;
  generatedAt: string;
  case: { ref: string; title: string; status: string; decision: string | null; assignee: string | null; openedAt: string };
  section1: { toComplete: string[] };
  section2: {
    cryptoAssets: { name: string | null; symbol: string | null; mintAddress: string }[];
    distributedLedger: string;
    tradingPlatform: string;
    pools: { address: string; pair: string | null; dex: string | null }[];
    dataWindows: { signal: string; window: string; from: string | null; to: string | null }[];
    transactions: StorTransaction[];
    toComplete: string[];
  };
  section3: {
    natureOfSuspicion: string;
    indicators: { signal: string; annexI: string[]; score: number; threshold: number; summary: string; limitations: string[] }[];
    analystReasoning: string | null;
    analysisNotes: { at: string; text: string }[];
    toComplete: string[];
  };
  section4: { walletAddresses: StorWallet[]; toComplete: string[] };
  section5: {
    ledger: string;
    linkedWallets: { from: string; to: string; link: string; tx: string | null }[];
    toComplete: string[];
  };
  section6: { attachments: { label: string; url: string }[] };
}

const str = (v: Value | undefined): string | null => (typeof v === "string" ? v : typeof v === "number" ? String(v) : null);

function colsOf(s: AvailableSignal, unit: string) {
  return s.evidenceColumns.filter((c) => c.unit === unit).map((c) => c.key);
}

/** Wallet roles per signal. Top holders are context, not suspected persons, so they are left out. */
const WALLET_ROLE: Partial<Record<AvailableSignal["id"], string>> = {
  "self-trading": "Repeated round trips to a near-flat position (self-trading signal)",
  "uniform-sizes": "Repeated near-identical trade sizes",
  pump: "Large seller or liquidity remover after the run-up",
  "wallet-cluster": "Linked on-chain to other flagged wallets",
};

export function buildStorDraft(c: Case, alerts: Alert[], now: string): StorDraft {
  const members = c.alertIds.map((id) => alerts.find((a) => a.id === id)).filter((a): a is Alert => a !== undefined);
  const signals = members.map((a) => a.signal);

  const assets = new Map<string, StorDraft["section2"]["cryptoAssets"][number]>();
  for (const a of members) assets.set(a.token.address, { name: a.token.name, symbol: a.token.symbol, mintAddress: a.token.address });

  const txs = new Map<string, StorTransaction>();
  const wallets = new Map<string, Set<string>>();
  const pools = new Map<string, StorDraft["section2"]["pools"][number]>();
  const linked: StorDraft["section5"]["linkedWallets"] = [];
  const records = new Map<string, TxRecord>();
  for (const s of signals) for (const r of s.transactions ?? []) if (!records.has(r.hash)) records.set(r.hash, r);

  for (const s of signals) {
    const addrKeys = colsOf(s, "address");
    const txKey = colsOf(s, "tx")[0];
    const txsKey = colsOf(s, "txs")[0];
    const timeKey = colsOf(s, "time")[0];
    const usdKeys = colsOf(s, "usd");
    const role = WALLET_ROLE[s.id];

    for (const row of s.evidence) {
      if (s.id === "volume-liquidity") {
        const p = str(row.pool);
        if (p) pools.set(p, { address: p, pair: str(row.name), dex: str(row.dex) });
        continue;
      }
      const wallet = str(row[addrKeys[0]]);
      if (role) {
        for (const k of addrKeys) {
          const w = str(row[k]);
          if (w) wallets.set(w, (wallets.get(w) ?? new Set()).add(role));
        }
      }
      if (s.id === "wallet-cluster") {
        const from = str(row.from);
        const to = str(row.to);
        if (from && to) linked.push({ from, to, link: str(row.type) ?? "link", tx: str(row.tx) });
      }
      const single = txKey ? str(row[txKey]) : null;
      const many = txsKey && Array.isArray(row[txsKey]) ? (row[txsKey] as string[]) : [];
      for (const hash of [...(single ? [single] : []), ...many]) {
        const prev = txs.get(hash);
        const own = single === hash; // row describes this one transaction
        txs.set(hash, {
          hash,
          signals: [...new Set([...(prev?.signals ?? []), s.title])],
          wallet: prev?.wallet ?? wallet,
          time: prev?.time ?? (own && timeKey ? str(row[timeKey]) : null),
          usd: prev?.usd ?? (own && usdKeys[0] ? str(row[usdKeys[0]]) : null),
          legs: prev?.legs ?? [],
        });
      }
    }
  }

  // Fill time, amount and legs from the trade data where the signal kept it.
  for (const t of txs.values()) {
    const r = records.get(t.hash);
    if (!r) continue;
    t.legs = r.legs;
    t.time ??= r.time;
    t.usd ??= r.legs.reduce((sum, l) => sum.plus(l.usd), new Decimal(0)).toFixed(2);
  }

  const attachments = new Map<string, string>();
  for (const s of signals) for (const src of s.sources) attachments.set(src.url, `${s.title}: ${src.label} (fetched ${src.fetchedAt})`);

  return {
    basis: STOR_BASIS,
    generatedAt: now,
    case: {
      ref: c.ref,
      title: c.title,
      status: CASE_STATUS_LABEL[c.status],
      decision: c.decision ? DECISION_LABEL[c.decision] : null,
      assignee: c.assignee || null,
      openedAt: c.createdAt,
    },
    section1: {
      toComplete: ["Name and LEI of the reporting entity", "Capacity in which it acts", "Contact person and details"],
    },
    section2: {
      cryptoAssets: [...assets.values()],
      distributedLedger: "Solana (mainnet)",
      tradingPlatform: "Outside a trading platform: swaps in on-chain AMM pools",
      pools: [...pools.values()],
      dataWindows: signals.map((s) => ({ signal: s.title, window: s.dataWindow.description, from: s.dataWindow.from, to: s.dataWindow.to })),
      transactions: [...txs.values()],
      toComplete: [
        "Identifier of the crypto-asset (DTI under ISO 24165-2, or equivalent)",
        "Type of crypto-asset (asset-referenced token, e-money token or other)",
        "Execution time, price and volume of any transaction listed without them (open the hash on the ledger)",
        "Whether the token is admitted to trading or a request for admission was made (Art. 86 MiCA)",
      ],
    },
    section3: {
      natureOfSuspicion: "Suspected market manipulation (Art. 91 MiCA). Indicators are described by analogy with MAR Annex I.",
      indicators: signals.map((s) => ({ signal: s.title, annexI: s.annex, score: s.score, threshold: s.threshold, summary: s.summary, limitations: s.limitations })),
      analystReasoning: c.reason ?? null,
      analysisNotes: c.history.filter((h) => h.kind === "note" && h.text).map((h) => ({ at: h.at, text: h.text! })),
      toComplete: ["Reasons for the suspicion in the reporting entity's own words, based on facts and analysis (Art. 5(2) of 2025/885)"],
    },
    section4: {
      walletAddresses: [...wallets.entries()].map(([address, roles]) => ({ address, roles: [...roles] })),
      toComplete: [
        "Identity of the suspected person(s) where known: name, date of birth, national ID, address, client identifier (only from the firm's own client records)",
        "Relationship of the person with the reporting entity",
      ],
    },
    section5: {
      ledger: "Public, permissionless distributed ledger; transactions are visible on-chain",
      linkedWallets: linked,
      toComplete: ["Whether orders went through a public or private mempool", "Other persons involved, where identified", "Client's trading history"],
    },
    section6: { attachments: [...attachments.entries()].map(([url, label]) => ({ label, url })) },
  };
}
