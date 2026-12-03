// Applying a typed dimension to the shape itself. Moved out of the sketch file so the sketch file
// stays small enough to keep growing, and so every case can be checked without a browser.
import { Entity, P, circle3 } from './geometry';
import type { DimW } from './dim-label';
import { dimMovingEnd } from './dim-end';

/** The sketch state a dimension writes into. */
export type DimEnv = { cons: Array<{ k: string; l?: unknown; m?: unknown; v?: number }>; sketch: Entity[] };

export function applyDim(e: Entity, w: DimW, v: number, env: DimEnv): void {
  if (!(v > 0)) throw new Error('Dimension must be greater than 0.');
  if (e.t === 'circle') { e.r = v / 2; return; }
  if (e.t === 'rect') { if (w === 'w') e.b.x = e.a.x + Math.sign(e.b.x - e.a.x || 1) * v; else e.b.y = e.a.y + Math.sign(e.b.y - e.a.y || 1) * v; return; }
  if (e.t === 'line') {
    const L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y); if (L < 1e-12) throw new Error('Zero-length line.');
    // A length dimension drives the end that is free. The end joined to a fillet arc has to stay where it is,
    // or the arc would be dragged with it and its radius would change (which is how R6 used to be lost).
    const joined = (end: 0 | 1) => env.cons.some((c) => (c.k as string) === 'aend' && (c.m as unknown) === e && ((c.v ?? 0) & 1) === end);
    const mv = dimMovingEnd(joined(0), joined(1));
    if (!mv) throw new Error('Dimension refused: both ends of this line are joined to fillet arcs, so changing its length would change their radius. Nothing changed.');
    const from = mv === 'a' ? e.a : e.b, anchor = mv === 'a' ? e.b : e.a, li: 0 | 1 = mv === 'b' ? 1 : 0;
    const old = { ...from }; const nb = { x: anchor.x + ((from.x - anchor.x) / L) * v, y: anchor.y + ((from.y - anchor.y) / L) * v };
    for (const o of env.sketch) { // keep connected end points joined
      if (o === e) continue;
      for (const k of ['a', 'b'] as const) if ((o.t === 'line' || o.t === 'arc') && Math.hypot(o[k].x - old.x, o[k].y - old.y) < 1e-6) {
        // A line end follows by position; an ARC end only when a stored relation says so.
        if (o.t === 'arc' && !env.cons.some((c) => (c.k as string) === 'aend' && (c.l as unknown) === o && (c.m as unknown) === e && ((c.v ?? 0) & 1) === li && ((c.v ?? 0) >> 1 & 1) === (k === 'b' ? 1 : 0))) continue;
        o[k] = { ...nb }; }
    }
    if (mv === 'a') e.a = nb; else e.b = nb; return;
  }
  if (e.t === 'arc') {
    const k = circle3(e.a, e.b, e.m); if (!k) throw new Error('Degenerate arc.');
    const mid = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }; const half = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) / 2;
    if (v < half - 1e-9) throw new Error(`Radius must be at least half the chord (${half.toFixed(3)}).`);
    const h = Math.sqrt(Math.max(0, v * v - half * half)); let nx = k.c.x - mid.x, ny = k.c.y - mid.y; const nl = Math.hypot(nx, ny);
    if (nl < 1e-9) { nx = -(e.b.y - e.a.y); ny = e.b.x - e.a.x; const sgn = nx * (e.m.x - mid.x) + ny * (e.m.y - mid.y) > 0 ? -1 : 1; nx *= sgn; ny *= sgn; }
    const L2 = Math.hypot(nx, ny); nx /= L2; ny /= L2; const c2 = { x: mid.x + nx * h, y: mid.y + ny * h };
    const dx = e.m.x - c2.x, dy = e.m.y - c2.y, dl = Math.hypot(dx, dy) || 1; e.m = { x: c2.x + (dx / dl) * v, y: c2.y + (dy / dl) * v };
  }
}
