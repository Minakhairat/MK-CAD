// 2D geometric constraints on sketch lines, solved with planegcs (FreeCAD's solver). The wrapper is injected so Node tests and the browser share this code.
import type { P } from './geometry';
import { angleAtDeg, solverAngleDeg } from './dim-angle';
export type L = { a: P; b: P };
export type Con = { k: 'h' | 'v' | 'par' | 'perp' | 'eq' | 'len' | 'fix' | 'coin' | 'tanlc' | 'tancc' | 'conc' | 'eqr' | 'rad' | 'tanla' | 'aconc' | 'aeqr' | 'aend' | 'col' | 'sym' | 'ang' | 'pdist'; l: L; m?: L; n?: L; v?: number; ea?: number; eb?: number };
export const LINE_KINDS: string[] = ['h', 'v', 'par', 'perp', 'eq', 'len', 'fix', 'coin', 'col', 'sym', 'ang', 'pdist'];
type W = { clear_data: () => void; push_primitives_and_params: (p: any[]) => void; solve: () => number; apply_solution: () => void; has_gcs_conflicting_constraints?: () => boolean; sketch_index: { get_primitives: () => any[] }; gcs?: { dof?: () => number } };

/** Solve the constraints over all lines. Shared end points (same coordinates) stay joined. Writes the solution back into the lines. Throws when the constraints cannot all be met. */
/** Number of redundant constraints reported by the solver on the last successful solveLines call (constraints that add nothing). */
export let lastRedundant = 0;
export function solveLines(w: W, lines: L[], cons: Con[], tol = 1e-6): number {
  const pts: P[] = []; const key = (p: P) => { const i = pts.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) <= tol); if (i >= 0) return i; pts.push({ x: p.x, y: p.y }); return pts.length - 1; };
  const ends = lines.map((l) => [key(l.a), key(l.b)]);
  const prims: any[] = pts.map((p, i) => ({ id: `p${i}`, type: 'point', x: p.x, y: p.y, fixed: false }));
  lines.forEach((_, i) => prims.push({ id: `l${i}`, type: 'line', p1_id: `p${ends[i][0]}`, p2_id: `p${ends[i][1]}` }));
  cons.forEach((c, n) => {
    if (!LINE_KINDS.includes(c.k)) return; // circle constraints are solved by circle-solver-core
    const i = lines.indexOf(c.l), j = c.m ? lines.indexOf(c.m) : -1, q = c.n ? lines.indexOf(c.n) : -1; if (i < 0 || (c.m && j < 0) || (c.n && q < 0)) return;
    const id = `c${n}`;
    if (c.k === 'coin') { const v = c.v ?? 0; const p1 = ends[i][v >> 1 & 1], p2 = ends[j][v & 1]; if (p1 !== p2) prims.push({ id, type: 'p2p_coincident', p1_id: `p${p1}`, p2_id: `p${p2}` }); return; } // v encodes which end of each line: bit1 = end of l, bit0 = end of m
    if (c.k === 'fix') { for (const q of ends[i]) prims[q].fixed = true; return; }
    if (c.k === 'sym') { if (q < 0 || j < 0) return; for (const t of [0, 1]) if (ends[i][t] !== ends[j][t]) prims.push({ id: `${id}s${t}`, type: 'p2p_symmetric_ppl', p1_id: `p${ends[i][t]}`, p2_id: `p${ends[j][t]}`, l_id: `l${q}` }); return; } // line l and line m mirror each other across the infinite line n (end 1 to end 1, end 2 to end 2)
    if (c.k === 'col') { prims.push({ id: `${id}a`, type: 'point_on_line_pl', p_id: `p${ends[j][0]}`, l_id: `l${i}` }, { id: `${id}b`, type: 'point_on_line_pl', p_id: `p${ends[j][1]}`, l_id: `l${i}` }); return; }
    if (c.k === 'len') prims.push({ id, type: 'p2p_distance', p1_id: `p${ends[i][0]}`, p2_id: `p${ends[i][1]}`, distance: c.v });
    else if (c.k === 'pdist') prims.push({ id, type: 'p2p_distance', p1_id: `p${ends[i][c.ea ?? 0]}`, p2_id: `p${ends[j][c.eb ?? 0]}`, distance: c.v }); // a distance between a chosen end of one line and a chosen end of another
    else if (c.k === 'ang') prims.push({ id, type: 'l2l_angle_ll', l1_id: `l${i}`, l2_id: `l${j}`, angle: (solverAngleDeg(lines[i], lines[j], c.v ?? 0) * Math.PI) / 180 }); // v is the corner angle in degrees; the solver measures between the lines' directions
    else if (c.k === 'h') prims.push({ id, type: 'horizontal_l', l_id: `l${i}` });
    else if (c.k === 'v') prims.push({ id, type: 'vertical_l', l_id: `l${i}` });
    else prims.push({ id, type: c.k === 'par' ? 'parallel' : c.k === 'perp' ? 'perpendicular_ll' : 'equal_length', l1_id: `l${i}`, l2_id: `l${j}` });
  });
  w.clear_data(); w.push_primitives_and_params(prims);
  const status = w.solve(); // 0 = success
  const bad = w.has_gcs_conflicting_constraints?.() ?? false;
  w.apply_solution();
  const out = w.sketch_index.get_primitives().filter((p: any) => p.type === 'point');
  const sol = pts.map((_, i) => out.find((p: any) => p.id === `p${i}`));
  if (status !== 0 || bad || sol.some((p) => !p || !isFinite(p.x) || !isFinite(p.y))) throw new Error('These constraints conflict or cannot all be satisfied together.');
  const len0 = lines.map((l) => Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y));
  const collapsed = lines.some((_, i) => len0[i] > 1e-6 && Math.hypot(sol[ends[i][1]].x - sol[ends[i][0]].x, sol[ends[i][1]].y - sol[ends[i][0]].y) < 1e-6);
  if (collapsed) throw new Error('These constraints would collapse a line to a point. Remove one of them.');
  // planegcs can drop a driving value it cannot satisfy without reporting a conflict: a distance between two fully
  // fixed points is the plain case. Read the values back from the solution, so a sketch that cannot hold them is
  // refused instead of reported as solved.
  const holds = (got: number, want: number, tol: number) => Math.abs(got - want) <= Math.max(tol, Math.abs(want) * 1e-4);
  for (const c of cons) {
    const i2 = lines.indexOf(c.l), j2 = c.m ? lines.indexOf(c.m) : -1; if (i2 < 0 || c.v === undefined) continue;
    if (c.k === 'len') { const p1 = sol[ends[i2][0]], p2 = sol[ends[i2][1]]; if (!holds(Math.hypot(p2.x - p1.x, p2.y - p1.y), c.v, 1e-3)) throw new Error('These constraints conflict or cannot all be satisfied together.'); }
    if (c.k === 'pdist' && j2 >= 0) { const p1 = sol[ends[i2][c.ea ?? 0]], p2 = sol[ends[j2][c.eb ?? 0]]; if (!holds(Math.hypot(p2.x - p1.x, p2.y - p1.y), c.v, 1e-3)) throw new Error('These constraints conflict or cannot all be satisfied together.'); }
    if (c.k === 'ang' && j2 >= 0) { const A = { a: sol[ends[i2][0]], b: sol[ends[i2][1]] }, B = { a: sol[ends[j2][0]], b: sol[ends[j2][1]] }; if (!holds(angleAtDeg(A, B), c.v, 1e-2)) throw new Error('These constraints conflict or cannot all be satisfied together.'); }
  }
  lines.forEach((l, i) => { l.a = { x: sol[ends[i][0]].x, y: sol[ends[i][0]].y }; l.b = { x: sol[ends[i][1]].x, y: sol[ends[i][1]].y }; });
  try { const g = (w as any).gcs; lastRedundant = g?.has_redundant?.() ? (g.get_redundant?.()?.size?.() ?? 1) : 0; } catch { lastRedundant = 0; }
  const dof = w.gcs?.dof?.(); return typeof dof === 'number' && isFinite(dof) ? dof : -1; // degrees of freedom left in the line end points (-1 when the solver gives none)
}
