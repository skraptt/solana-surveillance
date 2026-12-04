// Display formatting. Inputs are exact decimal strings; rounding happens only here, for display.

import Decimal from "decimal.js";

import type { Unit, Value } from "@/lib/signals/types";

const group = (s: string) => {
  const [int, frac] = s.split(".");
  const neg = int.startsWith("-");
  const digits = neg ? int.slice(1) : int;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}${grouped}${frac ? `.${frac}` : ""}`;
};

/** 1,234 / 12.35 / 0.00003264: large numbers to a fixed scale, small ones to significant digits. */
export function formatNumber(v: string | number, opts: { decimals?: number; sig?: number; trim?: boolean } = {}): string {
  const d = new Decimal(v);
  if (d.isZero()) return "0";
  const abs = d.abs();
  if (abs.gte(1000)) return group(d.toFixed(0));
  if (abs.gte(1)) {
    const fixed = d.toFixed(opts.decimals ?? 2);
    return group(opts.trim && fixed.includes(".") ? fixed.replace(/\.?0+$/, "") : fixed);
  }
  return d.toSignificantDigits(opts.sig ?? 4).toFixed();
}

export function formatUsd(v: string | number | null): string {
  if (v === null || v === "") return "n/a";
  const d = new Decimal(v);
  return `${d.isNeg() ? "-" : ""}$${formatNumber(d.abs().toString())}`;
}

/** Amounts (liquidity, volume): below one cent is shown as "< $0.01", not as a long decimal. */
export function formatUsdAmount(v: string | number | null): string {
  if (v === null || v === "") return "n/a";
  const d = new Decimal(v);
  if (!d.isZero() && d.abs().lt(0.01)) return d.isNeg() ? "> -$0.01" : "< $0.01";
  return formatUsd(v);
}

export function formatPct(v: string | number | null): string {
  if (v === null || v === "") return "n/a";
  const d = new Decimal(v);
  return `${d.abs().gte(100) ? group(d.toFixed(0)) : d.toDecimalPlaces(2).toString()}%`;
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.toISOString().slice(0, 19).replace("T", " ")} UTC`;
}

export const shortAddress = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);
export const solscanAccount = (a: string) => `https://solscan.io/account/${a}`;
export const solscanTx = (s: string) => `https://solscan.io/tx/${s}`;
export const solscanToken = (a: string) => `https://solscan.io/token/${a}`;

/** Text form of a value for non-link units. */
export function formatValue(value: Value, unit: Unit): string {
  if (value === null || value === undefined) return "n/a";
  if (Array.isArray(value)) return value.join(", ");
  switch (unit) {
    case "usd":
      return typeof value === "string" && !/^-?[\d.]+$/.test(value) ? value : formatUsd(value);
    case "pct":
      return typeof value === "string" && !/^-?[\d.]+$/.test(value) ? value : formatPct(value);
    case "ratio":
      return `${formatNumber(value, { decimals: 1 })}x`;
    case "count":
      return typeof value === "number" ? group(String(value)) : String(value);
    case "token":
      return formatNumber(value, { decimals: 4, sig: 6, trim: true });
    case "time":
      return formatTime(String(value));
    default:
      return String(value);
  }
}
