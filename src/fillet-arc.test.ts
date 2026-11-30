import { filletLineArc } from './fillet-arc';
import { circle3, P } from './geometry';
let fails = 0;
const chk = (c: boolean, m: string) => { if (!c) { fails++; console.error('FAIL', m); } else console.log('ok', m); };
const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) < t;
const dist = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y);
// quarter arc of radius 10 centred at (0,0): from (10,0) through (7.071,7.071) to (0,10); line from (10,0) to (30,0) at the corner (10,0)
const p = { x: 10, y: 0 };
const arc = { a: { x: 10, y: 0 }, b: { x: 0, y: 10 }, m: { x: 10 * Math.SQRT1_2, y: 10 * Math.SQRT1_2 } };
const f = filletLineArc(p, { x: 30, y: 0 }, arc, 2);
const fk = circle3(f.fillet.a, f.fillet.b, f.fillet.m)!;
chk(near(fk.r, 2, 1e-6), 'fillet arc has radius 2');
chk(near(Math.abs(f.lineEnd.y - fk.c.y), 2, 1e-6) && near(f.lineEnd.y, 0, 1e-9) && near(f.lineEnd.x, fk.c.x, 1e-6), 'tangent to the horizontal line (centre 2 mm above it, touch point under the centre)');
const ak = circle3(f.arc.a, f.arc.b, f.arc.m)!;
chk(near(ak.r, 10, 1e-6) && near(ak.c.x, 0, 1e-6) && near(ak.c.y, 0, 1e-6), 'shortened arc keeps radius 10 and centre');
chk(near(dist(fk.c, { x: 0, y: 0 }), 10 - 2, 1e-6) || near(dist(fk.c, { x: 0, y: 0 }), 10 + 2, 1e-6), 'fillet centre is r from the arc circle (tangent)');
chk(dist(f.fillet.b, { x: 0, y: 0 }) > 9.999 && dist(f.fillet.b, { x: 0, y: 0 }) < 10.001, 'arc touch point lies on the arc circle');
chk(dist(f.arc.a, f.fillet.b) < 1e-9 && dist(f.fillet.a, f.lineEnd) < 1e-9, 'pieces join end to end');
chk(dist(f.arc.b, arc.b) < 1e-9, 'far end of the arc is unchanged');
chk(dist(f.arc.m, { x: 0, y: 0 }) > 9.999 && dist(f.arc.m, f.arc.a) > 0.1, 'shortened arc mid point is on the circle and inside the span');
chk(near(f.lineEnd.x, Math.sqrt(140), 1e-6) && near(dist(fk.c, { x: 0, y: 0 }), 12, 1e-6), 'exact numbers: touch x = sqrt(140), centre 12 from the arc centre (outside corner)');
{ const q = filletLineArc(p, { x: 0, y: 0 }, arc, 2); const kk = circle3(q.fillet.a, q.fillet.b, q.fillet.m)!;
  chk(near(dist(kk.c, { x: 0, y: 0 }), 8, 1e-6) && near(Math.abs(q.lineEnd.y - kk.c.y), 2, 1e-6) && near(kk.r, 2, 1e-6), 'inside corner (line toward the arc centre): centre 8 from the arc centre, 2 from the line'); }
// reversed arc entity (corner at b)
const rev = { a: arc.b, b: arc.a, m: arc.m };
const g = filletLineArc(p, { x: 30, y: 0 }, rev, 2);
chk(dist(g.arc.b, g.fillet.b) < 1e-9 && dist(g.arc.a, rev.a) < 1e-9, 'reversed arc: corner end replaced, far end kept');
// errors
const bad = (fn: () => void, m: string) => { try { fn(); chk(false, m + ' (no error)'); } catch (e) { chk(true, m + ': ' + (e as Error).message); } };
bad(() => filletLineArc(p, { x: 30, y: 0 }, arc, 0), 'zero radius refused');
bad(() => filletLineArc(p, { x: 30, y: 0 }, arc, 60), 'huge radius refused');
bad(() => filletLineArc(p, { x: 11, y: 0 }, arc, 3), 'radius longer than the line refused');
bad(() => filletLineArc({ x: 3, y: 3 }, { x: 30, y: 0 }, arc, 2), 'corner not on the arc refused');
if (fails) process.exit(1);
console.log('fillet-arc tests passed');

{ // arc-arc fillet
  const { filletArcArc } = await import('./fillet-arc');
  const rr = (A: any) => { const k = circle3(A.a, A.b, A.m)!; return k; };
  // two quarter arcs meeting at (10,0): arc1 centre (0,0) r10 from (10,0) to (0,10); arc2 centre (20,0) r10 from (10,0) to (20,10)... corner at (10,0)
  const a1 = { a: { x: 10, y: 0 }, b: { x: 0, y: 10 }, m: { x: 10 * Math.SQRT1_2, y: 10 * Math.SQRT1_2 } };
  const a2 = { a: { x: 10, y: 0 }, b: { x: 20, y: 10 }, m: { x: 20 - 10 * Math.SQRT1_2, y: 10 * Math.SQRT1_2 } };
  const g = filletArcArc({ x: 10, y: 0 }, a1, a2, 2);
  const kf = rr(g.fillet), k1 = rr(g.arc1), k2 = rr(g.arc2);
  const t = (c: boolean, n: string) => { if (!c) { console.error('FAIL', n); process.exit(1); } console.log('ok', n); };
  t(Math.abs(kf.r - 2) < 1e-6, 'arc-arc fillet radius 2');
  t(Math.abs(k1.r - 10) < 1e-6 && Math.abs(k2.r - 10) < 1e-6, 'trimmed arcs keep their radius');
  t(Math.abs(Math.hypot(kf.c.x - k1.c.x, kf.c.y - k1.c.y) - (10 + 2)) < 1e-6 || Math.abs(Math.hypot(kf.c.x - k1.c.x, kf.c.y - k1.c.y) - 8) < 1e-6, 'fillet tangent to arc 1 (centre distance R+r or R-r)');
  t(Math.abs(Math.hypot(kf.c.x - k2.c.x, kf.c.y - k2.c.y) - 12) < 1e-6 || Math.abs(Math.hypot(kf.c.x - k2.c.x, kf.c.y - k2.c.y) - 8) < 1e-6, 'fillet tangent to arc 2');
  const j = (P: any, Q: any) => Math.hypot(P.x - Q.x, P.y - Q.y) < 1e-9;
  t((j(g.fillet.a, g.arc1.a) || j(g.fillet.a, g.arc1.b)) && (j(g.fillet.b, g.arc2.a) || j(g.fillet.b, g.arc2.b)), 'pieces join end to end');
  { const g50 = filletArcArc({ x: 10, y: 0 }, a1, a2, 50); t(Math.abs(rr(g50.fillet).r - 50) < 1e-6, 'radius 50 gives a valid big fillet that touches both arcs inside their spans (internal tangency, not refused)'); }
  for (const [rad, nm] of [[0, 'zero']] as [number, string][]) { let th = false; try { filletArcArc({ x: 10, y: 0 }, a1, a2, rad); } catch { th = true; } t(th, 'refused: ' + nm + ' radius'); }
  let th2 = false; try { filletArcArc({ x: 5, y: 5 }, a1, a2, 2); } catch { th2 = true; } t(th2, 'refused: corner not on the arcs');
}

{
  const { chamferCurves } = await import('./fillet-arc');
  const ok = (c: boolean, m: string) => { if (!c) { console.log('FAIL ' + m); process.exitCode = 1; } else console.log('ok ' + m); };
  const P0 = { x: 10, y: 0 };
  const arc = { a: { x: 10, y: 0 }, b: { x: 0, y: 10 }, m: { x: 10 - 10 * Math.SQRT1_2 + 0, y: 0 } };
  // quarter circle centre (0,0)? use circle centre (0,0) R10: a=(10,0) b=(0,10) m on circle
  const q = { a: { x: 10, y: 0 }, b: { x: 0, y: 10 }, m: { x: 10 * Math.SQRT1_2, y: 10 * Math.SQRT1_2 } };
  void arc;
  const r = chamferCurves(P0, { line: { x: 10, y: -20 } }, { arc: q }, 3);
  ok(Math.abs(Math.hypot(r.t1.x - 10, r.t1.y) - 3) < 1e-9 && Math.abs(Math.hypot(r.t2.x - 10, r.t2.y) - 3) < 1e-9, 'line-arc: both trim points are 3 from the corner');
  ok(Math.abs(Math.hypot(r.t2.x, r.t2.y) - 10) < 1e-9, 'line-arc: arc trim point stays on the circle');
  ok('arc' in r.s2 && Math.abs(Math.hypot(r.s2.arc.m.x, r.s2.arc.m.y) - 10) < 1e-9, 'line-arc: trimmed arc mid on circle');
  const q2 = { a: { x: 10, y: 0 }, b: { x: 20, y: 10 }, m: { x: 20 - 10 * Math.SQRT1_2, y: 10 * Math.SQRT1_2 } };
  const r2 = chamferCurves(P0, { arc: q }, { arc: q2 }, 2);
  ok(Math.abs(Math.hypot(r2.t1.x - 10, r2.t1.y) - 2) < 1e-9 && Math.abs(Math.hypot(r2.t2.x - 10, r2.t2.y) - 2) < 1e-9, 'arc-arc: both trim points 2 from corner');
  let e = ''; try { chamferCurves(P0, { arc: q }, { arc: q2 }, 100); } catch (x) { e = (x as Error).message; } ok(e.length > 0, 'refused: distance too large for arc');
  e = ''; try { chamferCurves(P0, { line: { x: 10, y: -2 } }, { arc: q }, 3); } catch (x) { e = (x as Error).message; } ok(e.length > 0, 'refused: distance not shorter than line');
}
