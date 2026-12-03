/**
 * Deleting one dimension. A dimension the user cannot take off a sketch is a trap: the sketch keeps obeying a
 * number the user no longer wants, and the only way out is to delete the shape. Deleting a dimension removes it
 * and the constraint it put on the solver, so the shape is free again; undo puts both back.
 *
 * Radius and diameter dimensions set the shape's own size rather than a solver constraint, so nothing is
 * removed for them beyond the dimension itself.
 */

export type DimRec = { e: unknown; e2?: unknown; w: string; ea?: number; eb?: number };
export type ConRec = { k: string; l: unknown; m?: unknown };

/** The solver constraint a dimension of this kind put on the sketch, or null when the dimension holds nothing. */
export const heldBy = (w: string): string | null => (w === 'len' ? 'len' : w === 'ang' ? 'ang' : w === 'pp' ? 'pdist' : null);

/** True when this dimension is the one being deleted: same shapes, same width, same ends. An angle or a
 *  distance between two shapes matches whichever shape was clicked first. */
export function sameDim(d: DimRec, t: DimRec): boolean {
  if (d.w !== t.w) return false;
  if (t.e2 === undefined) return d.e === t.e && d.e2 === undefined;
  const forward = d.e === t.e && d.e2 === t.e2 && d.ea === t.ea && d.eb === t.eb;
  const back = d.e === t.e2 && d.e2 === t.e && d.ea === t.eb && d.eb === t.ea;
  return forward || back;
}

/** Delete one dimension and the constraint it held. Returns the new lists, whether anything was removed, and the
 *  kind that was removed so the message can name it. */
export function dropDim<T extends DimRec, C extends ConRec>(dims: T[], cons: C[], t: DimRec): { dims: T[]; cons: C[]; removed: boolean; kind: string } {
  const out = dims.filter((d) => !sameDim(d, t));
  const removed = out.length !== dims.length;
  if (!removed) return { dims, cons, removed, kind: t.w };
  const k = heldBy(t.w);
  if (!k) return { dims: out, cons, removed, kind: t.w };
  const holdsIt = (c: C) => {
    if (c.k !== k) return false;
    if (t.e2 === undefined) return c.l === t.e && c.m === undefined;
    return (c.l === t.e && c.m === t.e2) || (c.l === t.e2 && c.m === t.e);
  };
  return { dims: out, cons: cons.filter((c) => !holdsIt(c)), removed, kind: t.w };
}
