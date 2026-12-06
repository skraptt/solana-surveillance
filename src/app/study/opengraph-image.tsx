import { ImageResponse } from "next/og";

import { buildStudy } from "@/lib/calibration/study";
import type { CalRun } from "@/lib/calibration/summary";

import run from "../../../docs/calibration/results.json";

// Share card for /study, built at build time from the same recorded run as the page. No API calls.

const study = buildStudy(run as unknown as CalRun);
const [established, longTail] = study.cohorts;

export const alt = `${longTail.flagged} of ${longTail.scanned} long-tail Solana tokens reached Elevated or High risk signals, against ${established.flagged} of ${established.scanned} established tokens.`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

function Tile({ n, of, label, color }: { n: number; of: number; label: string; color: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: 32, borderRadius: 20, border: "2px solid #27272a" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
        <span style={{ fontSize: 120, fontWeight: 700, color }}>{n}</span>
        <span style={{ fontSize: 48, color: "#a1a1aa" }}>of {of}</span>
      </div>
      <span style={{ fontSize: 30, color: "#e4e4e7" }}>{label}</span>
    </div>
  );
}

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "#0a0a0a", padding: 64, gap: 28 }}>
        <span style={{ fontSize: 26, color: "#2dd4bf", letterSpacing: 2 }}>STUDY · SNAPSHOT {study.startedAt.slice(0, 10)} UTC</span>
        <span style={{ fontSize: 54, fontWeight: 700, color: "#fafafa", lineHeight: 1.15 }}>
          How common are wash-trading patterns in the Solana long tail?
        </span>
        <div style={{ display: "flex", gap: 28 }}>
          <Tile n={longTail.flagged} of={longTail.scanned} label="long-tail tokens: Elevated or High" color="#e76624" />
          <Tile n={established.flagged} of={established.scanned} label="established tokens: Elevated or High" color="#338ced" />
        </div>
        <span style={{ fontSize: 24, color: "#a1a1aa" }}>
          Risk signals, not findings · solana-surveillance.vercel.app/study · Powered by Coingecko API
        </span>
      </div>
    ),
    size,
  );
}
