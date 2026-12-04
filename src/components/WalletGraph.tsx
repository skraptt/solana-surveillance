"use client";

import { useMemo, useState } from "react";

import { shortAddress, solscanAccount, solscanTx } from "@/lib/format";
import { forceLayout } from "@/lib/graph/layout";
import type { GraphEdge, GraphNode, WalletGraph as Graph } from "@/lib/signals/types";

const W = 640;
const H = 360;

const NODE: Record<GraphNode["kind"], { r: number; cls: string; label: string }> = {
  flagged: { r: 8, cls: "fill-orange-500 stroke-orange-700", label: "Wallet flagged by the trading signals" },
  cosigner: { r: 6, cls: "fill-zinc-300 stroke-zinc-500 dark:fill-zinc-600 dark:stroke-zinc-400", label: "Co-signer outside the flagged set" },
  funder: { r: 6, cls: "fill-sky-500 stroke-sky-700", label: "First funder" },
};

const EDGE: Record<GraphEdge["type"], { cls: string; dash?: string; label: string }> = {
  "co-signed": { cls: "stroke-red-600", label: "Co-signed the same transaction" },
  transfer: { cls: "stroke-violet-600", dash: "6 4", label: "Direct SOL transfer" },
  funded: { cls: "stroke-sky-600", dash: "2 3", label: "First incoming SOL (funding)" },
};

/** The linked-wallets graph. Every node opens the account on Solscan, every edge the transaction. */
export function WalletGraph({ graph }: { graph: Graph }) {
  const [hover, setHover] = useState<string | null>(null);
  const pos = useMemo(
    () =>
      forceLayout(
        graph.nodes.map((n) => n.id),
        graph.edges,
        { width: W, height: H },
      ),
    [graph],
  );
  if (graph.edges.length === 0) return null;

  const linked = new Set(graph.edges.flatMap((e) => [e.from, e.to]));
  const hovered = hover ? new Set(graph.edges.filter((e) => e.from === hover || e.to === hover).flatMap((e) => [e.from, e.to])) : null;
  const usedEdgeTypes = [...new Set(graph.edges.map((e) => e.type))];
  const usedNodeKinds = [...new Set(graph.nodes.map((n) => n.kind))];

  return (
    <figure className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
        role="img"
        aria-label={`Graph of ${graph.nodes.length} accounts and ${graph.edges.length} on-chain links`}
      >
        {graph.edges.map((e, i) => {
          const a = pos.get(e.from);
          const b = pos.get(e.to);
          if (!a || !b) return null;
          const dim = hovered && !(hovered.has(e.from) && hovered.has(e.to));
          return (
            <a key={i} href={solscanTx(e.tx)} target="_blank" rel="noopener noreferrer">
              <title>{`${EDGE[e.type].label}: ${shortAddress(e.from)} – ${shortAddress(e.to)}${e.sol ? `, ${e.sol} SOL` : ""}. Opens the transaction on Solscan.`}</title>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                className={EDGE[e.type].cls}
                strokeWidth={2}
                strokeDasharray={EDGE[e.type].dash}
                opacity={dim ? 0.15 : 0.8}
              />
            </a>
          );
        })}
        {graph.nodes.map((n) => {
          const p = pos.get(n.id);
          if (!p) return null;
          const style = NODE[n.kind];
          const dim = (hovered && !hovered.has(n.id)) || !linked.has(n.id);
          return (
            <a
              key={n.id}
              href={solscanAccount(n.id)}
              target="_blank"
              rel="noopener noreferrer"
              onMouseEnter={() => setHover(n.id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(n.id)}
              onBlur={() => setHover(null)}
            >
              <title>{`${n.id}\n${style.label}. Opens the account on Solscan.`}</title>
              <circle cx={p.x} cy={p.y} r={style.r} className={style.cls} strokeWidth={1.5} opacity={dim ? 0.35 : 1} />
              {hover === n.id ? (
                <text x={p.x + 10} y={p.y - 10} className="fill-zinc-900 font-mono text-[11px] dark:fill-zinc-100">
                  {shortAddress(n.id)}
                </text>
              ) : null}
            </a>
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
        {usedNodeKinds.map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden>
              <circle cx="6" cy="6" r="5" className={NODE[k].cls} strokeWidth={1.5} />
            </svg>
            {NODE[k].label}
          </span>
        ))}
        {usedEdgeTypes.map((t) => (
          <span key={t} className="flex items-center gap-1.5">
            <svg width="20" height="8" aria-hidden>
              <line x1="0" y1="4" x2="20" y2="4" className={EDGE[t].cls} strokeWidth={2} strokeDasharray={EDGE[t].dash} />
            </svg>
            {EDGE[t].label}
          </span>
        ))}
        <span>Hover a node to highlight its links; click a node or a line to open it on Solscan.</span>
      </figcaption>
    </figure>
  );
}
