/**
 * The relations a drawn fillet needs so that it stays joined.
 * A fillet trims two lines and drops an arc between them. If nothing is stored, the three pieces
 * only touch by position: the next dimension that moves a line pulls the profile apart at the seam.
 * These are the values for the "arc end on a line end" relation, one per line:
 * (arc end 0/1 << 1) | (line end 0/1), the same encoding the relation itself uses.
 */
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
