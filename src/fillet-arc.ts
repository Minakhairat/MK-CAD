import { circle3, P } from './geometry';

type Arc = { a: P; b: P; m: P };
const TAU = 2 * Math.PI;
const norm = (x: number) => ((x % TAU) + TAU) % TAU;
const dist = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y);

/**
 * Round the corner where a line and an arc meet at p (p is an end point of both).
 * Finds the circle of radius r tangent to the line and to the arc's circle, touching both
 * inside the line and inside the arc, nearest to the corner. Returns the shortened line end,
 * the shortened arc and the fillet arc. Throws a readable message when no such circle exists.
 */
export function filletLineArc(p: P, lineFar: P, arc: Arc, r: number): { lineEnd: P; arc: Arc; fillet: Arc } {
  if (!(r > 0)) throw new Error('Fillet radius must be greater than 0.');
  const k = circle3(arc.a, arc.b, arc.m); if (!k) throw new Error('Arc is degenerate.');
  const atA = dist(arc.a, p) < 1e-6, atB = dist(arc.b, p) < 1e-6;
  if (!atA && !atB) throw new Error('The arc does not end at the corner.');
  const far = atA ? arc.b : arc.a;
  const L = dist(p, lineFar); if (L < 1e-9) throw new Error('Zero-length line.');
  const u = { x: (lineFar.x - p.x) / L, y: (lineFar.y - p.y) / L }, nrm = { x: -u.y, y: u.x };
  // arc span measured from the corner end
  const ccwFromA = norm(Math.atan2(arc.m.y - k.c.y, arc.m.x - k.c.x) - Math.atan2(arc.a.y - k.c.y, arc.a.x - k.c.x)) <= norm(Math.atan2(arc.b.y - k.c.y, arc.b.x - k.c.x) - Math.atan2(arc.a.y - k.c.y, arc.a.x - k.c.x));
  const angC = (q: P) => Math.atan2(q.y - k.c.y, q.x - k.c.x);
  const dirFromP = atA ? (ccwFromA ? 1 : -1) : (ccwFromA ? -1 : 1); // sign of angular travel from p toward the far end
  const span = norm(dirFromP * (angC(far) - angC(p)));
  type Cand = { F: P; t1: P; t2: P; s: number; d: number };
  const cands: Cand[] = [];
  for (const side of [1, -1]) {
    // centre lies on the line offset by r: F = p + u s + nrm side r
    for (const R2 of [k.r + r, Math.abs(k.r - r)]) {
      if (R2 < 1e-9) continue;
      const w = { x: p.x + nrm.x * side * r - k.c.x, y: p.y + nrm.y * side * r - k.c.y };
      const B = w.x * u.x + w.y * u.y, Cc = w.x * w.x + w.y * w.y - R2 * R2, disc = B * B - Cc;
      if (disc < 0) continue;
      for (const sg of [1, -1]) {
        const s = -B + sg * Math.sqrt(disc);
        const F = { x: p.x + u.x * s + nrm.x * side * r, y: p.y + u.y * s + nrm.y * side * r };
        if (s <= 1e-6 || s >= L - 1e-6) continue;
        const t1 = { x: p.x + u.x * s, y: p.y + u.y * s };
        const dc = dist(F, k.c); if (dc < 1e-9) continue;
        const t2 = { x: k.c.x + ((F.x - k.c.x) / dc) * k.r, y: k.c.y + ((F.y - k.c.y) / dc) * k.r };
        const along = norm(dirFromP * (angC(t2) - angC(p)));
        if (along <= 1e-6 || along >= span - 1e-6) continue;
        cands.push({ F, t1, t2, s, d: dist(F, p) });
      }
    }
  }
  if (!cands.length) throw new Error('No fillet of that radius fits between the line and the arc (try a smaller radius).');
  cands.sort((x, y) => x.d - y.d);
  const c = cands[0];
  // fillet arc a=t1, b=t2 through the middle of the short way round the fillet circle
  const a1 = Math.atan2(c.t1.y - c.F.y, c.t1.x - c.F.x), a2 = Math.atan2(c.t2.y - c.F.y, c.t2.x - c.F.x);
  let dlt = norm(a2 - a1); if (dlt > Math.PI) dlt -= TAU;
  const am = a1 + dlt / 2; const fm = { x: c.F.x + r * Math.cos(am), y: c.F.y + r * Math.sin(am) };
  // shortened arc from t2 to far end, mid point on that span
  const aT = angC(c.t2), sp = norm(dirFromP * (angC(far) - aT)); const amid = aT + dirFromP * (sp / 2);
  const mid = { x: k.c.x + k.r * Math.cos(amid), y: k.c.y + k.r * Math.sin(amid) };
  const newArc: Arc = atA ? { a: c.t2, b: arc.b, m: mid } : { a: arc.a, b: c.t2, m: mid };
  return { lineEnd: c.t1, arc: newArc, fillet: { a: c.t1, b: c.t2, m: fm } };
}

type ArcInfo = { k: { c: P; r: number }; far: P; dirFromP: number; span: number; atA: boolean; arc: Arc };
function arcInfo(p: P, arc: Arc): ArcInfo {
  const k = circle3(arc.a, arc.b, arc.m); if (!k) throw new Error('Arc is degenerate.');
  const atA = dist(arc.a, p) < 1e-6, atB = dist(arc.b, p) < 1e-6; if (!atA && !atB) throw new Error('An arc does not end at the corner.');
  const far = atA ? arc.b : arc.a; const angC = (q: P) => Math.atan2(q.y - k.c.y, q.x - k.c.x);
  const ccwFromA = norm(angC(arc.m) - angC(arc.a)) <= norm(angC(arc.b) - angC(arc.a));
  const dirFromP = atA ? (ccwFromA ? 1 : -1) : (ccwFromA ? -1 : 1);
  return { k, far, dirFromP, span: norm(dirFromP * (angC(far) - angC(p))), atA, arc };
}
/** Round the corner where two arcs meet at p (an end point of both). Circle of radius r tangent to both arcs' circles, touching inside both arcs, nearest to the corner. Returns both shortened arcs and the fillet arc. Throws a readable message when none fits. */
export function filletArcArc(p: P, arc1: Arc, arc2: Arc, r: number): { arc1: Arc; arc2: Arc; fillet: Arc } {
  if (!(r > 0)) throw new Error('Fillet radius must be greater than 0.');
  const A = arcInfo(p, arc1), B = arcInfo(p, arc2);
  const d = dist(A.k.c, B.k.c); if (d < 1e-9) throw new Error('The two arcs are concentric: no fillet between them.');
  const angOf = (I: ArcInfo, q: P) => Math.atan2(q.y - I.k.c.y, q.x - I.k.c.x);
  const along = (I: ArcInfo, q: P) => norm(I.dirFromP * (angOf(I, q) - angOf(I, p)));
  type Cand = { F: P; t1: P; t2: P; dd: number };
  const cands: Cand[] = [];
  for (const sA of [1, -1]) for (const sB of [1, -1]) {
    const ra = A.k.r + sA * r, rb = B.k.r + sB * r; if (ra < 1e-9 || rb < 1e-9) continue;
    const a = (ra * ra - rb * rb + d * d) / (2 * d), h2 = ra * ra - a * a; if (h2 < 0) continue;
    const ux = (B.k.c.x - A.k.c.x) / d, uy = (B.k.c.y - A.k.c.y) / d, h = Math.sqrt(h2);
    for (const sg of [1, -1]) {
      const F = { x: A.k.c.x + ux * a - uy * h * sg, y: A.k.c.y + uy * a + ux * h * sg };
      const da = dist(F, A.k.c), db = dist(F, B.k.c); if (da < 1e-9 || db < 1e-9) continue;
      const t1 = { x: A.k.c.x + ((F.x - A.k.c.x) / da) * A.k.r, y: A.k.c.y + ((F.y - A.k.c.y) / da) * A.k.r };
      const t2 = { x: B.k.c.x + ((F.x - B.k.c.x) / db) * B.k.r, y: B.k.c.y + ((F.y - B.k.c.y) / db) * B.k.r };
      const e1 = along(A, t1), e2 = along(B, t2);
      if (e1 <= 1e-6 || e1 >= A.span - 1e-6 || e2 <= 1e-6 || e2 >= B.span - 1e-6) continue;
      cands.push({ F, t1, t2, dd: dist(F, p) });
    }
  }
  if (!cands.length) throw new Error('No fillet of that radius fits between the two arcs (try a smaller radius).');
  cands.sort((x, y) => x.dd - y.dd); const c = cands[0];
  const a1 = Math.atan2(c.t1.y - c.F.y, c.t1.x - c.F.x), a2 = Math.atan2(c.t2.y - c.F.y, c.t2.x - c.F.x);
  let dl = norm(a2 - a1); if (dl > Math.PI) dl -= TAU; const fm = { x: c.F.x + r * Math.cos(a1 + dl / 2), y: c.F.y + r * Math.sin(a1 + dl / 2) };
  const trim = (I: ArcInfo, t: P): Arc => { const aT = angOf(I, t), sp = norm(I.dirFromP * (angOf(I, I.far) - aT)); const am = aT + I.dirFromP * (sp / 2); const mid = { x: I.k.c.x + I.k.r * Math.cos(am), y: I.k.c.y + I.k.r * Math.sin(am) }; return I.atA ? { a: t, b: I.arc.b, m: mid } : { a: I.arc.a, b: t, m: mid }; };
  return { arc1: trim(A, c.t1), arc2: trim(B, c.t2), fillet: { a: c.t1, b: c.t2, m: fm } };
}

export type ChamferSide = { line: P } | { arc: Arc };
export type ChamferSideOut = { lineEnd: P } | { arc: Arc };
/** Point on the arc, inside its span, at straight distance d from the corner p. */
function chordTrim(p: P, I: ArcInfo, d: number): P {
  const D = dist(I.k.c, p); if (D < 1e-9) throw new Error('Arc is degenerate.');
  const a = (I.k.r * I.k.r - d * d + D * D) / (2 * D), h2 = I.k.r * I.k.r - a * a;
  if (h2 < 0) throw new Error('Chamfer distance is too large for that arc.');
  const ux = (p.x - I.k.c.x) / D, uy = (p.y - I.k.c.y) / D, h = Math.sqrt(h2);
  const ang = (q: P) => Math.atan2(q.y - I.k.c.y, q.x - I.k.c.x);
  let best: P | null = null, be = Infinity;
  for (const sg of [1, -1]) {
    const q = { x: I.k.c.x + ux * a - uy * h * sg, y: I.k.c.y + uy * a + ux * h * sg };
    const e = norm(I.dirFromP * (ang(q) - ang(p)));
    if (e > 1e-6 && e < I.span - 1e-6 && e < be) { be = e; best = q; }
  }
  if (!best) throw new Error('Chamfer distance is too large for that arc.');
  return best;
}
/** Equal-distance chamfer at corner p between two curves (line or arc). d is the straight distance from the corner to each trim point. Returns the trimmed curves and the chamfer end points. */
export function chamferCurves(p: P, s1: ChamferSide, s2: ChamferSide, d: number): { s1: ChamferSideOut; s2: ChamferSideOut; t1: P; t2: P } {
  if (!(d > 0)) throw new Error('The value must be greater than 0.');
  const one = (s: ChamferSide): { out: ChamferSideOut; t: P } => {
    if ('line' in s) {
      const L = dist(s.line, p); if (L < 1e-9) throw new Error('Line has zero length.'); if (d >= L - 1e-6) throw new Error('Chamfer distance is not shorter than the line.');
      const t = { x: p.x + ((s.line.x - p.x) / L) * d, y: p.y + ((s.line.y - p.y) / L) * d }; return { out: { lineEnd: t }, t };
    }
    const I = arcInfo(p, s.arc); const t = chordTrim(p, I, d);
    const ang = (q: P) => Math.atan2(q.y - I.k.c.y, q.x - I.k.c.x); const aT = ang(t), sp = norm(I.dirFromP * (ang(I.far) - aT)); const am = aT + I.dirFromP * (sp / 2);
    const mid = { x: I.k.c.x + I.k.r * Math.cos(am), y: I.k.c.y + I.k.r * Math.sin(am) };
    return { out: { arc: I.atA ? { a: t, b: s.arc.b, m: mid } : { a: s.arc.a, b: t, m: mid } }, t };
  };
  const r1 = one(s1), r2 = one(s2);
  if (dist(r1.t, r2.t) < 1e-9) throw new Error('Chamfer ends coincide.');
  return { s1: r1.out, s2: r2.out, t1: r1.t, t2: r2.t };
}
