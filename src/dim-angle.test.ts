// The angle between two lines: the number, the vertex, the label point and the solver value.
import { angleAtDeg, angleAnchor, angleText, angleRad, angleVertex, meetPoint, angleArcPoints, solverAngleDeg, angDimFor, Seg } from './dim-angle';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string, extra = '') => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fails++; };
const near = (a: number, b: number, m: string, tol = 1e-4) => ok(Math.abs(a - b) <= tol, m, `got=${a} want=${b}`);
const P = (x: number, y: number) => ({ x, y });
const S = (ax: number, ay: number, bx: number, by: number): Seg => ({ a: P(ax, ay), b: P(bx, by) });

// A square corner: 90 degrees, meeting at the origin, label 10 mm out on the bisector.
const h = S(0, 0, 10, 0), v = S(0, 0, 0, 10);
near(angleAtDeg(h, v), 90, 'a right angle measures 90');
near(meetPoint(h, v)!.x, 0, 'the two lines meet at the origin (x)');
near(meetPoint(h, v)!.y, 0, 'the two lines meet at the origin (y)');
const a90 = angleAnchor(h, v, 10);
near(a90.x, 7.0711, 'the label sits on the bisector (x)');
near(a90.y, 7.0711, 'the label sits on the bisector (y)');

// 45 degrees, and the label on the 22.5 degree bisector.
const d45 = S(0, 0, 10, 10);
near(angleAtDeg(h, d45), 45, 'a 45 degree corner measures 45');
const a45 = angleAnchor(h, d45, 10);
near(a45.x, 9.2388, '45 degree label x');
near(a45.y, 3.8268, '45 degree label y');

// An obtuse corner reads the angle the drawing shows, not its supplement.
const obt = S(0, 0, -5, 5 * Math.sqrt(3));
near(angleAtDeg(h, obt), 120, 'a 120 degree corner measures 120');

// The direction a line was drawn in does not change the angle.
near(angleAtDeg(S(10, 0, 0, 0), v), 90, 'a line drawn backwards still measures 90');

// Parallel lines: no meeting point, zero angle, vertex halfway between them, label across the gap.
const par = S(0, 5, 10, 5);
ok(meetPoint(h, par) === null, 'parallel lines have no meeting point');
near(angleAtDeg(h, par), 0, 'parallel lines measure 0');
const pv = angleVertex(h, par);
near(pv.x, 5, 'parallel vertex x sits between the lines');
near(pv.y, 2.5, 'parallel vertex y sits between the lines');
const pa = angleAnchor(h, par, 4);
near(pa.y, 4.5, 'parallel label sits halfway across the gap');

// A line with no length cannot give a direction, and must not divide by zero.
near(angleAtDeg(S(0, 0, 0, 0), v), 0, 'a zero-length line measures 0 instead of NaN');
ok(isFinite(angleAnchor(S(0, 0, 0, 0), v, 5).x), 'a zero-length line still gives a finite label point');

// The solver wants radians; the label wants degrees with the degree sign.
near(angleRad(180), Math.PI, '180 degrees is pi radians');
near(angleRad(90), Math.PI / 2, '90 degrees is half pi');
ok(angleText(90) === '90\u00B0', 'the label reads 90 degrees, like the length labels drop trailing zeros', angleText(90));
ok(angleText(60, true) === '(60\u00B0)', 'a reference angle reads in parentheses', angleText(60, true));
ok(angleText(120.00049) === '120\u00B0', 'trailing zeros are dropped', angleText(120.00049));

// The arc drawn with the angle label: it runs from one line to the other at the radius asked for.
{ const pts = angleArcPoints(h, v, 10);
  ok(pts.length === 13, 'twelve steps give thirteen points to stroke', String(pts.length));
  ok(pts.every((q) => Math.abs(Math.hypot(q.x, q.y) - 10) < 1e-6), 'every point of the arc sits 10 units from the vertex');
  near(pts[0].y, 0, 'the arc starts on the first line');
  near(pts[12].x, 0, 'the arc ends on the second line'); }
{ const pts = angleArcPoints(h, v, 25);
  ok(pts.every((q) => Math.abs(Math.hypot(q.x, q.y) - 25) < 1e-6), 'a bigger radius draws a bigger arc at 25 units'); }
{ const pts = angleArcPoints(h, obt, 10);
  const a0 = Math.atan2(pts[0].y, pts[0].x), a1 = Math.atan2(pts[12].y, pts[12].x);
  let sweep = ((a1 - a0) * 180) / Math.PI;
  while (sweep <= -180) sweep += 360; while (sweep > 180) sweep -= 360;
  near(Math.abs(sweep), 120, 'the arc sweeps the whole 120 degree corner'); }
{ const pts = angleArcPoints(par, v, 10);
  ok(pts.every((q) => isFinite(q.x) && isFinite(q.y)), 'parallel lines draw a finite arc instead of NaN'); }

// The solver measures between the lines' directions, the drawing shows the corner angle: convert when they differ.
{ const l1: Seg = { a: P(0, 0), b: P(15, 0) }, l2: Seg = { a: P(15, 0), b: P(30, 10) };
  near(angleAtDeg(l1, l2), 146.31, 'the corner angle of this pair is the obtuse one', 0.01);
  near(solverAngleDeg(l1, l2, 146.31), 33.69, 'the corner sits at the b end of one line and the a end of the other, so the solver gets the supplement', 0.01);
  near(solverAngleDeg(l1, l2, 60), 120, 'any wanted corner angle is converted the same way'); }
{ const l1: Seg = { a: P(0, 0), b: P(15, 0) }, l2: Seg = { a: P(0, 0), b: P(10, 10) };
  near(solverAngleDeg(l1, l2, 45), 45, 'a corner at the a end of both lines needs no conversion'); }
{ const l1: Seg = { a: P(0, 0), b: P(15, 0) }, l2: Seg = { a: P(30, 0), b: P(15, 0) };
  near(solverAngleDeg(l1, l2, 30), 30, 'a corner at the b end of both lines needs no conversion'); }
{ const l1: Seg = { a: P(0, 0), b: P(15, 0) }, l2: Seg = { a: P(0, 10), b: P(15, 10) };
  near(solverAngleDeg(l1, l2, 20), 20, 'parallel lines have no corner, so the value is handed over as it is'); }

// Dimensioning the same corner twice must update the one dimension, whichever line was clicked first.
{ const a = { n: 'a' }, b = { n: 'b' }, c = { n: 'c' };
  const dims = [{ e: a, e2: b, w: 'ang', v: 60 }, { e: a, w: 'len', v: 10 }, { e: c, e2: b, w: 'ang', v: 30 }];
  ok(angDimFor(dims, a, b) === dims[0], 'the dimension on this pair is found in the order it was made');
  ok(angDimFor(dims, b, a) === dims[0], 'the same dimension is found when the lines are clicked the other way round');
  ok(angDimFor(dims, b, c) === dims[2], 'a different pair finds its own dimension');
  ok(angDimFor(dims, a, c) === undefined, 'a pair with no angle dimension finds nothing');
  ok(dims.filter((d) => d.w === 'ang' && (angDimFor(dims, a, b) === d)).length === 1, 'only one dimension is ever returned for a pair'); }

console.log(log.join('\n'));
if (fails) { console.error(`${fails} dim-angle test(s) FAILED`); process.exit(1); }
console.log('dim-angle tests passed');
