// Point-to-point distance: which end of a line a pick landed on, the distance between two picked points, where the
// label sits and how it reads. The solver drives it with a p2p_distance between the two chosen end points.
import type { P } from './geometry';
import { refLabel } from './dim-ref';
export type Seg = { a: P; b: P };
/** The end of the line nearest the pick: 0 for a, 1 for b. A pick exactly halfway goes to a, so the answer is stable. */
export const nearestEnd = (l: Seg, p: P): number => (Math.hypot(p.x - l.a.x, p.y - l.a.y) <= Math.hypot(p.x - l.b.x, p.y - l.b.y) ? 0 : 1);
/** The point at one end of a line. */
export const endPoint = (l: Seg, e: number): P => (e ? l.b : l.a);
/** The distance between two picked points. */
export const ppDist = (p: P, q: P): number => Math.hypot(q.x - p.x, q.y - p.y);
/** Where the label sits by default: halfway between the two points. */
export const ppAnchor = (p: P, q: P): P => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
/** The label as drawn: the number with trailing zeros dropped, in parentheses when the dimension only reads the shape. */
export const ppText = (d: number, ref?: boolean): string => refLabel(String(+d.toFixed(3)), ref === true);
/** The line end nearest a pick, as a line index and an end, or null when no end is within the limit. */
export const pickEnd = (p: P, lines: Seg[], lim: number): { i: number; e: number } | null => { let best: { i: number; e: number } | null = null, bd = lim; lines.forEach((l, i) => { for (const e of [0, 1]) { const q = endPoint(l, e); const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = { i, e }; } } }); return best; };
