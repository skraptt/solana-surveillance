// The plain-words summary at the top of a token report: which signals are raised and what each
// one saw, taken from the signals' own summaries. Pure. Adds no number of its own.

import type { Signal, SignalId } from "@/lib/signals/types";

export interface Takeaway {
  raised: { id: SignalId; title: string; text: string }[];
  /** Available signals that are not raised. */
  quiet: number;
  unavailable: { id: SignalId; title: string }[];
}

export function takeaway(signals: Signal[], order: SignalId[]): Takeaway {
  const sorted = [...signals].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return {
    raised: sorted.flatMap((s) => (s.status === "ok" && s.triggered && s.evidence.length > 0 ? [{ id: s.id, title: s.title, text: s.summary }] : [])),
    quiet: sorted.filter((s) => s.status === "ok" && !(s.triggered && s.evidence.length > 0)).length,
    unavailable: sorted.flatMap((s) => (s.status === "unavailable" ? [{ id: s.id, title: s.title }] : [])),
  };
}
