/**
 * A dimension must not tear a profile apart. MK CAD stores no coincident relation, so moving one
 * shape's end can leave its neighbour behind and open a gap that the old code then reported as
 * "Dimension set". This module answers one question: after the change, do the shapes still meet
 * where they met before?
 */

export type Pt = { x: number; y: number };
type Ent = { t?: string; a?: Pt; b?: Pt; [k: string]: unknown };

/** The two ends of a shape that can meet another shape's end. */
export function endsOf(e: Ent): Pt[] {
  if (e.t === 'line' || e.t === 'arc') return [e.a, e.b].filter((p): p is Pt => !!p && typeof p.x === 'number' && typeof p.y === 'number');
  return [];
}

/** How many pairs of ends, from two different shapes, sit on the same point. */
export function joints(list: Ent[], tol = 1e-6): number {
  const pts: Array<{ p: Pt; i: number }> = [];
  list.forEach((e, i) => endsOf(e).forEach((p) => pts.push({ p, i })));
  let n = 0;
  for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) {
    if (pts[a].i === pts[b].i) continue;
    if (Math.abs(pts[a].p.x - pts[b].p.x) <= tol && Math.abs(pts[a].p.y - pts[b].p.y) <= tol) n++;
  }
  return n;
}

const entsOf = (v: unknown): Ent[] | null => {
  if (Array.isArray(v)) return v as Ent[];
  const ents = (v as { ents?: unknown } | null)?.ents;
  return Array.isArray(ents) ? (ents as Ent[]) : null;
};

/**
 * The words to refuse with, or null when nothing that used to meet has come apart.
 * `before` may be the sketch itself or the whole sketch snapshot.
 */
export function tornBy(before: unknown, after: Ent[], tol = 1e-6): string | null {
  const b = entsOf(before);
  if (!b) return null;
  const was = joints(b, tol);
  if (!was) return null;
  const now = joints(after, tol);
  if (now >= was) return null;
  const lost = was - now;
  return `Dimension refused: it would pull the profile apart at ${lost} point${lost === 1 ? '' : 's'} where two shapes meet, leaving a gap. Nothing changed.`;
}
