import { createRequire } from 'module'; const require = createRequire(import.meta.url);
import * as R from 'replicad';
import { buildBodies, Spec } from './kernel-core';
import { Entity, resolveLoops } from './geometry';
import { textShapes } from './textfont';
const init = require('replicad-opencascadejs');
R.setOC(await init());
const near = (a: number, b: number, tol: number, m: string) => { if (Math.abs(a - b) > tol) { console.error('FAIL', m, a, b); process.exit(1); } console.log('ok', m, a.toFixed(3)); };
const V = (bs: any[]) => bs.reduce((s, b) => s + R.measureVolume(b), 0);
const rect = (x0: number, y0: number, x1: number, y1: number): Entity => ({ t: 'rect', a: { x: x0, y: y0 }, b: { x: x1, y: y1 } });
const plate: Spec = { kind: 'extrude', sketch: [rect(0, 0, 40, 30)], depth: 10 };
const hole: Spec = { kind: 'extrude', sketch: [{ t: 'circle', c: { x: 20, y: 15 }, r: 5 }], depth: 10, op: 'cut' };
near(V(buildBodies(R, [plate, hole])), 12000 - Math.PI * 25 * 10, 0.01, 'cut cylinder hole (exact)');
let threw = false; try { buildBodies(R, [plate, { ...hole, dir: 'flip' }]); } catch { threw = true; }
if (!threw) { console.error('FAIL flipped cut away from the part should be rejected'); process.exit(1); } console.log('ok flipped cut that misses the part is rejected');
near(V(buildBodies(R, [plate, { ...hole, depth: 4, dir: 'sym' }])), 12000 - Math.PI * 25 * 2, 0.01, 'symmetric cut: 2 mm of the 4 mm lies inside the part');
const join: Spec = { kind: 'extrude', sketch: [rect(30, 20, 60, 40)], depth: 10, op: 'join' };
const j = buildBodies(R, [plate, join]); near(j.length, 1, 0, 'join gives one body'); near(V(j), 12000 + 30 * 20 * 10 - 10 * 10 * 10, 0.01, 'join volume (overlap counted once)');
near(V(buildBodies(R, [plate, { kind: 'extrude', sketch: [rect(30, 20, 60, 40)], depth: 10, op: 'intersect' }])), 10 * 10 * 10, 0.01, 'intersect volume');
near(V(buildBodies(R, [plate, { kind: 'extrude', sketch: [rect(10, 10, 20, 20), { t: 'circle', c: { x: 15, y: 15 }, r: 2 }], depth: 3, op: 'join' }])), 12000 + (100 - Math.PI * 4) * 3 * 0, 0.01, 'join inside the part adds nothing') ;
// Hole on a part sketched on a side plane: built in the part's own frame, so it drills perpendicular to XZ / YZ.
const plateXZ: Spec = { kind: 'extrude', sketch: [rect(0, 0, 40, 30)], depth: 10, plane: 'XZ' };
const plateYZ: Spec = { kind: 'extrude', sketch: [rect(0, 0, 40, 30)], depth: 10, plane: 'YZ' };
const sideHole = (P: 'XZ' | 'YZ', extra: Partial<Spec> = {}): Spec => ({ kind: 'hole', sketch: [{ t: 'circle', c: { x: 20, y: 15 }, r: 5 }], depth: 5, hplane: P, plane: P, ...extra });
near(V(buildBodies(R, [plateXZ])), 12000, 0.01, 'plate on XZ is 12000');
near(V(buildBodies(R, [plateXZ, sideHole('XZ')])), 12000 - Math.PI * 25 * 5, 0.01, 'Ø10 x 5 hole in an XZ part removes the exact cylinder (392.699)');
near(V(buildBodies(R, [plateYZ, sideHole('YZ')])), 12000 - Math.PI * 25 * 5, 0.01, 'the same hole in a YZ part');
near(V(buildBodies(R, [plateXZ, sideHole('XZ', { depth: 0 })])), 12000 - Math.PI * 25 * 10, 0.01, 'through-all hole in an XZ part');
near(V(buildBodies(R, [plateXZ, sideHole('XZ', { depth: 10, htype: 'cbore', hd2: 20, hdep2: 3 })])), 12000 - (Math.PI * 25 * 10 + Math.PI * 75 * 3), 0.01, 'counterbore in an XZ part');
{ // the hole really is a hole through the plate at x = 20, z = 15, and the counterbore head is on the far face
  const b = buildBodies(R, [plateXZ, sideHole('XZ', { depth: 0 })])[0];
  const mid = R.measureVolume((b as any).intersect(R.makeBox([-100, -6, -100], [100, -4, 100]) as any));
  near(mid, (40 * 30 - Math.PI * 25) * 2, 0.01, 'a 2 mm slab at mid thickness still has the hole at x = 20, z = 15');
  const cb = buildBodies(R, [plateXZ, sideHole('XZ', { depth: 10, htype: 'cbore', hd2: 20, hdep2: 3 })])[0];
  const farEnd = R.measureVolume((cb as any).intersect(R.makeBox([-100, -10, -100], [100, -7.5, 100]) as any));
  near(farEnd, (40 * 30 - Math.PI * 100) * 2.5, 0.01, 'the counterbore head sits on the far face of the XZ part'); }
const ring = buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 20, 20), { t: 'circle', c: { x: 10, y: 10 }, r: 4 }], depth: 5 }]);
near(V(ring), (400 - Math.PI * 16) * 5, 0.01, 'sketch with inner circle is a ring');
// Overlapping closed shapes fuse into their union. Before this, a corner of one lying inside the other made it a hole,
// so the two shapes cut each other and the volume came out far too small (1875 and 1500 instead of 3875 and 3500).
near(V(buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 20, 20), rect(15, 15, 35, 35)], depth: 5 }])), 3875, 0.01, 'two overlapping squares fuse (union 775 mm2 x 5 mm)');
near(V(buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 20, 20), rect(10, 10, 30, 30)], depth: 5 }])), 3500, 0.01, 'overlapping squares whose corner lies inside the other still fuse');
near(V(buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 40, 40), rect(5, 5, 35, 35), rect(10, 10, 30, 30)], depth: 5 }])), 5500, 0.01, 'three nested squares alternate solid, hole, solid');
// Text: each stroke is one closed outline, so an extruded letter is exact. I is a single 2 mm stroke, 12 mm tall.
near(V(buildBodies(R, [{ kind: 'extrude', sketch: textShapes('I', { height: 12, stroke: 2 }), depth: 3 }])), 2 * 12 * 3, 0.01, 'text I: one stroke extruded (2 x 12 x 3 = 72 mm3)');
{ const t = textShapes('MK CAD', { height: 10, stroke: 1.6 }); const v = V(buildBodies(R, [{ kind: 'extrude', sketch: t, depth: 2 }]));
  if (!(v > 0)) { console.error('FAIL text MK CAD extruded nothing'); process.exit(1); }
  const bs = buildBodies(R, [{ kind: 'extrude', sketch: t, depth: 2 }]);
  near(bs.length, 1, 0, 'text MK CAD fuses into one body');
  console.log('ok text MK CAD: ' + t.length + ' closed shapes, one body, ' + v.toFixed(3) + ' mm3'); }
let t2 = false; try { buildBodies(R, [{ ...join }]); } catch { t2 = true; } if (!t2) { console.error('FAIL join without a body'); process.exit(1); } console.log('ok join without a body rejected');
// Fillet / chamfer / shell on a 40x30x10 plate
const fv = (k: any, size: number, edges: any) => V(buildBodies(R, [plate, { kind: k, sketch: [], depth: size, edges }]));
const cornerArea = (r: number) => r * r * (1 - Math.PI / 4);
near(fv('fillet', 3, 'vertical'), 12000 - 4 * cornerArea(3) * 10, 0.01, 'fillet 4 vertical edges r3');
near(fv('chamfer', 2, 'vertical'), 12000 - 4 * 2 * 2 / 2 * 10, 0.01, 'chamfer 4 vertical edges 2');
const all = fv('fillet', 1, 'all'); if (!(all < 12000 && all > 11500)) { console.error('FAIL fillet all', all); process.exit(1); } console.log('ok fillet all edges', all.toFixed(3));
const top = fv('chamfer', 1, 'top'); near(top, 12000 - (2 * (40 + 30) * 0.5), 1.5, 'chamfer top edges 1 (approx, corners)');
const sh = fv('shell', 2, 'top'); console.log('shell vol', sh.toFixed(3));
if (!(Math.abs(sh - (12000 - 36 * 26 * 8)) < 0.01 || Math.abs(sh - (44 * 34 * 12 - 40 * 30 * 10)) < 1)) { console.error('FAIL shell volume', sh); process.exit(1); }
let tOver = false; try { fv('fillet', 50, 'all'); } catch { tOver = true; } if (!tOver) { console.error('FAIL oversized fillet should throw'); process.exit(1); } console.log('ok oversized fillet rejected');
// Draft: every flat side face tilts by the angle, the bottom face stays (neutral plane). Compared with the exact frustum formula.
const draftV = (deg: number, extra: Spec[] = [plate]) => V(buildBodies(R, [...extra, { kind: 'draft', sketch: [], depth: deg }]));
const tanA = (d: number) => Math.tan(d * Math.PI / 180);
const frustumV = (a: number, b: number, h: number, t: number) => { const A1 = a * b, A2 = (a - 2 * h * t) * (b - 2 * h * t); return (h / 3) * (A1 + A2 + Math.sqrt(A1 * A2)); };
const d5 = draftV(5); near(d5, frustumV(40, 30, 10, tanA(5)), 0.5, 'draft 5 deg on the 40x30x10 plate matches the frustum formula');
console.log('   (frustum ' + frustumV(40, 30, 10, tanA(5)).toFixed(4) + ', kernel ' + d5.toFixed(4) + ')');
near(draftV(-5), frustumV(40, 30, 10, -tanA(5)), 0.5, 'draft -5 deg leans the walls outward (frustum formula)');
near(draftV(5, [plate, hole]), frustumV(40, 30, 10, tanA(5)) - Math.PI * 25 * 10, 0.5, 'draft leaves a cylindrical hole cylindrical');
near(draftV(5, [{ ...plate, off: 5 }]), frustumV(40, 30, 10, tanA(5)), 0.5, 'draft on a body lifted off the sketch plane (bottom face at z=5)');
const jv = V(buildBodies(R, [plate, join])); const dj = draftV(3, [plate, join]);
if (!(dj < jv - 1 && dj > jv * 0.9)) { console.error('FAIL draft on a joined body', dj, jv); process.exit(1); } console.log('ok draft applies to a joined body', dj.toFixed(3), 'from', jv.toFixed(3));
let tD0 = false; try { draftV(0); } catch (e) { tD0 = /at least 0.01/.test((e as Error).message); } if (!tD0) { console.error('FAIL draft 0 deg should be rejected'); process.exit(1); } console.log('ok draft 0 deg rejected');
let tD60 = false; try { draftV(60); } catch (e) { tD60 = /between -50 and 50/.test((e as Error).message); } if (!tD60) { console.error('FAIL draft 60 deg should be rejected'); process.exit(1); } console.log('ok draft 60 deg rejected');
let tDc = false; try { buildBodies(R, [{ kind: 'extrude', sketch: [{ t: 'circle', c: { x: 0, y: 0 }, r: 10 }], depth: 10 }, { kind: 'draft', sketch: [], depth: 5 }]); } catch (e) { tDc = /no flat side faces/.test((e as Error).message); } if (!tDc) { console.error('FAIL draft with only curved side faces should be rejected'); process.exit(1); } console.log('ok draft on a cylinder is refused, not silently ignored');
let tDn = false; try { buildBodies(R, [{ kind: 'draft', sketch: [], depth: 5 }]); } catch (e) { tDn = /needs an existing solid/.test((e as Error).message); } if (!tDn) { console.error('FAIL draft without a body'); process.exit(1); } console.log('ok draft without a body rejected');
near(draftV(5), frustumV(40, 30, 10, tanA(5)), 0.5, 'draft still works after the rejected drafts in this process');
// Taper on Extrude: the end away from the sketch plane is the profile offset by height*tan(angle), joined with straight sides
const tpv = (deg: number, extra: Partial<Spec> = {}) => V(buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 40, 30)], depth: 10, taper: deg, ...extra }]));
near(tpv(5), frustumV(40, 30, 10, tanA(5)), 0.5, 'taper 5 deg on the 40x30x10 plate matches the frustum formula');
let tpNeg = false; try { tpv(-5); } catch (e) { tpNeg = /only a positive angle/.test((e as Error).message); } if (!tpNeg) { console.error('FAIL negative taper should be refused'); process.exit(1); } console.log('ok negative taper refused (an outward offset would round the corners)');
const R2t = 10 - 10 * tanA(5);
near(V(buildBodies(R, [{ kind: 'extrude', sketch: [{ t: 'circle', c: { x: 0, y: 0 }, r: 10 }], depth: 10, taper: 5 }])), (Math.PI / 3) * 10 * (100 + 10 * R2t + R2t * R2t), 0.01, 'taper 5 deg on a circle r10 is an exact cone');
const tpFlip = buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 40, 30)], depth: 10, taper: 5, dir: 'flip' }]);
near(V(tpFlip), frustumV(40, 30, 10, tanA(5)), 0.5, 'taper with Flip keeps the sketch-plane end and shrinks the far end');
near(tpFlip[0].boundingBox.bounds[0][2], -10, 1e-6, 'flip taper still spans z -10 to 0');
const t10 = tanA(10), Ac1 = 100, Ac2 = (10 - 2 * 10 * t10) ** 2;
near(V(buildBodies(R, [plate, { kind: 'extrude', sketch: [rect(10, 10, 20, 20)], depth: 10, taper: 10, op: 'cut' }])), 12000 - (10 / 3) * (Ac1 + Ac2 + Math.sqrt(Ac1 * Ac2)), 1, 'tapered cut removes a frustum');
const tpRej = (nm2: string, spec: Spec, re: RegExp) => { let hit = false; try { buildBodies(R, [plate, spec]); } catch (e) { hit = re.test((e as Error).message); } if (!hit) { console.error('FAIL taper ' + nm2 + ' should be rejected'); process.exit(1); } console.log('ok taper ' + nm2 + ' rejected'); };
tpRej('with Symmetric', { kind: 'extrude', sketch: [rect(0, 0, 10, 10)], depth: 10, taper: 5, dir: 'sym', op: 'cut' }, /Symmetric or Asymmetric/);
tpRej('with Asymmetric', { kind: 'extrude', sketch: [rect(0, 0, 10, 10)], depth: 10, taper: 5, dir: 'asym', op: 'cut' }, /Symmetric or Asymmetric/);
tpRej('with Through All', { kind: 'extrude', sketch: [rect(0, 0, 10, 10)], depth: 10, taper: 5, op: 'cut', thru: true }, /not available with Through All/);
tpRej('at 90 deg', { kind: 'extrude', sketch: [rect(0, 0, 10, 10)], depth: 10, taper: 90 }, /between 0.01 and 80/);
tpRej('with a hole in the profile', { kind: 'extrude', sketch: [rect(0, 0, 40, 30), { t: 'circle', c: { x: 20, y: 15 }, r: 5 }], depth: 10, taper: 5 }, /single closed profile/);
tpRej('too large for the profile', { kind: 'extrude', sketch: [rect(0, 0, 10, 10)], depth: 10, taper: 60 }, /too large|vanish|failed/i);
// Split with a work plane, keep one side
const box20: Spec = { kind: 'extrude', sketch: [rect(0, 0, 20, 20)], depth: 20 };
const splitV = (plane: any, off: number, side: any, extra: Spec[] = [box20]) => V(buildBodies(R, [...extra, { kind: 'split', sketch: [], depth: 0, plane, off, side }]));
near(splitV('XY', 8, 'low'), 3200, 1e-6, 'split a 20x20x20 box at XY 8 keeps the part below: 3200');
near(splitV('XY', 8, 'high'), 4800, 1e-6, 'split keeps the part above the same plane: 4800');
near(splitV('XZ', 5, 'low', [{ kind: 'extrude', sketch: [{ t: 'circle', c: { x: 0, y: 0 }, r: 10 }], depth: 20 }]), 5054.8156, 0.01, 'split a cylinder at XZ 5 keeps the smaller-Y side');
let spOut = false; try { splitV('XY', 50, 'low'); } catch (e) { spOut = /does not cut through/.test((e as Error).message); } if (!spOut) { console.error('FAIL split outside the body should be rejected'); process.exit(1); } console.log('ok split with the plane outside the body rejected');
let spNone = false; try { buildBodies(R, [{ kind: 'split', sketch: [], depth: 0, plane: 'XY', off: 1 }]); } catch (e) { spNone = /needs an existing solid/.test((e as Error).message); } if (!spNone) { console.error('FAIL split without a body'); process.exit(1); } console.log('ok split without a body rejected');
let spBad = false; try { splitV('XY', NaN, 'low'); } catch (e) { spBad = /plane offset must be a number/.test((e as Error).message); } if (!spBad) { console.error('FAIL split with a bad offset'); process.exit(1); } console.log('ok split with a non-numeric offset rejected');
let tNo = false; try { buildBodies(R, [plate, { kind: 'fillet', sketch: [], depth: 3, edges: 'vertical' }, { kind: 'chamfer', sketch: [], depth: 1, edges: 'top' }, { kind: 'shell', sketch: [], depth: 1.5, edges: 'top' }]); } catch (e) { tNo = /no effect/.test((e as Error).message); }
console.log(tNo ? 'ok shell that the kernel cannot apply is reported, not silent' : 'NOTE shell after fillet+chamfer applied');
// True arcs: half disc from a line + 3-point arc. A sampled arc would be ~0.1 mm3 off; exact arcs match pi*r^2/2*h.
const half = resolveLoops([{ t: 'line', a: { x: -10, y: 0 }, b: { x: 10, y: 0 } }, { t: 'arc', a: { x: 10, y: 0 }, b: { x: -10, y: 0 }, m: { x: 0, y: 10 } }]);
near(V(buildBodies(R, [{ kind: 'extrude', sketch: half, depth: 2 }])), (Math.PI * 100 / 2) * 2, 1e-6, 'half disc from line + arc is exact (true arc edge)');
const rev = resolveLoops([{ t: 'line', a: { x: 10, y: 0 }, b: { x: -10, y: 0 } }, { t: 'arc', a: { x: 10, y: 0 }, b: { x: -10, y: 0 }, m: { x: 0, y: -10 } }]);
near(V(buildBodies(R, [{ kind: 'extrude', sketch: rev, depth: 2 }])), (Math.PI * 100 / 2) * 2, 1e-6, 'arc below the line, reversed order, exact');
// Hole: through and blind, drilled from the top face
const H = (x: number, d: number, dp: number): Spec => ({ kind: 'hole', sketch: [{ t: 'circle', c: { x, y: 15 }, r: d / 2 }], depth: dp });
near(V(buildBodies(R, [plate, H(20, 5, 0)])), 12000 - Math.PI * 6.25 * 10, 0.01, 'through hole d5');
near(V(buildBodies(R, [plate, H(20, 5, 4)])), 12000 - Math.PI * 6.25 * 4, 0.01, 'blind hole d5 depth 4 from the top');
// Threaded hole: the hole plus a real helical thread cut into its wall
const TH = (d: number, dp: number, pitch: number) => ({ kind: 'hole', sketch: [{ t: 'circle', c: { x: 20, y: 15 }, r: d / 2 }], depth: dp, htype: 'threaded', pitch }) as Spec;
const vPlain = V(buildBodies(R, [plate, H(20, 8, 10)]));
const vThread = V(buildBodies(R, [plate, TH(8, 10, 1.25)]));
console.log('threaded hole', vThread.toFixed(3), 'plain', vPlain.toFixed(3));
if (!(vThread < vPlain - 0.2 && vThread > vPlain - 400)) { console.error('FAIL a threaded hole must remove the hole plus a thread, got', vThread, 'against a plain hole', vPlain); process.exit(1); }
console.log('ok threaded hole removes the hole plus the thread');
{ let hit = false; try { buildBodies(R, [plate, TH(8, 10, 0.1)]); } catch (e) { hit = /pitch must be 0.2/.test((e as Error).message); } if (!hit) { console.error('FAIL a threaded hole with a tiny pitch must be rejected'); process.exit(1); } console.log('ok threaded hole rejects a pitch under 0.2 mm'); }
{ // depth 0 on a threaded hole is through all: it resolves to the part thickness on every rebuild.
  const vAll = V(buildBodies(R, [plate, TH(8, 0, 1.25)]));
  near(vAll, vThread, 0.001, 'threaded hole with depth 0 (through all) matches the same hole typed at the plate thickness');
  const t20 = { kind: 'extrude', sketch: [rect(0, 0, 40, 30)], depth: 20 } as Spec;
  const thick = V(buildBodies(R, [t20, TH(8, 0, 1.25)]));
  const typed = V(buildBodies(R, [t20, TH(8, 20, 1.25)]));
  console.log('through all on a 20 mm plate', thick.toFixed(3), 'typed 20', typed.toFixed(3));
  const rem10 = 12000 - vAll, rem20 = 24000 - thick;
  console.log('removed by the through-all thread: 10 mm plate', rem10.toFixed(3), '20 mm plate', rem20.toFixed(3));
  if (!(rem20 > rem10 + 400)) { console.error('FAIL a through-all thread must follow a thicker plate, removed', rem20, 'against', rem10); process.exit(1); }
  near(thick, typed, 0.001, 'through all follows the plate to 20 mm and matches typing 20');
  console.log('ok threaded hole through all follows the plate thickness');
}
// Suppressed features are skipped: the bodies from the features before them stand.
near(V(buildBodies(R, [plate, { ...H(20, 5, 10), sup: true }])), 12000, 0.01, 'a suppressed hole leaves the plate whole');
{ let t = false; try { buildBodies(R, [{ ...plate, sup: true }, H(20, 5, 10)]); } catch { t = true; } if (!t) { console.error('FAIL a hole after a suppressed extrude must be rejected (there is no solid)'); process.exit(1); } console.log('ok a hole after a suppressed extrude is rejected'); }
near(V(buildBodies(R, [{ ...plate, sup: true }])), 0, 0.01, 'suppressing the only solid leaves nothing to build');
// A Hole feature can drill a pattern of copies of the same hole
const HP = (extra: Partial<Spec>) => ({ kind: 'hole', sketch: [{ t: 'circle', c: { x: 10, y: 15 }, r: 2.5 }], depth: 0, ...extra }) as Spec;
near(V(buildBodies(R, [plate, HP({ pcn: 3, pcn2: 1, psp: 10, psp2: 0 })])), 12000 - 3 * Math.PI * 6.25 * 10, 0.01, 'a 3 x 1 hole pattern at 10 mm drills three holes');
near(V(buildBodies(R, [plate, HP({ pcn: 2, pcn2: 2, psp: 10, psp2: 5 })])), 12000 - 4 * Math.PI * 6.25 * 10, 0.01, 'a 2 x 2 hole pattern drills four holes');
near(V(buildBodies(R, [plate, HP({})])), 12000 - Math.PI * 6.25 * 10, 0.01, 'a hole with no pattern is still one hole');
{ let hit = false; try { buildBodies(R, [plate, HP({ pcn: 0 })]); } catch (e) { hit = /whole numbers from 1 to 50/.test((e as Error).message); } if (!hit) { console.error('FAIL a hole pattern with 0 copies must be rejected'); process.exit(1); } console.log('ok hole pattern rejects a count of 0'); }
{ let hit = false; try { buildBodies(R, [plate, HP({ pcn: 3, pcn2: 1, psp: 0, psp2: 0 })]); } catch (e) { hit = /at least one spacing/.test((e as Error).message); } if (!hit) { console.error('FAIL a hole pattern with no spacing must be rejected'); process.exit(1); } console.log('ok hole pattern rejects copies stacked on each other'); }
// Circular hole pattern: copies around the Z axis through the origin
const plateSq: Spec = { kind: 'extrude', sketch: [rect(-20, -20, 20, 20)], depth: 10 };
const HC = (extra: Partial<Spec>) => ({ kind: 'hole', sketch: [{ t: 'circle', c: { x: 10, y: 0 }, r: 2.5 }], depth: 0, pat: 'circ', ...extra }) as Spec;
near(V(buildBodies(R, [plateSq, HC({ pcn: 4, pang: 360 })])), 16000 - 4 * Math.PI * 6.25 * 10, 0.01, '4 copies over 360 degrees drill four holes on a square plate');
near(V(buildBodies(R, [plateSq, HC({ pcn: 2, pang: 90 })])), 16000 - 2 * Math.PI * 6.25 * 10, 0.01, '2 copies over 90 degrees drill two holes');
{ let hit = false; try { buildBodies(R, [plateSq, HC({ pcn: 1, pang: 360 })]); } catch (e) { hit = /circular count must be a whole number from 2 to 50/.test((e as Error).message); } if (!hit) { console.error('FAIL a circular hole pattern with one copy must be rejected'); process.exit(1); } console.log('ok circular hole pattern rejects a single copy'); }
{ let hit = false; try { buildBodies(R, [plateSq, HC({ pcn: 4, pang: 400 })]); } catch (e) { hit = /total angle/.test((e as Error).message); } if (!hit) { console.error('FAIL a circular hole pattern over 400 degrees must be rejected'); process.exit(1); } console.log('ok circular hole pattern rejects an angle over 360'); }

let tH = false; try { buildBodies(R, [plate, H(100, 5, 0)]); } catch { tH = true; } if (!tH) { console.error('FAIL hole off the part'); process.exit(1); } console.log('ok hole off the part rejected');

// Revolve on the exact kernel: rectangle 5..10 x 0..20 about the Z axis is a tube, volume pi (10^2 - 5^2) 20; a circle r3 at x=10 is a torus, volume 2 pi^2 R r^2
near(V(buildBodies(R, [{ kind: 'revolve', sketch: [rect(5, 0, 10, 20)], depth: 0 }])), Math.PI * 75 * 20, 0.001, 'revolve tube (exact)');
near(V(buildBodies(R, [{ kind: 'revolve', sketch: [{ t: 'circle', c: { x: 10, y: 0 }, r: 3 }], depth: 0 }])), 2 * Math.PI ** 2 * 10 * 9, 0.001, 'revolve torus (exact)');
{ let th = false; try { buildBodies(R, [{ kind: 'revolve', sketch: [rect(-2, 0, 4, 5)], depth: 0 }]); } catch { th = true; } if (!th) { console.error('FAIL revolve across the axis should be rejected'); process.exit(1); } console.log('ok revolve across the axis is rejected'); }
// Revolve about a picked axis line: a rect 5..10 x 0..20 turned about the vertical line through x=2 is a tube of radii 3..8.
{ const axisLine: Entity = { t: 'line', a: { x: 2, y: -5 }, b: { x: 2, y: 30 } };
  const bs = buildBodies(R, [{ kind: 'revolve', sketch: [rect(5, 0, 10, 20), axisLine], depth: 0, rax: 1 }]);
  near(V(bs), Math.PI * 55 * 20, 0.001, 'revolve about a picked vertical line at x=2 (exact)');
  const bb2 = (bs[0] as any).boundingBox.bounds as number[][];
  console.log('picked-axis bbox', JSON.stringify(bb2));
  near(bb2[0][0], -6, 0.01, 'the picked-axis tube starts at x=-6 (axis x=2, outer radius 8)');
  near(bb2[1][0], 10, 0.01, 'the picked-axis tube ends at x=10');
  near(bb2[0][2], 0, 0.01, 'the picked-axis tube starts at z=0');
  near(bb2[1][2], 20, 0.01, 'the picked-axis tube ends at z=20');
  // A slanted axis: the same rect about the 45 degree line through the origin.
  const slant: Entity = { t: 'line', a: { x: 0, y: 0 }, b: { x: 10, y: 10 } };
  const vs = V(buildBodies(R, [{ kind: 'revolve', sketch: [rect(5, 0, 10, 20), slant], depth: 0, rax: 1 }]));
  console.log('slanted picked axis volume', vs.toFixed(3));
  if (!(vs > 1000)) { console.error('FAIL a slanted picked axis must still build a solid, got', vs); process.exit(1); }
  console.log('ok revolve about a slanted picked axis builds a solid');
  let bad2 = false; try { buildBodies(R, [{ kind: 'revolve', sketch: [rect(-5, 0, 5, 20), axisLine], depth: 0, rax: 1 }]); } catch (e) { bad2 = /crosses the picked axis/.test((e as Error).message); }
  if (!bad2) { console.error('FAIL a shape crossing the picked axis must be rejected'); process.exit(1); }
  console.log('ok a shape crossing the picked axis is rejected');
}
// Revolve angle: a partial revolve is the same shape scaled by the fraction of the turn.
{ const full = V(buildBodies(R, [{ kind: 'revolve', sketch: [rect(5, 0, 10, 20)], depth: 0 }]));
  const q = V(buildBodies(R, [{ kind: 'revolve', sketch: [rect(5, 0, 10, 20)], depth: 0, rang: 90 }]));
  const h = V(buildBodies(R, [{ kind: 'revolve', sketch: [rect(5, 0, 10, 20)], depth: 0, rang: 180 }]));
  near(q, full / 4, 0.001, 'revolve 90 degrees = a quarter of the full tube (exact)');
  near(h, full / 2, 0.001, 'revolve 180 degrees = half of the full tube (exact)');
  near(q, Math.PI * 75 * 20 / 4, 0.001, 'revolve 90 degrees matches the closed form');
  for (const [nm, ang] of [['0', 0], ['-90', -90], ['361', 361]] as [string, number][]) { let t = false; try { buildBodies(R, [{ kind: 'revolve', sketch: [rect(5, 0, 10, 20)], depth: 0, rang: ang }]); } catch { t = true; } if (!t) { console.error('FAIL revolve angle must be rejected: ' + nm); process.exit(1); } console.log('ok revolve angle rejected: ' + nm); }
  let th = false; try { buildBodies(R, [{ kind: 'revolve', sketch: [rect(5, 0, 10, 20)], depth: 0, thru: true }]); } catch { th = true; } if (!th) { console.error('FAIL revolve with through all must be rejected'); process.exit(1); } console.log('ok revolve with through all is rejected');
}
// Revolve as a Cut: a quarter of a Ø10 cylinder, 40 mm tall, taken out of a 40x40x10 plate.
{ const p40 = { kind: 'extrude', sketch: [rect(-20, -20, 20, 20)], depth: 10 } as Spec;
  const cut = buildBodies(R, [p40, { kind: 'revolve', sketch: [rect(0, -20, 5, 20)], depth: 0, rang: 90, op: 'cut' }]);
  // The sketch y axis is the height, so the tool runs along Z: only the plate's 10 mm thickness is removed.
  near(V(cut), 16000 - Math.PI * 25 * 10 / 4, 0.001, 'revolve cut removes a quarter cylinder (exact)');
  let t = false; try { buildBodies(R, [{ kind: 'revolve', sketch: [rect(5, 0, 10, 20)], depth: 0, op: 'cut' }]); } catch { t = true; } if (!t) { console.error('FAIL revolve cut with no body must be rejected'); process.exit(1); } console.log('ok revolve cut with no existing solid is rejected');
}
// Sphere: a half disc (true arc plus a line on the axis) revolved about Z is a sphere, volume 4/3 pi r^3
{ const r = 10, h = r * Math.SQRT1_2; const poly = { t: 'poly', pts: [{ x: 0, y: -r }, { x: h, y: -h }, { x: r, y: 0 }, { x: h, y: h }, { x: 0, y: r }], segs: [{ a: { x: 0, y: -r }, b: { x: 0, y: r }, m: { x: r, y: 0 } }, { a: { x: 0, y: r }, b: { x: 0, y: -r } }] } as any;
  near(V(buildBodies(R, [{ kind: 'revolve', sketch: [poly], depth: 0 }])), (4 / 3) * Math.PI * 1000, 0.001, 'revolve half disc = sphere (exact)'); }
// Regression: Shell after Hole + Chamfer used to return an invalid solid (volume 16275 instead of about 6.7k). It must be rejected.
{
  const blk: Spec = { kind: 'extrude', sketch: [rect(0, 0, 40, 35)], depth: 15 };
  const h: Spec = { kind: 'extrude', sketch: [{ t: 'circle', c: { x: 10, y: 10 }, r: 2.5 }], depth: 15, op: 'cut' };
  const sh: Spec = { kind: 'shell', sketch: [], depth: 2, edges: 'top' };
  const chm = (d: number): Spec => ({ kind: 'chamfer', sketch: [], depth: d, edges: 'bottom' });
  let bad = false; try { buildBodies(R, [blk, h, chm(3), sh]); } catch (e) { bad = /invalid/.test((e as Error).message); }
  if (!bad) { console.error('FAIL invalid shell after hole+chamfer must be rejected'); process.exit(1); } console.log('ok invalid Shell (hole+chamfer 3) rejected');
  const v2 = V(buildBodies(R, [blk, chm(2), sh])); if (!(v2 > 5000 && v2 < 6492)) { console.error('FAIL chamfer then shell volume', v2); process.exit(1); } console.log('ok chamfer 2 then shell volume', v2.toFixed(2), '(< plain shell 6492)');
}
// Concave (L-shaped) part: Shell must not be falsely rejected by the validity check.
{
  const L: Spec = { kind: 'extrude', sketch: [{ t: 'poly', pts: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 15 }, { x: 15, y: 15 }, { x: 15, y: 40 }, { x: 0, y: 40 }] }], depth: 12 };
  for (const t of [1, 2, 3]) { const v = V(buildBodies(R, [L, { kind: 'shell', sketch: [], depth: t, edges: 'top' }])); if (!(v > 1000 && v < 11700)) { console.error('FAIL L shell', t, v); process.exit(1); } console.log('ok concave L shell t', t, v.toFixed(1)); }
}

// Sketch planes. A 10 x 20 rectangle extruded 5 on each plane: hand-derived world bounding boxes.
{ const box = (plane: any) => { const b = buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 10, 20)], depth: 5, plane }])[0]; return { bb: (b as any).boundingBox.bounds as number[][], v: R.measureVolume(b) }; };
  const xy = box('XY'); near(xy.bb[1][2], 5, 1e-6, 'XY: extrudes to +Z 5');
  const xz = box('XZ'); near(xz.bb[0][0], 0, 1e-6, 'XZ: x min 0'); near(xz.bb[1][0], 10, 1e-6, 'XZ: x max 10 (sketch x)'); near(xz.bb[0][2], 0, 1e-6, 'XZ: z min 0'); near(xz.bb[1][2], 20, 1e-6, 'XZ: z max 20 (sketch y)'); near(xz.bb[0][1], -5, 1e-6, 'XZ: y min -5 (normal is -Y)'); near(xz.bb[1][1], 0, 1e-6, 'XZ: y max 0'); near(xz.v, 1000, 1e-6, 'XZ volume 1000');
  const yz = box('YZ'); near(yz.bb[0][1], 0, 1e-6, 'YZ: y min 0'); near(yz.bb[1][1], 10, 1e-6, 'YZ: y max 10 (sketch x)'); near(yz.bb[1][2], 20, 1e-6, 'YZ: z max 20 (sketch y)'); near(yz.bb[0][0], 0, 1e-6, 'YZ: x min 0'); near(yz.bb[1][0], 5, 1e-6, 'YZ: x max 5 (normal is +X)'); near(yz.v, 1000, 1e-6, 'YZ volume 1000');
  // a feature on another plane joins an XY plate: plate 40x30x10 plus an XZ block 10x20x5 at y -5..0 that touches the plate's y=0 face
  near(V(buildBodies(R, [plate, { kind: 'extrude', sketch: [rect(0, 0, 10, 20)], depth: 5, plane: 'XZ', op: 'join' }])), 12000 + 1000 - 10 * 10 * 5 * 0 - 0, 0.01, 'XZ join onto the XY plate (overlap: z 0..10 at y -5..0 is outside the plate, so no overlap)'); }

// Sketch axis orientation on a 10 x 20 rectangle extruded 5 (hand bounding boxes). r = quarter turns about the normal, f = flip normal.
{ const bb = (plane: any, orient: any) => { const b = buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 10, 20)], depth: 5, plane, orient }])[0]; return { bb: (b as any).boundingBox.bounds as number[][], v: R.measureVolume(b) }; };
  const chk = (n: string, got: number[][], want: number[][]) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) near(got[i][j], want[i][j], 1e-6, `${n} [${i}][${j}]`); };
  chk('XY r=1', bb('XY', { r: 1 }).bb, [[-20, 0, 0], [0, 10, 5]]);
  chk('XY r=2', bb('XY', { r: 2 }).bb, [[-10, -20, 0], [0, 0, 5]]);
  chk('XY r=3', bb('XY', { r: 3 }).bb, [[0, -10, 0], [20, 0, 5]]);
  chk('XY f', bb('XY', { f: true }).bb, [[0, -20, -5], [10, 0, 0]]);
  chk('XZ r=1', bb('XZ', { r: 1 }).bb, [[-20, -5, 0], [0, 0, 10]]);
  chk('YZ r=1', bb('YZ', { r: 1 }).bb, [[0, -20, 0], [5, 0, 10]]);
  near(bb('XY', { r: 1, f: true }).v, 1000, 1e-6, 'orientation keeps the volume'); }
// Exact ellipse (optional ell on a poly), rotated 30 degrees and cut from a plate
const ellE = (cx: number, cy: number, a: number, b: number, rot: number): Entity => ({ t: 'poly', pts: [{ x: cx + a, y: cy }, { x: cx, y: cy + b }, { x: cx - a, y: cy }, { x: cx, y: cy - b }], ell: { c: { x: cx, y: cy }, a, b, rot } });
near(V(buildBodies(R, [{ kind: 'extrude', sketch: [ellE(20, 15, 15, 5, 30)], depth: 4 }])), Math.PI * 15 * 5 * 4, 0.01, 'exact ellipse extrude volume (rotated 30 deg)');
near(V(buildBodies(R, [plate, { kind: 'extrude', sketch: [ellE(20, 15, 15, 5, 0)], depth: 10, op: 'cut' }])), 12000 - Math.PI * 15 * 5 * 10, 0.01, 'exact ellipse cut from a plate');
// Closed fit-point spline (optional spl on a poly): the sketch curve (splineSample) and the kernel solid use the same cubic spans
import { splineSample, area } from './geometry';
const irr = [[35, 15], [30, 25], [20, 30], [10, 25], [5, 15], [10, 5], [20, 0], [30, 5]].map(([x, y]) => ({ x, y }));
const dense = splineSample(irr, 400);
const vi = V(buildBodies(R, [{ kind: 'extrude', sketch: [{ t: 'poly', pts: splineSample(irr), spl: irr }], depth: 4 }]));
near(vi, Math.abs(area(dense)) * 4, 2653 * 0.0002, 'irregular spline: solid volume equals the drawn curve area x depth (regression for the 0.55 percent display/solid mismatch)');
const circPts = Array.from({ length: 8 }, (_, i) => ({ x: 10 * Math.cos((i * Math.PI) / 4), y: 10 * Math.sin((i * Math.PI) / 4) }));
near(V(buildBodies(R, [{ kind: 'extrude', sketch: [{ t: 'poly', pts: splineSample(circPts), spl: circPts }], depth: 2 }])), Math.PI * 100 * 2, 628.3 * 0.012, 'spline through 8 points on a circle r10 stays within 1.2 percent of the circle (Catmull-Rom is slightly inside)');

// Offset sketch plane: off moves the sketch along its own normal (before orientation). 10 x 20 rectangle, depth 5, off 30.
{ const box = (plane: any, orient?: any) => { const b = buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 10, 20)], depth: 5, plane, orient, off: 30 }])[0]; return { bb: (b as any).boundingBox.bounds as number[][], v: R.measureVolume(b) }; };
  const xy = box('XY'); near(xy.bb[0][2], 30, 1e-6, 'offset XY: z min 30'); near(xy.bb[1][2], 35, 1e-6, 'offset XY: z max 35'); near(xy.v, 1000, 1e-6, 'offset XY: volume unchanged');
  const xz = box('XZ'); near(xz.bb[0][1], -35, 1e-6, 'offset XZ: y min -35 (normal -Y)'); near(xz.bb[1][1], -30, 1e-6, 'offset XZ: y max -30');
  const yz = box('YZ'); near(yz.bb[0][0], 30, 1e-6, 'offset YZ: x min 30'); near(yz.bb[1][0], 35, 1e-6, 'offset YZ: x max 35');
  const fl = box('XY', { f: true }); near(fl.bb[0][2], -35, 1e-6, 'offset XY with flipped normal: z min -35'); near(fl.bb[1][2], -30, 1e-6, 'offset XY with flipped normal: z max -30');
  const z0 = buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 10, 20)], depth: 5, off: 0 }])[0]; near(((z0 as any).boundingBox.bounds as number[][])[0][2], 0, 1e-6, 'off 0 is the plane itself');
  // an offset feature joins a plate: plate 40x30x10 plus a 10x20x5 block at z 10..15 sits on the plate top and fuses
  near(V(buildBodies(R, [plate, { kind: 'extrude', sketch: [rect(0, 0, 10, 20)], depth: 5, off: 10, op: 'join' }])), 12000 + 1000, 0.01, 'offset block on the plate top joins (volume adds)');
}
// Sweep: circle r 3 along a straight path of 20 along the sketch normal = cylinder pi*9*20 (exact); an elbow path adds the second leg; XZ maps the path to -Y; rejected paths.
{ const circ: Entity = { t: 'circle', c: { x: 0, y: 0 }, r: 3 }; const sw = (path: any, plane?: any, extra: any = {}): Spec => ({ kind: 'sweep', sketch: [circ], depth: 1, path, plane, ...extra });
  const B = (s: Spec) => { const b = buildBodies(R, [s])[0]; return { v: R.measureVolume(b), bb: (b as any).boundingBox.bounds as number[][] }; };
  const st = B(sw([{ u: 0, w: 20 }])); near(st.v, Math.PI * 9 * 20, 1e-3, 'sweep straight path = cylinder volume'); near(st.bb[1][2], 20, 1e-6, 'sweep straight: z max 20');
  const el = B(sw([{ u: 0, w: 20 }, { u: 15, w: 35 }])); near(el.v, Math.PI * 9 * (20 + 15 * Math.SQRT2), 5, 'sweep elbow volume close to area x path length'); near(el.bb[1][2] > 36 ? 1 : 0, 1, 0, 'sweep elbow reaches z above 36');
  const xz = B(sw([{ u: 0, w: 20 }], 'XZ')); near(xz.bb[0][1], -20, 1e-6, 'sweep on XZ goes to -Y: y min -20'); near(xz.bb[1][1], 0, 1e-6, 'sweep on XZ: y max 0 (pipe lies on the -Y side)'); near(xz.bb[1][2], 3, 1e-6, 'sweep on XZ: profile circle spans world Z (sketch y): z max 3');
  const of = B(sw([{ u: 0, w: 20 }], 'XY', { off: 10 })); near(of.bb[0][2], 10, 1e-6, 'sweep with offset 10: z min 10'); near(of.bb[1][2], 30, 1e-6, 'sweep with offset 10: z max 30');
  for (const [nm, p] of [['first point sideways', [{ u: 5, w: 10 }]], ['first point downward', [{ u: 0, w: -5 }]], ['duplicate point', [{ u: 0, w: 5 }, { u: 0, w: 5 }]], ['empty path', []]] as [string, any][]) { let t = false; try { buildBodies(R, [sw(p)]); } catch { t = true; } if (!t) { console.error('FAIL sweep rejects', nm); process.exit(1); } console.log('ok sweep rejects', nm); }
  const plateS: Spec = { kind: 'extrude', sketch: [{ t: 'rect', a: { x: -10, y: -10 }, b: { x: 10, y: 10 } }], depth: 5 };
  near(V(buildBodies(R, [plateS, sw([{ u: 0, w: 20 }], 'XY', { op: 'join' })])), 20 * 20 * 5 + Math.PI * 9 * 15, 0.01, 'sweep joined onto a plate: plate + the part of the pipe above it');
}
// Loft: two closed sections drawn in the same sketch axes, dz apart along the normal.
{ const lf = (a: Entity[], b: Entity[], dz: number, extra: any = {}): Spec => ({ kind: 'loft', sketch: a, s2: b, depth: dz, ...extra });
  const B = (s: Spec) => { const b = buildBodies(R, [s])[0]; return { v: R.measureVolume(b), bb: (b as any).boundingBox.bounds as number[][] }; };
  const rr = B(lf([rect(0, 0, 20, 20)], [rect(5, 5, 15, 15)], 10));
  near(rr.v, (10 / 3) * (400 + 100 + 200), 24, 'loft rect 20x20 -> rect 10x10 over 10 mm (frustum 2333.3)');
  near(rr.bb[0][2], 0, 1e-6, 'loft: section 1 sits on the sketch plane (z min 0)');
  near(rr.bb[1][2], 10, 1e-6, 'loft: section 2 sits at z 10');
  near(rr.bb[0][0], 0, 1e-6, 'loft: bottom x min 0 (section 1 size kept)');
  near(rr.bb[1][0], 20, 1e-6, 'loft: bottom x max 20');
  const cc = B(lf([{ t: 'circle', c: { x: 0, y: 0 }, r: 5 }], [{ t: 'circle', c: { x: 0, y: 0 }, r: 10 }], 10));
  near(cc.v, (Math.PI * 10 / 3) * (25 + 100 + 50), 40, 'loft circle r5 -> r10 over 10 mm (frustum 1832.6)');
  const rc = B(lf([rect(0, 0, 20, 20)], [{ t: 'circle', c: { x: 10, y: 10 }, r: 8 }], 12));
  if (!(rc.v > 2500 && rc.v < 4000)) { console.error('FAIL loft rect -> circle volume', rc.v); process.exit(1); } console.log('ok loft rect 20x20 -> circle r8 over 12 mm, volume', rc.v.toFixed(3));
  near(rc.bb[1][2], 12, 1e-6, 'loft rect -> circle: z max 12');
  near(rc.bb[0][0], 0, 1e-6, 'loft rect -> circle: x min 0 from the rectangle');
  const off = B(lf([rect(0, 0, 10, 10)], [rect(2, 2, 8, 8)], 6, { off: 10 }));
  near(off.bb[0][2], 10, 1e-6, 'loft with offset 10: z min 10'); near(off.bb[1][2], 16, 1e-6, 'loft with offset 10: z max 16');
  const xz = B(lf([rect(0, 0, 10, 10)], [rect(2, 2, 8, 8)], 6, { plane: 'XZ' }));
  near(xz.bb[0][1], -6, 1e-6, 'loft on XZ runs to -Y: y min -6'); near(xz.bb[1][1], 0, 1e-6, 'loft on XZ: y max 0');
  near(V(buildBodies(R, [plate, lf([rect(0, 0, 10, 10)], [rect(0, 0, 5, 5)], 10, { off: 10, op: 'join' })])), 12000 + (10 / 3) * (100 + 25 + 50), 20, 'loft joined on the plate top adds the frustum volume');
  for (const [nm, s] of [['same offset', lf([rect(0, 0, 10, 10)], [rect(2, 2, 8, 8)], 0)], ['empty second sketch', lf([rect(0, 0, 10, 10)], [], 10)], ['open shape in the second sketch', lf([rect(0, 0, 10, 10)], [{ t: 'line', a: { x: 0, y: 0 }, b: { x: 5, y: 5 } }], 10)]] as [string, Spec][]) { let t = false; try { buildBodies(R, [s]); } catch { t = true; } if (!t) { console.error('FAIL loft rejects', nm); process.exit(1); } console.log('ok loft rejects', nm); }
}
// Asymmetric extrude: distance A above the sketch plane, distance B below it.
{ const B2 = (s: Spec) => { const b = buildBodies(R, [s])[0]; return { v: R.measureVolume(b), bb: (b as any).boundingBox.bounds as number[][] }; };
  const as = B2({ kind: 'extrude', sketch: [rect(0, 0, 20, 20)], depth: 10, dir: 'asym', depth2: 4 });
  near(as.bb[0][2], -4, 1e-6, 'asymmetric: z min -4 (distance B below the plane)');
  near(as.bb[1][2], 10, 1e-6, 'asymmetric: z max 10 (distance A above the plane)');
  near(as.v, 400 * 14, 1e-6, 'asymmetric volume = area x (A + B)');
  const z0 = B2({ kind: 'extrude', sketch: [rect(0, 0, 20, 20)], depth: 10, dir: 'asym', depth2: 0 });
  near(z0.v, 4000, 1e-6, 'asymmetric with B = 0 equals a normal extrude'); near(z0.bb[0][2], 0, 1e-6, 'asymmetric with B = 0 starts at the plane');
  const off = B2({ kind: 'extrude', sketch: [rect(0, 0, 20, 20)], depth: 10, dir: 'asym', depth2: 4, off: 20 });
  near(off.bb[0][2], 16, 1e-6, 'asymmetric with offset 20: z min 16'); near(off.bb[1][2], 30, 1e-6, 'asymmetric with offset 20: z max 30');
  let ta = false; try { buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 20, 20)], depth: 10, dir: 'asym', depth2: -3 }]); } catch { ta = true; }
  if (!ta) { console.error('FAIL asymmetric with a negative distance B must be rejected'); process.exit(1); } console.log('ok asymmetric with a negative distance B is rejected');
  near(V(buildBodies(R, [plate, { kind: 'extrude', sketch: [rect(5, 5, 15, 15)], depth: 5, dir: 'asym', depth2: 15, op: 'cut' }])), 12000 - 10 * 10 * 5, 0.01, 'asymmetric cut: removes the 10x10x5 part inside the plate');
}
// Through All (Cut only): the distance is ignored and the cut reaches every solid.
{ const tc = (o: Partial<Spec>): Spec => ({ kind: 'extrude', sketch: [rect(5, 5, 15, 15)], depth: 1, op: 'cut', thru: true, ...o });
  near(V(buildBodies(R, [plate, tc({})])), 12000 - 1000, 0.01, 'through all cut (normal, plane at z 0, distance 1 ignored): removes 10x10x10');
  near(V(buildBodies(R, [plate, tc({ dir: 'sym' })])), 12000 - 1000, 0.01, 'through all cut (symmetric)');
  near(V(buildBodies(R, [plate, tc({ dir: 'flip', off: 50 })])), 12000 - 1000, 0.01, 'through all cut from a plane offset 50 above, flipped down');
  near(V(buildBodies(R, [plate, tc({ off: -80 })])), 12000 - 1000, 0.01, 'through all cut from a plane offset 80 below, going up');
  near(V(buildBodies(R, [plate, { kind: 'extrude', sketch: [rect(5, 5, 15, 15)], depth: 1, op: 'cut' }])), 12000 - 100, 0.01, 'the same cut without Through All removes only distance 1');
  for (const [nm, s] of [['join', tc({ op: 'join' })], ['asym', tc({ dir: 'asym', depth2: 2 })], ['revolve', tc({ kind: 'revolve' })]] as [string, Spec][]) { let t = false; try { buildBodies(R, [plate, s]); } catch { t = true; } if (!t) { console.error('FAIL through all must be rejected for ' + nm); process.exit(1); } console.log('ok through all rejected for ' + nm); }
}
// Coil: circle cross-section swept along a helix. Volume = pi r^2 x helix length.
{ const circ = (cx: number, cy: number, r: number): Entity => ({ t: 'circle', c: { x: cx, y: cy }, r });
  const cl = (o: Partial<Spec>): Spec => ({ kind: 'coil', sketch: [circ(10, 0, 1)], depth: 20, pitch: 5, ...o });
  const lenOf = (Rr: number, p: number, H: number) => (H / p) * Math.sqrt((2 * Math.PI * Rr) ** 2 + p ** 2);
  const b = buildBodies(R, [cl({})]); const bbx = (b[0] as any).boundingBox.bounds as number[][];
  near(V(b), Math.PI * 1 * lenOf(10, 5, 20), 0.05, 'coil volume = pi r^2 x helix length (R 10, pitch 5, height 20, wire r 1)');
  near(bbx[1][0], 11, 1e-3, 'coil outer radius 11'); near(bbx[0][2], -1, 0.01, 'coil starts about one wire radius below the start height'); near(bbx[1][2], 21, 0.01, 'coil ends about one wire radius above the height');
  near(V(buildBodies(R, [cl({ sketch: [circ(15, 3, 2)], depth: 30, pitch: 10 })])), Math.PI * 4 * lenOf(15, 10, 30), 0.2, 'coil with R 15, wire r 2, pitch 10, height 30');
  const raised = (buildBodies(R, [cl({ sketch: [circ(10, 7, 1)] })])[0] as any).boundingBox.bounds as number[][]; near(raised[0][2], 6, 0.01, 'start height 7 moves the coil up');
  for (const [nm, s] of [['pitch 0', cl({ pitch: 0 })], ['no pitch', cl({ pitch: undefined })], ['height 0', cl({ depth: 0 })], ['pitch below wire diameter', cl({ pitch: 1.5 })], ['circle crossing the axis', cl({ sketch: [circ(0.5, 0, 1)] })], ['rectangle', cl({ sketch: [rect(5, 0, 7, 2)] })], ['join', cl({ op: 'join' })], ['too many turns', cl({ depth: 2000, pitch: 5 })]] as [string, Spec][]) { let t = false; try { buildBodies(R, [plate, s]); } catch { t = true; } if (!t) { console.error('FAIL coil must be rejected: ' + nm); process.exit(1); } console.log('ok coil rejected: ' + nm); }
}
// Combine: boolean between two separate solids (target body + tool body, 1-based)
const cbA: Spec = { kind: 'extrude', sketch: [rect(0, 0, 20, 20)], depth: 10 };
const cbB: Spec = { kind: 'extrude', sketch: [rect(10, 0, 30, 20)], depth: 10 };
const cbFar: Spec = { kind: 'extrude', sketch: [rect(40, 0, 60, 20)], depth: 10 };
const cb = (op: any, extra: Partial<Spec> = {}) => buildBodies(R, [cbA, cbB, { kind: 'combine', sketch: [], depth: 0, op, tgt: 1, tool: 2, ...extra }]);
near(cb('join').length, 1, 0, 'combine join leaves one body');
near(V(cb('join')), 6000, 1e-6, 'combine join of two overlapping 4000 mm3 boxes counts the overlap once: 6000');
near(V(cb('cut')), 2000, 1e-6, 'combine subtract removes the 2000 mm3 overlap: 2000');
near(V(cb('intersect')), 2000, 1e-6, 'combine intersect keeps only the overlap: 2000');
near(V(buildBodies(R, [cbA, cbB, cbFar, { kind: 'combine', sketch: [], depth: 0, op: 'cut', tgt: 2, tool: 1 }])), 2000 + 4000, 1e-6, 'combine on bodies 2 and 1 leaves body 1 untouched in the list');
const cbRej = (nm: string, feats: Spec[], re: RegExp) => { let hit = false; try { buildBodies(R, feats); } catch (e) { hit = re.test((e as Error).message); } if (!hit) { console.error('FAIL combine ' + nm + ' should be rejected'); process.exit(1); } console.log('ok combine ' + nm + ' rejected'); };
cbRej('with one body', [cbA, { kind: 'combine', sketch: [], depth: 0, op: 'join', tgt: 1, tool: 2 }], /at least two separate solids/);
cbRej('with the same body twice', [cbA, cbB, { kind: 'combine', sketch: [], depth: 0, op: 'join', tgt: 1, tool: 1 }], /must be different bodies/);
cbRej('with a body number out of range', [cbA, cbB, { kind: 'combine', sketch: [], depth: 0, op: 'join', tgt: 1, tool: 3 }], /whole numbers from 1 to 2/);
cbRej('join on bodies that do not touch', [cbA, cbFar, { kind: 'combine', sketch: [], depth: 0, op: 'join', tgt: 1, tool: 2 }], /must touch or overlap/);
cbRej('subtract with no overlap', [cbA, cbFar, { kind: 'combine', sketch: [], depth: 0, op: 'cut', tgt: 1, tool: 2 }], /does not overlap the target/);
cbRej('intersect with no overlap', [cbA, cbFar, { kind: 'combine', sketch: [], depth: 0, op: 'intersect', tgt: 1, tool: 2 }], /result is empty/);
// Pattern: rectangular (along X and Y) and circular (around Z)
const patV = (extra: Partial<Spec>) => buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 40, 30)], depth: 10 }, { kind: 'pattern', sketch: [], depth: 0, ...extra }]);
near(patV({ pat: 'rect', pcn: 3, pcn2: 1, psp: 50 }).length, 3, 0, 'rectangular pattern 3 along X makes 3 solids');
near(V(patV({ pat: 'rect', pcn: 3, pcn2: 1, psp: 50 })), 36000, 1e-6, 'three 12000 mm3 plates: 36000');
near(V(patV({ pat: 'rect', pcn: 2, pcn2: 2, psp: 50, psp2: 40 })), 48000, 1e-6, '2 by 2 pattern of 12000 mm3 plates: 48000');
const circP = buildBodies(R, [{ kind: 'extrude', sketch: [rect(40, 0, 60, 20)], depth: 10 }, { kind: 'pattern', sketch: [], depth: 0, pat: 'circ', pcn: 4, pang: 360 }]);
near(circP.length, 4, 0, 'circular pattern 4 makes 4 solids');
near(V(circP), 16000, 1e-6, 'four 4000 mm3 boxes around Z: 16000');
const patB = (circP as any[])[1].boundingBox.bounds as number[][];
if (!(Math.abs(patB[0][0] + 20) < 1e-6 && Math.abs(patB[1][1] - 60) < 1e-6)) { console.error('FAIL circular copy should sit at 90 degrees', JSON.stringify(patB)); process.exit(1); } console.log('ok the circular copy is rotated 90 degrees about Z');
const patRej = (nm: string, extra: Partial<Spec>, re: RegExp) => { let hit = false; try { patV(extra); } catch (e) { hit = re.test((e as Error).message); } if (!hit) { console.error('FAIL pattern ' + nm + ' should be rejected'); process.exit(1); } console.log('ok pattern ' + nm + ' rejected'); };
patRej('with 1 by 1 copies', { pat: 'rect', pcn: 1, pcn2: 1 }, /2 copies or more/);
patRej('with a fractional count', { pat: 'rect', pcn: 2.5 }, /whole numbers/);
patRej('with more than 200 solids', { pat: 'rect', pcn: 50, pcn2: 50, psp: 50 }, /more than 200 solids/);
patRej('circular with a zero angle', { pat: 'circ', pcn: 4, pang: 0 }, /total angle/);
patRej('circular with one copy', { pat: 'circ', pcn: 1 }, /whole numbers/);
let patNoBody = false; try { buildBodies(R, [{ kind: 'pattern', sketch: [], depth: 0, pat: 'rect' }]); } catch (e) { patNoBody = /needs an existing solid/.test((e as Error).message); } if (!patNoBody) { console.error('FAIL pattern without a body'); process.exit(1); } console.log('ok pattern without a body rejected');
// Hole types: counterbore and countersink on the 40x30x10 plate
const HV = (extra: Partial<Spec>) => V(buildBodies(R, [plate, { kind: 'hole', sketch: [{ t: 'circle', c: { x: 20, y: 15 }, r: 5 }], depth: 0, ...extra }]));
near(HV({}), 12000 - Math.PI * 25 * 10, 0.01, 'simple through hole d10 removes pi*25*10');
near(HV({ htype: 'cbore', hd2: 20, hdep2: 3 }), 12000 - Math.PI * 25 * 10 - Math.PI * 75 * 3, 0.01, 'counterbore d20 3 mm deep removes the ring above the hole');
near(HV({ htype: 'csink', hd2: 20, hang: 90 }), 12000 - Math.PI * 25 * 10 - ((Math.PI * 5 / 3) * (100 + 50 + 25) - Math.PI * 25 * 5), 0.01, 'countersink d20 at 90 deg removes the cone ring above the hole');
const holeRej = (nm: string, extra: Partial<Spec>, re: RegExp) => { let hit = false; try { HV(extra); } catch (e) { hit = re.test((e as Error).message); } if (!hit) { console.error('FAIL hole ' + nm + ' should be rejected'); process.exit(1); } console.log('ok hole ' + nm + ' rejected'); };
holeRej('counterbore smaller than the hole', { htype: 'cbore', hd2: 8, hdep2: 3 }, /larger than the hole diameter/);
holeRej('counterbore with no head depth', { htype: 'cbore', hd2: 20, hdep2: 0 }, /head depth/);
holeRej('countersink at 200 deg', { htype: 'csink', hd2: 20, hang: 200 }, /between 10 and 180/);
holeRej('with an unknown type', { htype: 'zzz' as any }, /must be simple, counterbore or countersink/);
// Mirror: a copy reflected across a world plane, optionally keeping the original
const mirB = (extra: Partial<Spec>) => buildBodies(R, [box20, { kind: 'mirror', sketch: [], depth: 0, ...extra }]);
const m1 = mirB({ plane: 'XY' });
near(m1.length, 2, 0, 'mirror XY keeps the original and adds one copy');
near(V(m1), 16000, 1e-6, 'the mirrored copy has the same volume: 16000 in total');
const m1b = (m1[1] as any).boundingBox.bounds as number[][];
if (!(Math.abs(m1b[1][2]) < 1e-6 && Math.abs(m1b[0][2] + 20) < 1e-6)) { console.error('FAIL mirror XY copy should sit below the plane', JSON.stringify(m1b)); process.exit(1); } console.log('ok the XY copy is reflected to z -20..0');
const m2 = mirB({ plane: 'XY', off: 30 }); const m2b = (m2[1] as any).boundingBox.bounds as number[][];
if (!(Math.abs(m2b[0][2] - 40) < 1e-6 && Math.abs(m2b[1][2] - 60) < 1e-6)) { console.error('FAIL mirror XY at 30 should land at z 40..60', JSON.stringify(m2b)); process.exit(1); } console.log('ok mirror across XY at 30 lands at z 40..60');
const m3 = mirB({ plane: 'YZ', off: 10 }); const m3b = (m3[1] as any).boundingBox.bounds as number[][];
if (!(Math.abs(m3b[0][0]) < 1e-6 && Math.abs(m3b[1][0] - 20) < 1e-6)) { console.error('FAIL mirror YZ at 10 should land at x 0..20', JSON.stringify(m3b)); process.exit(1); } console.log('ok mirror across YZ at 10 lands at x 0..20');
const m4 = mirB({ plane: 'XZ', keep: false }); near(m4.length, 1, 0, 'keep:false drops the original');
const m4b = (m4[0] as any).boundingBox.bounds as number[][];
if (!(Math.abs(m4b[0][1] + 20) < 1e-6 && Math.abs(m4b[1][1]) < 1e-6)) { console.error('FAIL mirror XZ copy should sit at y -20..0', JSON.stringify(m4b)); process.exit(1); } console.log('ok mirror across XZ with keep:false leaves only the copy at y -20..0');
let mirNo = false; try { buildBodies(R, [{ kind: 'mirror', sketch: [], depth: 0, plane: 'XY' }]); } catch (e) { mirNo = /needs an existing solid/.test((e as Error).message); } if (!mirNo) { console.error('FAIL mirror without a body'); process.exit(1); } console.log('ok mirror without a body rejected');
let mirBad = false; try { mirB({ plane: 'XY', off: NaN }); } catch (e) { mirBad = /plane offset must be a number/.test((e as Error).message); } if (!mirBad) { console.error('FAIL mirror with a bad offset'); process.exit(1); } console.log('ok mirror with a non-numeric offset rejected');
// Import: a STEP part enters the feature list as a body and later features apply to it
const stepBlob = R.exportSTEP([{ shape: buildBodies(R, [box20])[0] }]);
const impShape = await R.importSTEP(stepBlob);
near(R.measureVolume(impShape as any), 8000, 1e-6, 'a 20 mm cube survives a STEP round trip at 8000 mm3');
const impB = buildBodies(R, [{ kind: 'import', sketch: [], depth: 0, shapes: [impShape as any] }]);
near(impB.length, 1, 0, 'an import feature gives one body');
near(V(impB), 8000, 1e-6, 'the imported body keeps its exact volume');
const impMix = buildBodies(R, [box20, { kind: 'import', sketch: [], depth: 0, shapes: [impShape as any] }]);
near(impMix.length, 2, 0, 'an import after a part gives two bodies');
near(V(impMix), 16000, 1e-6, 'the part and the import add up to 16000 mm3');
const impMir = buildBodies(R, [box20, { kind: 'mirror', sketch: [], depth: 0, plane: 'XY' }, { kind: 'import', sketch: [], depth: 0, shapes: [impShape as any] }]);
near(impMir.length, 3, 0, 'a later import adds a body after the mirror copy');
near(V(impMir), 24000, 1e-6, 'all three bodies add up to 24000 mm3');
const impSeed = buildBodies(R, [{ kind: 'mirror', sketch: [], depth: 0, plane: 'YZ', off: 10 }], [impShape as any]);
near(impSeed.length, 2, 0, 'a seeded build mirrors the seeded body');
near(V(impSeed), 16000, 1e-6, 'the seeded mirror keeps both volumes');
let impNo = false; try { buildBodies(R, [{ kind: 'import', sketch: [], depth: 0 }]); } catch (e) { impNo = /has no solid/.test((e as Error).message); } if (!impNo) { console.error('FAIL import with no shapes should be rejected'); process.exit(1); } console.log('ok an import feature with no shapes is rejected');
// Extrude To: extrude up to a plane position along the sketch normal
const toB = (extra: Partial<Spec>) => buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 20, 20)], depth: 0, dir: 'to', ...extra }]);
near(V(toB({ to: 25 })), 10000, 1e-6, 'To a plane at 25 mm from a sketch at 0 gives 20x20x25 = 10000 mm3');
const toB2 = toB({ to: 25, off: 5 });
near(V(toB2), 8000, 1e-6, 'To 25 mm from a sketch at 5 mm gives 20 mm of height = 8000 mm3');
const tz2 = (toB2[0] as any).boundingBox.bounds as number[][];
if (!(Math.abs(tz2[0][2] - 5) < 1e-6 && Math.abs(tz2[1][2] - 25) < 1e-6)) { console.error('FAIL To should span z 5..25', JSON.stringify(tz2)); process.exit(1); } console.log('ok the To body spans z 5..25');
near(V(buildBodies(R, [plate, { kind: 'extrude', sketch: [{ t: 'circle', c: { x: 20, y: 15 }, r: 5 }], depth: 0, dir: 'to', to: 5, op: 'cut' }])), 12000 - Math.PI * 25 * 5, 0.01, 'To with Cut removes a 5 mm deep pocket');
const toRej = (spec: Spec, re: RegExp, m: string) => { let hit = false; try { buildBodies(R, [spec]); } catch (e) { hit = re.test((e as Error).message); } if (!hit) { console.error('FAIL ' + m); process.exit(1); } console.log('ok ' + m); };
toRej({ kind: 'extrude', sketch: [rect(0, 0, 20, 20)], depth: 0, dir: 'to', to: 3, off: 5 }, /must be above the sketch plane/, 'To below the sketch plane is rejected');
toRej({ kind: 'extrude', sketch: [rect(0, 0, 20, 20)], depth: 0, dir: 'to', to: NaN }, /must be a number/, 'To with a non-numeric plane is rejected');
toRej({ kind: 'extrude', sketch: [rect(0, 0, 20, 20)], depth: 0, dir: 'to', to: 20, thru: true, op: 'cut' }, /Through All works only/, 'To together with Through All is rejected');
toRej({ kind: 'sweep', sketch: [rect(0, 0, 20, 20)], depth: 1, dir: 'to', to: 20, path: [{ u: 0, w: 20 }] }, /To works only with Extrude/, 'To on a Sweep is rejected');
// Thicken/Offset: every face moves out or in by a distance
const offB = (d: number) => buildBodies(R, [box20, { kind: 'thicken', sketch: [], depth: d }]);
const offIn = offB(-2);
near(offIn.length, 1, 0, 'an inward offset keeps one body');
near(V(offIn), 4096, 1e-6, 'an inward offset of 2 mm on a 20 mm cube gives a 16 mm cube = 4096 mm3');
const offInBB = (offIn[0] as any).boundingBox.bounds as number[][];
if (!(Math.abs(offInBB[0][0] - 2) < 1e-6 && Math.abs(offInBB[1][0] - 18) < 1e-6)) { console.error('FAIL inward offset should span 2..18', JSON.stringify(offInBB)); process.exit(1); } console.log('ok the inward offset body spans 2..18');
const offOut = offB(2); const ov = V(offOut); const offOutBB = (offOut[0] as any).boundingBox.bounds as number[][];
console.log('ok outward offset of 2 mm on a 20 mm cube', ov.toFixed(3));
if (!(ov > 13000 && ov < 13824.001)) { console.error('FAIL an outward offset should grow the body but round its corners', ov); process.exit(1); } console.log('ok the outward offset grows the cube and rounds the corners');
if (!(Math.abs(offOutBB[0][0] + 2) < 1e-6 && Math.abs(offOutBB[1][0] - 22) < 1e-6)) { console.error('FAIL outward offset should span -2..22', JSON.stringify(offOutBB)); process.exit(1); } console.log('ok the outward offset body spans -2..22');
const offRej = (spec: Spec, re: RegExp, m: string, list: Spec[] = [box20]) => { let hit = false; try { buildBodies(R, [...list, spec]); } catch (e) { hit = re.test((e as Error).message); } if (!hit) { console.error('FAIL ' + m); process.exit(1); } console.log('ok ' + m); };
offRej({ kind: 'thicken', sketch: [], depth: 0 }, /other than 0/, 'an offset of 0 is rejected');
offRej({ kind: 'thicken', sketch: [], depth: NaN }, /other than 0/, 'a non-numeric offset is rejected');
offRej({ kind: 'thicken', sketch: [], depth: -12 }, /cannot be offset|would disappear/, 'an inward offset larger than the body is rejected');
offRej({ kind: 'thicken', sketch: [], depth: 5 }, /needs an existing solid/, 'an offset with no body is rejected', []);
// Direct: move the whole body by a typed distance
const dirB = (mv: [number, number, number], list: Spec[] = [box20]) => buildBodies(R, [...list, { kind: 'direct', sketch: [], depth: 0, mv }]);
const dm = dirB([10, 20, 30]);
near(V(dm), 8000, 1e-6, 'Direct keeps the volume: a 20 mm cube stays 8000 mm3');
{ const bb = (dm[0] as any).boundingBox.bounds as number[][];
  if (!(Math.abs(bb[0][0] - 10) < 1e-6 && Math.abs(bb[1][0] - 30) < 1e-6 && Math.abs(bb[0][2] - 30) < 1e-6 && Math.abs(bb[1][2] - 50) < 1e-6)) { console.error('FAIL Direct should move the cube to x 10..30 and z 30..50', JSON.stringify(bb)); process.exit(1); } console.log('ok Direct moves the body to x 10..30 and z 30..50'); }
near(dirB([-5, 0, 0])[0].boundingBox.bounds[1][0], 15, 1e-6, 'a negative X move shifts the cube to x -5..15');
const dirRej = (spec: Spec, re: RegExp, m: string, list: Spec[] = [box20]) => { let hit = false; try { buildBodies(R, [...list, spec]); } catch (e) { hit = re.test((e as Error).message); } if (!hit) { console.error('FAIL ' + m); process.exit(1); } console.log('ok ' + m); };
dirRej({ kind: 'direct', sketch: [], depth: 0, mv: [0, 0, 0] }, /nothing would change/, 'a zero move is rejected');
dirRej({ kind: 'direct', sketch: [], depth: 0 }, /three numbers/, 'a missing move is rejected');
dirRej({ kind: 'direct', sketch: [], depth: 0, mv: [0, 0, 200000] }, /between -100000 and 100000/, 'a move beyond the limit is rejected');
dirRej({ kind: 'direct', sketch: [], depth: 0, mv: [1, 1, 1] }, /needs an existing solid/, 'Direct with no body is rejected', []);
// Thread: a real modeled helical thread on a circle
const circ = (x: number, y: number, r: number) => ({ t: 'circle', c: { x, y }, r }) as any;
const thrB = (extra: Partial<Spec>, list: Spec[] = []) => buildBodies(R, [...list, { kind: 'thread', sketch: [circ(0, 0, 6)], depth: 10, pitch: 3, ...extra }]);
const th1 = thrB({});
near(th1.length, 1, 0, 'a threaded shaft is one body');
const tv = V(th1); console.log('threaded shaft volume', tv.toFixed(3));
if (!(tv > 1130.98 && tv < 1400)) { console.error('FAIL a threaded shaft must be bigger than its plain cylinder (1130.973) and stay plausible, got', tv); process.exit(1); } console.log('ok a threaded shaft is bigger than its plain cylinder');
{ const b1 = (th1[0] as any).boundingBox.bounds as number[][];
  if (!(b1[1][0] > 6.4 && b1[1][0] < 8.5 && Math.abs(b1[1][2] - 10) < 1e-3 && Math.abs(b1[0][2]) < 1e-3)) { console.error('FAIL the thread should stand proud of radius 6 and be 10 mm long', JSON.stringify(b1)); process.exit(1); } console.log('ok the thread stands proud of the shaft and spans z 0..10'); }
const thCut = buildBodies(R, [plate, { kind: 'thread', sketch: [circ(20, 15, 5)], depth: 10, pitch: 2, op: 'cut' }]);
near(thCut.length, 1, 0, 'a threaded hole leaves one body');
const tcv = V(thCut); console.log('plate with a threaded hole', tcv.toFixed(3));
if (!(tcv > 11100 && tcv < 11400)) { console.error('FAIL a threaded hole in the 12000 plate should remove about 725 mm3, got', tcv); process.exit(1); } console.log('ok a threaded hole removes the hole less the thread it leaves standing');
const thrRej = (spec: Spec, re: RegExp, m: string, list: Spec[] = []) => { let hit = false; try { buildBodies(R, [...list, spec]); } catch (e) { hit = re.test((e as Error).message); } if (!hit) { console.error('FAIL ' + m); process.exit(1); } console.log('ok ' + m); };
thrRej({ kind: 'thread', sketch: [rect(0, 0, 10, 10)], depth: 10, pitch: 2 }, /needs one circle/, 'a thread on a sketch with no circle is rejected');
thrRej({ kind: 'thread', sketch: [circ(0, 0, 6)], depth: 10, pitch: 0.1 }, /0.2 mm or more/, 'a pitch below 0.2 mm is rejected');
thrRej({ kind: 'thread', sketch: [circ(0, 0, 6)], depth: 10, pitch: 8 }, /at most half the length/, 'a pitch larger than half the length is rejected');
thrRej({ kind: 'thread', sketch: [circ(0, 0, 6)], depth: 10, pitch: 2, op: 'cut' }, /needs an existing solid/, 'a threaded hole with no body is rejected');
thrRej({ kind: 'thread', sketch: [circ(0, 0, 6)], depth: 10, pitch: 2, op: 'intersect' }, /use New Solid, Join or Cut/, 'Thread with Intersect is rejected');
// Fillet / chamfer on the edges picked in the 3D view (world points on the edge lines)
const pickFil = (kind: 'fillet' | 'chamfer', pts: number[][], r = 2) => V(buildBodies(R, [plate, { kind, sketch: [], depth: r, edges: 'picked', epick: pts }]));
const vPick1 = pickFil('fillet', [[40, 0, 5]]);
console.log('one picked edge fillet', vPick1.toFixed(3));
if (!(Math.abs(vPick1 - 11991.42) < 0.05)) { console.error('FAIL fillet on one picked edge should remove one corner (11991.42), got', vPick1); process.exit(1); } console.log('ok fillet on one picked edge matches the measured 11991.42');
const vPick2 = pickFil('fillet', [[40, 0, 5], [0, 0, 5]]);
console.log('two picked edges fillet', vPick2.toFixed(3));
if (!(Math.abs(vPick2 - 11982.83) < 0.05)) { console.error('FAIL fillet on two picked edges should remove two corners (11982.83), got', vPick2); process.exit(1); } console.log('ok fillet on two picked edges removes both');
const vAll = V(buildBodies(R, [plate, { kind: 'fillet', sketch: [], depth: 2, edges: 'all' }]));
if (!(vPick2 > vAll && vPick2 < vPick1)) { console.error('FAIL two picked edges must sit between one picked edge and all edges', vPick2, vAll, vPick1); process.exit(1); } console.log('ok picked edges remove less than all edges and more than one');
const vChPick = pickFil('chamfer', [[40, 0, 5]]);
console.log('one picked edge chamfer', vChPick.toFixed(3));
if (!(Math.abs(vChPick - 11980) < 0.05)) { console.error('FAIL chamfer on one picked edge should be 11980, got', vChPick); process.exit(1); } console.log('ok chamfer on one picked edge matches the measured 11980');
{ let hit = false; try { pickFil('fillet', [[40, 0, 60]]); } catch (e) { hit = /no edge was selected|landed on an edge/.test((e as Error).message); } if (!hit) { console.error('FAIL a picked point off every edge must be refused'); process.exit(1); } console.log('ok a picked point that sits on no edge is refused'); }
{ let hit = false; try { buildBodies(R, [plate, { kind: 'fillet', sketch: [], depth: 2, edges: 'picked' }]); } catch (e) { hit = /no edge was picked/.test((e as Error).message); } if (!hit) { console.error('FAIL Edges: picked with no points must be refused'); process.exit(1); } console.log('ok picked edges with no points is refused'); }
// Shell: the face that stays open is picked in the 3D view
const shellPick = (pts: number[][]) => V(buildBodies(R, [plate, { kind: 'shell', sketch: [], depth: 2, edges: 'picked', fpick: pts }]));
const vOpenTop = shellPick([[20, 15, 10]]);
console.log('shell open on the picked top face', vOpenTop.toFixed(2));
if (!(Math.abs(vOpenTop - 4512) < 0.05)) { console.error('FAIL shell on the picked top face should leave 4512 mm3, got', vOpenTop); process.exit(1); } console.log('ok shell on the picked top face matches the measured 4512');
const vOpenSide = shellPick([[40, 15, 5]]);
console.log('shell open on a picked side face', vOpenSide.toFixed(2));
if (!(Math.abs(vOpenSide - 6072) < 0.05)) { console.error('FAIL shell on a picked side face should leave 6072 mm3, got', vOpenSide); process.exit(1); } console.log('ok shell on a picked side face matches the measured 6072 and differs from the top');
{ let hit = false; try { shellPick([[200, 200, 200]]); } catch (e) { hit = /flat face/.test((e as Error).message); } if (!hit) { console.error('FAIL a picked point off every face must be refused'); process.exit(1); } console.log('ok a picked point that sits on no flat face is refused'); }
{ let hit = false; try { buildBodies(R, [plate, { kind: 'shell', sketch: [], depth: 2, edges: 'picked' }]); } catch (e) { hit = /no face was picked/.test((e as Error).message); } if (!hit) { console.error('FAIL Shell with Edges: picked and no face must be refused'); process.exit(1); } console.log('ok Shell with picked faces and no points is refused'); }
// Rib: a thin wall along one sketch line, fused to the part
const lineE = (x0: number, y0: number, x1: number, y1: number) => ({ t: 'line', a: { x: x0, y: y0 }, b: { x: x1, y: y1 } }) as any;
const ribB = (extra: Partial<Spec>) => buildBodies(R, [plate, { kind: 'rib', sketch: [lineE(0, 15, 40, 15)], depth: 20, rw: 4, ...extra }]);
const rb1 = ribB({});
near(rb1.length, 1, 0, 'a rib fuses into the part and leaves one body');
near(V(rb1), 13600, 0.01, 'a 4 mm wall, 20 mm high over a 40 mm line on a 12000 mm3 plate gives 13600 mm3');
const rbBB = (rb1[0] as any).boundingBox.bounds as number[][];
if (!(Math.abs(rbBB[1][2] - 20) < 1e-6 && Math.abs(rbBB[0][2]) < 1e-6)) { console.error('FAIL the rib should rise to z 20', JSON.stringify(rbBB)); process.exit(1); } console.log('ok the rib rises from z 0 to z 20');
const rb2 = ribB({ rw: 8 });
near(V(rb2), 12000 + 40 * 8 * 10, 0.01, 'doubling the width doubles the part of the wall above the plate');
// A rib drawn on a sketch plane that sits on the plate's top face (offset 10) rises from that plane.
const ribOff = buildBodies(R, [plate, { kind: 'rib', sketch: [lineE(0, 15, 20, 15)], depth: 20, rw: 6, off: 10 }]);
near(ribOff.length, 1, 0, 'a rib on the top face fuses into the part and leaves one body');
near(V(ribOff), 14400, 0.01, '20 x 6 mm at 20 mm above the sketch plane adds 2400 mm3, not 1440');
const rbOffBB = (ribOff[0] as any).boundingBox.bounds as number[][];
if (!(Math.abs(rbOffBB[1][2] - 30) < 1e-6 && Math.abs(rbOffBB[0][2]) < 1e-6)) { console.error('FAIL the rib on the top face should rise from z 10 to z 30', JSON.stringify(rbOffBB)); process.exit(1); } console.log('ok the rib rises from z 10 to z 30');
const ribNoOff = buildBodies(R, [plate, { kind: 'rib', sketch: [lineE(0, 15, 20, 15)], depth: 20, rw: 6 }]);
near(V(ribNoOff), 12000 + 20 * 6 * 10, 0.01, 'without the offset the same rib still only adds the part above the plate, 1200 mm3');
const ribRej = (extra: Partial<Spec>, re: RegExp, m: string, list: Spec[] = [plate]) => { let hit = false; try { buildBodies(R, [...list, { kind: 'rib', sketch: [lineE(0, 15, 40, 15)], depth: 20, rw: 4, ...extra }]); } catch (e) { hit = re.test((e as Error).message); } if (!hit) { console.error('FAIL ' + m); process.exit(1); } console.log('ok ' + m); };
ribRej({ rw: 0 }, /width must be greater than 0/, 'a rib with no width is rejected');
ribRej({ depth: 0 }, /height must be greater than 0/, 'a rib with no height is rejected');
ribRej({ sketch: [rect(0, 0, 10, 10)] }, /needs one straight line/, 'a rib without a line is rejected');
ribRej({ sketch: [lineE(0, 100, 40, 100)] }, /must touch the part/, 'a rib whose wall misses the part is rejected');
ribRej({}, /needs an existing solid/, 'a rib with no body is rejected', []);
// Fillet / Chamfer / Shell / Draft on a part sketched on XZ or YZ: the same operations run in the part's own frame,
// so the picked "vertical" edges and the "top" face are the part's, not the world's.
const cornerA = (r: number) => r * r * (1 - Math.PI / 4);
const modOf = (kind: 'fillet' | 'chamfer' | 'shell' | 'draft', depth: number, extra: Partial<Spec> = {}): Spec => ({ kind, sketch: [], depth, ...extra });
const sidePlate = (P: 'XZ' | 'YZ') => (P === 'XZ' ? plateXZ : plateYZ);
for (const P of ['XZ', 'YZ'] as const) {
  near(V(buildBodies(R, [sidePlate(P), modOf('fillet', 3, { edges: 'vertical' })])), 12000 - 4 * cornerA(3) * 10, 0.01, `fillet r3 on the 4 upright edges of a ${P} plate removes 4 corner rounds`);
  near(V(buildBodies(R, [sidePlate(P), modOf('chamfer', 2, { edges: 'vertical' })])), 12000 - 4 * 2 * 2 / 2 * 10, 0.01, `chamfer 2 on the 4 upright edges of a ${P} plate removes 4 corner cuts`);
  near(V(buildBodies(R, [sidePlate(P), modOf('shell', 2, { edges: 'top' })])), 12000 - 36 * 26 * 8, 0.01, `shell 2 open on the top face of a ${P} plate leaves the 2 mm walls`);
  near(V(buildBodies(R, [sidePlate(P), modOf('draft', 5)])), 11397.785, 0.01, `draft 5 degrees on a ${P} plate matches the XY result`);
}
// Picked edges and faces are picked in the 3D view in world coordinates: an XZ plate's upright edge at sketch (0,0)
// runs along world Y at x 0, z 0; its top face is the plane world y = -10.
const pickMod = (P: 'XZ' | 'YZ', kind: 'fillet' | 'chamfer' | 'shell', depth: number, pts: number[][]) => V(buildBodies(R, [sidePlate(P), modOf(kind, depth, { edges: 'picked', ...(kind === 'shell' ? { fpick: pts } : { epick: pts }) })]));
near(pickMod('XZ', 'fillet', 3, [[0, -5, 0]]), 12000 - cornerA(3) * 10, 0.01, 'a picked upright edge on an XZ plate fillets exactly one corner');
near(pickMod('XZ', 'fillet', 3, [[0, -5, 0], [0, -5, 30]]), 12000 - 2 * cornerA(3) * 10, 0.01, 'two picked upright edges on an XZ plate fillet two corners');
near(pickMod('YZ', 'chamfer', 2, [[5, 0, 0]]), 12000 - 2 * 2 / 2 * 10, 0.01, 'a picked upright edge on a YZ plate chamfers exactly one corner');
near(pickMod('XZ', 'shell', 2, [[20, -10, 15]]), 12000 - 36 * 26 * 8, 0.01, 'the picked top face of an XZ plate opens the shell');
near(pickMod('YZ', 'shell', 2, [[10, 20, 15]]), 12000 - 36 * 26 * 8, 0.01, 'the picked top face of a YZ plate opens the shell');
{ let hit = false; try { pickMod('XZ', 'fillet', 3, [[0, 5, 0]]); } catch (e) { hit = /landed on an edge/.test((e as Error).message); } if (!hit) { console.error('FAIL a point on the other side of an XZ plate must not pick an edge'); process.exit(1); } console.log('ok a point that sits on no edge of an XZ plate is refused'); }
// Draft on the faces you pick: only those side faces are tilted, the rest of the part is left alone.
const draftPick = (P: 'XY' | 'XZ' | 'YZ', pts: number[][]) => V(buildBodies(R, [{ kind: 'extrude', sketch: [rect(0, 0, 40, 30)], depth: 10, plane: P }, { kind: 'draft', sketch: [], depth: 5, edges: 'picked', fpick: pts }]));
near(draftPick('XY', [[40, 15, 5]]), 12000 - 0.5 * 10 * (10 * Math.tan(5 * Math.PI / 180)) * 30, 0.01, 'draft 5 deg on one picked side face of an XY plate removes exactly one wedge');
near(draftPick('XZ', [[20, -5, 30]]), 12000 - 0.5 * 10 * (10 * Math.tan(5 * Math.PI / 180)) * 40, 0.01, 'draft 5 deg on one picked side face of an XZ plate removes exactly one wedge');
{ let hit = false; try { draftPick('XY', [[20, 15, 10]]); } catch (e) { hit = /horizontal/.test((e as Error).message); } if (!hit) { console.error('FAIL Draft on a picked horizontal face must be refused with the reason'); process.exit(1); } console.log('ok Draft on a picked horizontal face is refused (nothing to tilt)'); }
{ let hit = false; try { draftPick('XY', [[200, 200, 200]]); } catch (e) { hit = /flat face/.test((e as Error).message); } if (!hit) { console.error('FAIL Draft on a picked point off every face must be refused'); process.exit(1); } console.log('ok Draft on a point that sits on no face is refused'); }
// Revolve with Join / Cut / Intersect (the plan used to say "New Solid only"). The revolve sweeps the profile around
// the world Z axis through the origin: profile x is the radius, profile y is the height along Z.
// Profile x 5..10, y -5..15 on the 12000 plate: the part inside the plate is a quarter of the annulus (x>0, y>0)
// over the plate's 10 mm thickness = 0.25 * pi * (100 - 25) * 10 = 589.049.
const revProf = [rect(5, -5, 10, 15)];
const revOp = (op: 'cut' | 'join' | 'intersect') => V(buildBodies(R, [plate, { kind: 'revolve', sketch: revProf, depth: 10, op }]));
near(revOp('cut'), 12000 - 0.25 * Math.PI * 75 * 10, 0.01, 'Revolve + Cut removes exactly the quarter annulus inside the plate');
near(revOp('join'), 12000 + Math.PI * 75 * 20 - 0.25 * Math.PI * 75 * 10, 0.01, 'Revolve + Join adds the tube minus the part already inside the plate');
near(revOp('intersect'), 0.25 * Math.PI * 75 * 10, 0.01, 'Revolve + Intersect keeps only the shared quarter annulus');
near(V(buildBodies(R, [plate, { kind: 'revolve', sketch: revProf, depth: 10 }])), 12000 + Math.PI * 75 * 20, 0.01, 'Revolve + New Solid still adds a separate tube');
// Picking a curved edge (a cylinder rim, a hole rim) for Fillet and Chamfer. Only straight edges used to match, and
// clicking a rim said "none of the picked points landed on an edge", which was false.
const rimCut = (a: number, f: number) => { const A = f * f - Math.PI * f * f / 4; const rc = (f * f * (a - f / 2) - (Math.PI * f * f / 4) * (a - f + 4 * f / (3 * Math.PI))) / A; return 2 * Math.PI * rc * A; };
const cyl: Spec = { kind: 'extrude', sketch: [{ t: 'circle', c: { x: 0, y: 0 }, r: 10 }], depth: 20 };
near(V(buildBodies(R, [cyl])), Math.PI * 100 * 20, 0.01, 'the test cylinder is pi * 100 * 20');
near(V(buildBodies(R, [cyl, { kind: 'fillet', sketch: [], depth: 2, edges: 'picked', epick: [[10, 0, 20]] }])), Math.PI * 100 * 20 - rimCut(10, 2), 0.02, 'fillet r2 on the picked top rim of a cylinder removes one quarter-round ring');
near(V(buildBodies(R, [cyl, { kind: 'chamfer', sketch: [], depth: 2, edges: 'picked', epick: [[0, 10, 20]] }])), Math.PI * 100 * 20 - 2 * Math.PI * (10 - 2 / 3) * 2, 0.02, 'chamfer 2 on the picked top rim removes the 2x2 ring');
// A hole rim is the same quarter-round shape at the hole radius, and the pick does not have to sit exactly on a sample.
const rimCutIn = (a: number, f: number) => { const A = f * f - Math.PI * f * f / 4; const rc = (f * f * (a + f / 2) - (Math.PI * f * f / 4) * (a + f - 4 * f / (3 * Math.PI))) / A; return 2 * Math.PI * rc * A; };
near(V(buildBodies(R, [plate, { kind: 'extrude', sketch: [{ t: 'circle', c: { x: 20, y: 15 }, r: 5 }], depth: 10, op: 'cut' }, { kind: 'fillet', sketch: [], depth: 2, edges: 'picked', epick: [[24.9518, 15.9802, 10]] }])), 12000 - Math.PI * 25 * 10 - rimCutIn(5, 2), 0.02, 'fillet r2 on a picked hole rim removes the same quarter-round ring at the hole radius');
{ let hit = false; try { buildBodies(R, [cyl, { kind: 'fillet', sketch: [], depth: 2, edges: 'picked', epick: [[100, 100, 100]] }]); } catch (e) { hit = /landed on an edge/.test((e as Error).message); } if (!hit) { console.error('FAIL a point on no edge of a cylinder must be refused'); process.exit(1); } console.log('ok a point that sits on no edge of a cylinder is refused'); }
// A part with solids sketched on more than one plane: every body is modified in its own frame, and a body fused from
// shapes on different planes says so instead of guessing.
const plateXZm: Spec = { kind: 'extrude', sketch: [rect(0, 0, 40, 30)], depth: 10, plane: 'XZ' };
const plateXYm: Spec = { kind: 'extrude', sketch: [rect(0, 0, 20, 20)], depth: 5, plane: 'XY' };
const twoPlanes = [plateXZm, plateXYm];
near(V(buildBodies(R, twoPlanes)), 14000, 0.01, 'a plate on XZ and a plate on XY are two bodies, 14000 mm3');
near(V(buildBodies(R, [...twoPlanes, { kind: 'fillet', sketch: [], depth: 3, edges: 'vertical' }])), (12000 - 4 * cornerA(3) * 10) + (2000 - 4 * cornerA(3) * 5), 0.01, 'Fillet "vertical" rounds the 4 upright edges of each body in its own frame');
near(V(buildBodies(R, [...twoPlanes, { kind: 'shell', sketch: [], depth: 2, edges: 'top' }])), (12000 - 36 * 26 * 8) + (2000 - 16 * 16 * 3), 0.01, 'Shell "top" opens the top face of each body in its own frame');
{ let hit = false; try { buildBodies(R, [plateXZm, { ...plateXYm, op: 'join' }, { kind: 'fillet', sketch: [], depth: 3, edges: 'vertical' }]); } catch (e) { hit = /different planes/.test((e as Error).message); } if (!hit) { console.error('FAIL a body fused from two planes must refuse the "vertical" edge choice'); process.exit(1); } console.log('ok a fused mixed-plane body refuses "vertical" and says why'); }
// the fused body's edge at x=0, z=0 runs 30 mm (10 from the XZ plate plus 20 from the XY plate)
near(V(buildBodies(R, [plateXZm, { ...plateXYm, op: 'join' }, { kind: 'fillet', sketch: [], depth: 3, edges: 'picked', epick: [[0, -5, 0]] }])), 14000 - cornerA(3) * 30, 0.01, 'a picked edge still works on a fused mixed-plane body');
near(V(buildBodies(R, [plateXZm, { kind: 'extrude', sketch: [rect(0, 0, 10, 10)], depth: 10, plane: 'XZ', op: 'join' }, { kind: 'fillet', sketch: [], depth: 3, edges: 'vertical' }])), 12000 - 4 * cornerA(3) * 10, 0.01, 'a join on the same plane keeps the frame, so "vertical" still means the part upright edges');
