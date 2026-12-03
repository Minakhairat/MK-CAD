// The angle between two sketch lines: the number, the point the label hangs from, and the value the
// solver wants. Pure geometry, so the sketch code stays thin and every case here can be checked
// without a browser.
import type { P } from './geometry';

/** A straight line as its two end points. */
export type Seg = { a: P; b: P };

const dirOf = (s: Seg): P => ({ x: s.b.x - s.a.x, y: s.b.y - s.a.y });
const crossOf = (u: P, v: P) => u.x * v.y - u.y * v.x;
const dotOf = (u: P, v: P) => u.x * v.x + u.y * v.y;
const norm = (p: P): P | null => { const l = Math.hypot(p.x, p.y); return l < 1e-12 ? null : { x: p.x / l, y: p.y / l }; };
const midOf = (s: Seg): P => ({ x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 });

/** Where the two lines meet, or null when they are parallel (or one has no length). */
export function meetPoint(l1: Seg, l2: Seg): P | null {
  const u = dirOf(l1), v = dirOf(l2);
  const den = crossOf(u, v);
  if (Math.abs(den) < 1e-12) return null;
  const t = crossOf({ x: l2.a.x - l1.a.x, y: l2.a.y - l1.a.y }, v) / den;
  return { x: l1.a.x + u.x * t, y: l1.a.y + u.y * t };
}

/** The angle the two lines make where they meet, in degrees from 0 to 180, measured toward the far end
 *  of each line: the angle the drawing shows. Parallel lines measure 0. */
export function angleAtDeg(l1: Seg, l2: Seg): number {
  const m = meetPoint(l1, l2);
  if (!m) { const u = dirOf(l1), v = dirOf(l2); const a = (Math.atan2(Math.abs(crossOf(u, v)), dotOf(u, v)) * 180) / Math.PI; return Math.min(a, 180 - a); }
  const far = (s: Seg): P => (Math.hypot(s.a.x - m.x, s.a.y - m.y) >= Math.hypot(s.b.x - m.x, s.b.y - m.y) ? s.a : s.b);
  const u = norm({ x: far(l1).x - m.x, y: far(l1).y - m.y });
  const v = norm({ x: far(l2).x - m.x, y: far(l2).y - m.y });
  if (!u || !v) return 0;
  return (Math.atan2(Math.abs(crossOf(u, v)), dotOf(u, v)) * 180) / Math.PI;
}

/** The angle to hand the solver. planegcs measures the angle between the two lines' own directions, while
 *  angleAtDeg measures the angle at the corner toward the far end of each line: the two agree when the corner
 *  sits at the same end of both lines, and are 180 apart when it sits at opposite ends. Handing planegcs the
 *  corner angle unconverted made every joined pair look unsatisfiable to the read-back check. */
export function solverAngleDeg(l1: Seg, l2: Seg, theta: number): number {
  const m = meetPoint(l1, l2);
  if (!m) return theta;
  const atA = (s: Seg) => Math.hypot(s.a.x - m.x, s.a.y - m.y) <= Math.hypot(s.b.x - m.x, s.b.y - m.y);
  return atA(l1) === atA(l2) ? theta : 180 - theta;
}

/** The point the angle turns around: where the lines meet, or the middle of the gap between parallel
 *  lines. */
export function angleVertex(l1: Seg, l2: Seg): P {
  const m = meetPoint(l1, l2);
  if (m) return m;
  const p = midOf(l1), q = midOf(l2);
  return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
}

/** Where the label hangs: `r` mm from the vertex along the bisector, so it lands inside the angle and
 *  clear of both lines. Parallel lines put it halfway across the gap. */
export function angleAnchor(l1: Seg, l2: Seg, r: number): P {
  const m = meetPoint(l1, l2);
  if (!m) {
    const u = norm(dirOf(l1)) ?? { x: 1, y: 0 };
    const perp = { x: -u.y, y: u.x };
    const p = midOf(l1), q = midOf(l2), v = angleVertex(l1, l2);
    const sgn = perp.x * (q.x - p.x) + perp.y * (q.y - p.y) >= 0 ? 1 : -1;
    return { x: v.x + perp.x * sgn * r * 0.5, y: v.y + perp.y * sgn * r * 0.5 };
  }
  const far = (s: Seg): P => (Math.hypot(s.a.x - m.x, s.a.y - m.y) >= Math.hypot(s.b.x - m.x, s.b.y - m.y) ? s.a : s.b);
  const u = norm({ x: far(l1).x - m.x, y: far(l1).y - m.y });
  const v = norm({ x: far(l2).x - m.x, y: far(l2).y - m.y });
  let b: P | null = u && v ? norm({ x: u.x + v.x, y: u.y + v.y }) : null;
  if (!b && u) b = { x: -u.y, y: u.x }; // the two directions cancel: step off the line instead
  if (!b) b = { x: 1, y: 0 };
  return { x: m.x + b.x * r, y: m.y + b.y * r };
}

/** planegcs measures angles in radians. */
export const angleRad = (deg: number): number => (deg * Math.PI) / 180;

/** The label as drawn: degrees to three places, in parentheses when the dimension only reads the sketch. */
export const angleText = (deg: number, ref = false): string => { const t = `${+deg.toFixed(3)}\u00B0`; return ref ? `(${t})` : t; };

/** Points along the arc that shows the angle: from the direction of the first line to the direction of
 *  the second, `r` mm from the vertex. Draw a line through them and the angle reads at a glance. */
export function angleArcPoints(l1: Seg, l2: Seg, r: number, steps = 12): P[] {
  const m = angleVertex(l1, l2);
  const far = (s: Seg): P => (Math.hypot(s.a.x - m.x, s.a.y - m.y) >= Math.hypot(s.b.x - m.x, s.b.y - m.y) ? s.a : s.b);
  const u = norm({ x: far(l1).x - m.x, y: far(l1).y - m.y }) ?? { x: 1, y: 0 };
  const v = norm({ x: far(l2).x - m.x, y: far(l2).y - m.y }) ?? { x: 1, y: 0 };
  const a0 = Math.atan2(u.y, u.x);
  let d = Math.atan2(v.y, v.x) - a0;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const out: P[] = [];
  for (let i = 0; i <= steps; i++) { const a = a0 + (d * i) / steps; out.push({ x: m.x + Math.cos(a) * r, y: m.y + Math.sin(a) * r }); }
  return out;
}

/** The angle dimension already on this pair of lines, whichever line was clicked first. Without this, dimensioning
 *  the same corner twice in the other order adds a second dimension and the older one keeps a stale number. */
export type AngDimLike = { e: unknown; e2?: unknown; w: string };
export const angDimFor = <T extends AngDimLike>(dims: T[], e1: unknown, e2: unknown): T | undefined =>
  dims.find((d) => d.w === 'ang' && ((d.e === e1 && d.e2 === e2) || (d.e === e2 && d.e2 === e1)));
