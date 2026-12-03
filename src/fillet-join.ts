/**
 * The relations a drawn fillet needs so that it stays joined.
 * A fillet trims two lines and drops an arc between them. If nothing is stored, the three pieces
 * only touch by position: the next dimension that moves a line pulls the profile apart at the seam.
 * These are the values for the "arc end on a line end" relation, one per line:
 * (arc end 0/1 << 1) | (line end 0/1), the same encoding the relation itself uses.
 */
import { circle3 } from './geometry';

export type P = { x: number; y: number };

/** For each line, the relation value that pins the arc end to the line end it was cut to, or null. */
export function filletJoins(arc: { a: P; b: P }, lines: { a: P; b: P }[], tol = 1e-6): (number | null)[] {
  const near = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y) <= tol;
  return lines.map((ln) => {
    for (const le of [0, 1] as const) {
      for (const ae of [0, 1] as const) {
        if (near(ae === 0 ? arc.a : arc.b, le === 0 ? ln.a : ln.b)) return (ae << 1) | le;
      }
    }
    return null;
  });
}

/** The arcs whose radius a change would alter, so a fillet can be refused instead of quietly losing its radius. */
export function changedArcRadii(
  before: { t?: string; a?: P; b?: P; m?: P }[],
  after: { t?: string; a?: P; b?: P; m?: P }[],
  keep: unknown[] = [],
  tol = 1e-6,
): { i: number; was: number; now: number }[] {
  const out: { i: number; was: number; now: number }[] = [];
  for (let i = 0; i < after.length; i++) {
    const b = before[i], a = after[i];
    if (!b || !a || a.t !== 'arc' || b.t !== 'arc' || keep.includes(a)) continue;
    if (!a.a || !a.b || !a.m || !b.a || !b.b || !b.m) continue;
    const k1 = circle3(b.a, b.b, b.m), k2 = circle3(a.a, a.b, a.m);
    if (k1 && k2 && Math.abs(k1.r - k2.r) > tol) out.push({ i, was: k1.r, now: k2.r });
  }
  return out;
}
