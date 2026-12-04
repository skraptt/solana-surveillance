// Deterministic force-directed layout (Fruchterman-Reingold) for the linked-wallets graph.
// Pure and dependency-free: same input, same positions, so the graph does not jump between renders.

export interface LayoutEdge {
  from: string;
  to: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface LayoutOptions {
  width: number;
  height: number;
  iterations?: number;
  padding?: number;
}

export function forceLayout(ids: string[], edges: LayoutEdge[], opts: LayoutOptions): Map<string, Point> {
  const { width, height } = opts;
  const iterations = opts.iterations ?? 300;
  const padding = opts.padding ?? 24;
  const n = ids.length;
  const pos = new Map<string, Point>();
  if (n === 0) return pos;

  const cx = width / 2;
  const cy = height / 2;
  if (n === 1) {
    pos.set(ids[0], { x: cx, y: cy });
    return pos;
  }

  // Start on a circle, in input order: deterministic.
  const r0 = Math.min(width, height) / 3;
  ids.forEach((id, i) => {
    const a = (2 * Math.PI * i) / n;
    pos.set(id, { x: cx + r0 * Math.cos(a), y: cy + r0 * Math.sin(a) });
  });

  const area = (width - 2 * padding) * (height - 2 * padding);
  const k = Math.sqrt(area / n);
  const links = edges.filter((e) => e.from !== e.to && pos.has(e.from) && pos.has(e.to));
  let temp = Math.min(width, height) / 8;
  const cool = temp / (iterations + 1);

  for (let it = 0; it < iterations; it++) {
    const disp = new Map<string, Point>(ids.map((id) => [id, { x: 0, y: 0 }]));
    for (let i = 0; i < n; i++) {
      const a = pos.get(ids[i])!;
      for (let j = i + 1; j < n; j++) {
        const b = pos.get(ids[j])!;
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let d = Math.hypot(dx, dy);
        if (d < 0.01) {
          // Coincident points: separate along a fixed direction derived from the indices.
          dx = Math.cos(i + j);
          dy = Math.sin(i + j);
          d = 0.01;
        }
        const f = (k * k) / d;
        const da = disp.get(ids[i])!;
        const db = disp.get(ids[j])!;
        da.x += (dx / d) * f;
        da.y += (dy / d) * f;
        db.x -= (dx / d) * f;
        db.y -= (dy / d) * f;
      }
    }
    for (const e of links) {
      const a = pos.get(e.from)!;
      const b = pos.get(e.to)!;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d = Math.max(Math.hypot(dx, dy), 0.01);
      const f = (d * d) / k;
      const da = disp.get(e.from)!;
      const db = disp.get(e.to)!;
      da.x -= (dx / d) * f;
      da.y -= (dy / d) * f;
      db.x += (dx / d) * f;
      db.y += (dy / d) * f;
    }
    for (const id of ids) {
      const p = pos.get(id)!;
      const dv = disp.get(id)!;
      // Gentle pull to the centre keeps disconnected parts on screen.
      dv.x += (cx - p.x) * 0.05;
      dv.y += (cy - p.y) * 0.05;
      const d = Math.max(Math.hypot(dv.x, dv.y), 0.01);
      const step = Math.min(d, temp);
      p.x = clamp(p.x + (dv.x / d) * step, padding, width - padding);
      p.y = clamp(p.y + (dv.y / d) * step, padding, height - padding);
    }
    temp = Math.max(temp - cool, 0.5);
  }
  return pos;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
