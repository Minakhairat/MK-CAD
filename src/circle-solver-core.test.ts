import { make_gcs_wrapper } from '@salusoft89/planegcs';
import { solveCircles, circleFixedMarks, dofCircles, C } from './circle-solver-core';
import type { L } from './solver-core';
import { writeFileSync } from 'node:fs';
const log: string[] = []; let fails = 0;
const near = (a: number, b: number, tol: number, m: string) => { const ok = Math.abs(a - b) <= tol; log.push(`${ok ? 'PASS' : 'FAIL'} ${m} got=${a} want=${b}`); if (!ok) fails++; };
const w = (await make_gcs_wrapper()) as any; const P = (x: number, y: number) => ({ x, y });
const dist = (l: L, c: C) => Math.abs((l.b.x - l.a.x) * (l.a.y - c.c.y) - (l.a.x - c.c.x) * (l.b.y - l.a.y)) / Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);
// 1) line tangent to circle: distance centre-to-line equals radius, after
{ const l: L = { a: P(-20, 8), b: P(20, 9) }, c: C = { c: P(0, 0), r: 5 }; log.push(`before dist=${dist(l, c)} r=${c.r}`); solveCircles(w, [l], [c], [{ k: 'tanlc', c, l }]); near(dist(l, c), c.r, 1e-6, "tangent line-circle: distance equals radius"); near(l.a.x, -20, 1e-9, "line start x unchanged (fixed)"); near(l.b.y, 9, 1e-9, "line end y unchanged (fixed)"); }
// 2) concentric
{ const a: C = { c: P(0, 0), r: 5 }, b: C = { c: P(3, 4), r: 8 }; solveCircles(w, [], [a, b], [{ k: 'conc', c: a, d: b }]); near(Math.hypot(a.c.x - b.c.x, a.c.y - b.c.y), 0, 1e-6, 'concentric: centres coincide'); }
// 3) equal radius
{ const a: C = { c: P(0, 0), r: 5 }, b: C = { c: P(30, 0), r: 8 }; solveCircles(w, [], [a, b], [{ k: 'eqr', c: a, d: b }]); near(a.r, b.r, 1e-6, 'equal radius'); }
// 4) radius
{ const a: C = { c: P(0, 0), r: 5 }; solveCircles(w, [], [a], [{ k: 'rad', c: a, v: 12 }]); near(a.r, 12, 1e-6, 'radius 12'); }
// 5) circle tangent to circle: centre distance = r1 + r2 (external) or |r1-r2| (internal)
{ const a: C = { c: P(0, 0), r: 5 }, b: C = { c: P(20, 0), r: 8 }; solveCircles(w, [], [a, b], [{ k: 'tancc', c: a, d: b }]); const d = Math.hypot(a.c.x - b.c.x, a.c.y - b.c.y); const okk = Math.abs(d - (a.r + b.r)) < 1e-6 || Math.abs(d - Math.abs(a.r - b.r)) < 1e-6; log.push(`${okk ? 'PASS' : 'FAIL'} tangent circles d=${d} r1=${a.r} r2=${b.r}`); if (!okk) fails++; }
// 6) conflict reported: radius 5 and radius 6 on one circle
{ const a: C = { c: P(0, 0), r: 5 }; let t = false; try { solveCircles(w, [], [a], [{ k: 'rad', c: a, v: 5 }, { k: 'rad', c: a, v: 6 }]); } catch { t = true; } log.push(`${t ? 'PASS' : 'FAIL'} conflicting radii reported`); if (!t) fails++; }
// 7) the second circle is the reference: concentric moves only the first; equal radius changes only the first
{ const a: C = { c: P(0, 0), r: 5 }, b: C = { c: P(30, 7), r: 8 }; solveCircles(w, [], [a, b], [{ k: 'conc', c: a, d: b }, { k: 'eqr', c: a, d: b }]); near(a.c.x, 30, 1e-6, 'first circle moved onto second (x)'); near(a.c.y, 7, 1e-6, 'first circle moved onto second (y)'); near(a.r, 8, 1e-6, 'first took second radius'); near(b.c.x, 30, 1e-9, 'second centre unchanged x'); near(b.c.y, 7, 1e-9, 'second centre unchanged y'); near(b.r, 8, 1e-9, 'second radius unchanged'); }
// 8) degrees of freedom: radius alone leaves the centre free (3 circle parameters, 1 removed -> 2); tangent to two crossing lines plus a radius fixes the circle; without the radius one is left
{ const a: C = { c: P(10, 10), r: 5 }; near(dofCircles(w, [], [a], [{ k: 'rad', c: a, v: 5 }]), 2, 0, 'radius only: 2 degrees of freedom left'); log.push(`${circleFixedMarks(w, [], [a], [{ k: 'rad', c: a, v: 5 }])[0] === false ? 'PASS' : 'FAIL'} radius only is not fully fixed`); if (circleFixedMarks(w, [], [a], [{ k: 'rad', c: a, v: 5 }])[0] !== false) fails++; }
{ const l1: L = { a: P(0, 0), b: P(40, 0) }, l2: L = { a: P(0, 0), b: P(0, 40) }, a: C = { c: P(6, 6), r: 5 };
  const withR = [{ k: 'tanlc' as const, c: a, l: l1 }, { k: 'tanlc' as const, c: a, l: l2 }, { k: 'rad' as const, c: a, v: 5 }];
  const okW = circleFixedMarks(w, [l1, l2], [a], withR)[0] === true; log.push(`${okW ? 'PASS' : 'FAIL'} tangent to two lines plus radius: fully fixed`); if (!okW) fails++;
  const okN = circleFixedMarks(w, [l1, l2], [a], withR.slice(0, 2))[0] === false; log.push(`${okN ? 'PASS' : 'FAIL'} tangent to two lines without radius: not fixed`); if (!okN) fails++;
  near(dofCircles(w, [l1, l2], [a], withR.slice(0, 2)), 1, 0, 'tangent to two lines: 1 degree of freedom left'); }
// 9) Tangent default: a tangent circle keeps its radius and slides onto the shape. The old behaviour (no radius held) is measured first for comparison.
{ const l: L = { a: P(0, 0), b: P(40, 0) }, c: C = { c: P(20, 10), r: 5 };
  solveCircles(w, [l], [c], [{ k: 'tanlc', c, l }]);
  log.push(`NO-HOLD line case: centre=(${+c.c.x.toFixed(4)}, ${+c.c.y.toFixed(4)}) r=${+c.r.toFixed(4)}`);
  const c2: C = { c: P(20, 10), r: 5 };
  solveCircles(w, [l], [c2], [{ k: 'tanlc', c: c2, l }], [c2]);
  log.push(`HOLD line case: centre=(${+c2.c.x.toFixed(4)}, ${+c2.c.y.toFixed(4)}) r=${+c2.r.toFixed(4)}`);
  near(c2.r, 5, 1e-9, 'hold line: radius stays 5');
  near(c2.c.x, 20, 1e-6, 'hold line: centre x unchanged');
  near(c2.c.y, 5, 1e-6, 'hold line: centre moved onto the line at y = 5');
  near(dist(l, c2), c2.r, 1e-6, 'hold line: still tangent'); }
// 10) circle to circle with the first radius held: the first circle keeps its radius and moves to distance r1 + r2
{ const a: C = { c: P(0, 0), r: 5 }, b: C = { c: P(20, 0), r: 8 };
  solveCircles(w, [], [a, b], [{ k: 'tancc', c: a, d: b }], [a]);
  const d = Math.hypot(a.c.x - b.c.x, a.c.y - b.c.y);
  log.push(`HOLD circle case: centre=(${+a.c.x.toFixed(4)}, ${+a.c.y.toFixed(4)}) r=${+a.r.toFixed(4)} d=${+d.toFixed(4)}`);
  near(a.r, 5, 1e-9, 'hold circles: first radius stays 5');
  near(d, 13, 1e-6, 'hold circles: centres 13 mm apart (5 + 8)');
  near(b.r, 8, 1e-9, 'hold circles: second radius untouched'); }
// 11) holding the radius can be impossible: a 5 mm radius cannot touch two lines 6 mm apart. The refusal names the radius, and without the hold the circle resizes to 3 mm.
{ const l: L = { a: P(0, 0), b: P(40, 0) }, b: C = { c: P(10, 2), r: 3 }, c: C = { c: P(10, 8), r: 5 };
  const k = [{ k: 'tanlc' as const, c, l }, { k: 'conc' as const, c, d: b }];
  let m = ''; try { solveCircles(w, [l], [b, c], k, [c]); } catch (e) { m = (e as Error).message; }
  log.push(`${/Keeping the radius/.test(m) ? 'PASS' : 'FAIL'} hold impossible: refusal names the radius: ${m.slice(0, 70)}`); if (!/Keeping the radius/.test(m)) fails++;
  near(c.r, 5, 1e-9, 'hold impossible: nothing changed (radius still 5)');
  near(c.c.y, 8, 1e-9, 'hold impossible: centre unchanged');
  const c3: C = { c: P(10, 8), r: 5 };
  solveCircles(w, [l], [b, c3], [{ k: 'tanlc', c: c3, l }, { k: 'conc', c: c3, d: b }]);
  log.push(`NO-HOLD concentric-to-line: centre=(${+c3.c.x.toFixed(4)}, ${+c3.c.y.toFixed(4)}) r=${+c3.r.toFixed(4)}`);
  near(c3.r, 2, 1e-6, 'no hold: the circle resizes to 2 mm to touch the line and stay concentric'); }
// 12) an already tangent circle does not move when the sketch is re-solved with the radius held (what a saved sketch does on open)
{ const l: L = { a: P(0, 0), b: P(40, 0) }, c: C = { c: P(20, 5), r: 5 };
  solveCircles(w, [l], [c], [{ k: 'tanlc', c, l }], [c]);
  near(c.c.x, 20, 1e-9, 'already tangent: centre x unchanged'); near(c.c.y, 5, 1e-9, 'already tangent: centre y unchanged'); near(c.r, 5, 1e-9, 'already tangent: radius unchanged'); }
// 13) the radius hold counts in the degrees-of-freedom tally: tangent to two crossing lines with the radius held is fully fixed
{ const l1: L = { a: P(0, 0), b: P(40, 0) }, l2: L = { a: P(0, 0), b: P(0, 40) }, a: C = { c: P(6, 6), r: 5 };
  const k = [{ k: 'tanlc' as const, c: a, l: l1 }, { k: 'tanlc' as const, c: a, l: l2 }];
  near(dofCircles(w, [l1, l2], [a], k, [a]), 0, 0, 'hold: tangent to two lines is fully fixed (0 DOF)');
  log.push(`${circleFixedMarks(w, [l1, l2], [a], k, [a])[0] === true ? 'PASS' : 'FAIL'} hold: circle shown as fixed`); if (circleFixedMarks(w, [l1, l2], [a], k, [a])[0] !== true) fails++; }
writeFileSync('/tmp/circle-solver-result.txt', log.join('\n') + '\n'); console.log(log.join('\n')); process.exit(fails ? 1 : 0);
