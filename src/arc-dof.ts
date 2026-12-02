import { circle3, P } from './geometry';

export type DArc = { a: P; b: P; m: P };
export type FixedLine = { a: P; b: P };
export type ArcRel =
  | { k: 'aconc'; arc: number; ref: number | { c: P; r: number } }
  | { k: 'aeqr'; arc: number; ref: number | { c: P; r: number } }
  | { k: 'tanla'; arc: number; line: FixedLine }
  | { k: 'aend'; arc: number; end: 0 | 1; at: P }
  | { k: 'rad'; arc: number; value: number };
export type ArcDof = { arcs: number; params: number; equations: number; rank: number; dof: number; redundant: number };
const TAU = 2 * Math.PI;
const norm = (x: number) => ((x % TAU) + TAU) % TAU;

/**
 * Degrees of freedom of the ARCS only, with every line held fixed (line DOF is counted separately).
 * Each arc has 5 parameters (centre x, centre y, radius, start angle, end angle). The stored arc relations
 * are residual equations; DOF = parameters - rank of their Jacobian at the current geometry (numeric, Gaussian elimination).
 * redundant = equations - rank (relations that add nothing). Dimensions other than radius are not counted.
 */
export function arcDof(arcs: DArc[], rels: ArcRel[]): ArcDof {
  const n = arcs.length; const x0: number[] = [];
  for (const a of arcs) {
    const k = circle3(a.a, a.b, a.m); if (!k) throw new Error('An arc is degenerate.');
    x0.push(k.c.x, k.c.y, k.r, Math.atan2(a.a.y - k.c.y, a.a.x - k.c.x), Math.atan2(a.b.y - k.c.y, a.b.x - k.c.x));
  }
  const sgnMap = new Map<ArcRel, number>();
  const sgn = (r: ArcRel) => sgnMap.get(r) ?? 1;
  for (const r of rels) if (r.k === 'tanla') { const l = r.line, ll = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y) || 1; const d0 = (-(l.b.y - l.a.y) * (x0[5 * r.arc] - l.a.x) + (l.b.x - l.a.x) * (x0[5 * r.arc + 1] - l.a.y)) / ll; sgnMap.set(r, d0 < 0 ? -1 : 1); }
  // When the arc end is pinned on the line (Coincident), 'centre-to-line distance = radius' has a zero gradient there, so a
  // rank test would call the Tangent redundant. At that end Tangent means: the centre lies on the perpendicular to the line through the end.
  const tanEnd = (r: Extract<ArcRel, { k: 'tanla' }>): P | null => {
    const l = r.line, ll = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y) || 1;
    for (const q of rels) if (q.k === 'aend' && q.arc === r.arc && Math.abs((-(l.b.y - l.a.y) * (q.at.x - l.a.x) + (l.b.x - l.a.x) * (q.at.y - l.a.y)) / ll) < 1e-6) return q.at;
    return null;
  };
  const res = (x: number[]): number[] => {
    const out: number[] = []; const C = (i: number) => ({ x: x[5 * i], y: x[5 * i + 1] }); const R = (i: number) => x[5 * i + 2];
    for (const r of rels) {
      if (r.k === 'aconc') { const rc = typeof r.ref === 'number' ? C(r.ref) : r.ref.c; out.push(C(r.arc).x - rc.x, C(r.arc).y - rc.y); }
      else if (r.k === 'aeqr') out.push(R(r.arc) - (typeof r.ref === 'number' ? R(r.ref) : r.ref.r));
      else if (r.k === 'tanla') { const l = r.line, ll = Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y) || 1; const te = tanEnd(r); if (te) { out.push(((C(r.arc).x - te.x) * (l.b.x - l.a.x) + (C(r.arc).y - te.y) * (l.b.y - l.a.y)) / ll); } else { const d = (-(l.b.y - l.a.y) * (C(r.arc).x - l.a.x) + (l.b.x - l.a.x) * (C(r.arc).y - l.a.y)) / ll; out.push(sgn(r) * d - R(r.arc)); } }
      else if (r.k === 'aend') { const t = x[5 * r.arc + 3 + r.end]; out.push(C(r.arc).x + R(r.arc) * Math.cos(t) - r.at.x, C(r.arc).y + R(r.arc) * Math.sin(t) - r.at.y); }
      else out.push(R(r.arc) - r.value);
    }
    return out;
  };
  const f0 = res(x0), m = f0.length; const J: number[][] = Array.from({ length: m }, () => new Array(5 * n).fill(0));
  for (let j = 0; j < 5 * n; j++) { const h = 1e-6 * Math.max(1, Math.abs(x0[j])); const xp = x0.slice(), xm = x0.slice(); xp[j] += h; xm[j] -= h; const fp = res(xp), fm = res(xm); for (let i = 0; i < m; i++) J[i][j] = (fp[i] - fm[i]) / (2 * h); }
  // rank by Gaussian elimination with full pivoting
  let scale = 0; for (const r of J) for (const v of r) scale = Math.max(scale, Math.abs(v)); const tol = 1e-7 * Math.max(1, scale);
  let rank = 0; const rows = J.map((r) => r.slice()); const usedC = new Set<number>(); const usedR = new Set<number>();
  for (;;) {
    let bi = -1, bj = -1, bv = tol;
    for (let i = 0; i < m; i++) if (!usedR.has(i)) for (let j = 0; j < 5 * n; j++) if (!usedC.has(j) && Math.abs(rows[i][j]) > bv) { bv = Math.abs(rows[i][j]); bi = i; bj = j; }
    if (bi < 0) break; usedR.add(bi); usedC.add(bj); rank++;
    for (let i = 0; i < m; i++) if (i !== bi && !usedR.has(i)) { const f = rows[i][bj] / rows[bi][bj]; for (let j = 0; j < 5 * n; j++) rows[i][j] -= f * rows[bi][j]; }
  }
  void norm;
  return { arcs: n, params: 5 * n, equations: m, rank, dof: 5 * n - rank, redundant: m - rank };
}
