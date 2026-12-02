import { Param, evalExpr, resolveParams, validName } from './expr';
import { installTreeMenu } from './tree-menu';
import { sketchGroup, drawSolidRef, pickMat, pickedOf, runWithPick, installProfilePick, faceGone, refStats, wpMesh } from './sketch3d';
import { installRefMenu, RefKind } from './ref-menu';
import { cancelText } from './dialog-cancel';
import { drawWorkRefs } from './work-refs';
import { tagShare, cleanSk, withSkIds, sketchLabel, sharedNote, installSketchReuse } from './sketch-reuse';
import { installFeatureDialog } from './feature-dialog';
import { extrudeEdges, projectEdges, projectionStatus, FeatLike } from './project';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { installViewerTools } from './viewer-tools';
import { toOBJ, toSTEP, toDXF } from './exporters';
import { importMeshFile, meshGeometry, isMeshImport, STEP_MESH_REFUSAL, MESH_MIX_REFUSAL, type MeshFeature } from './mesh-feature';
import { setupTouch, setTouchHint } from './touch-ui';
import { setupSaveAs } from './saveas';
import { physView, boxOfPositions, type Phys } from './phys-card';
import { solveSketch, solveCircleSketch, dofSketch, redundantSketch, dofLineMarks, dofCircleMarks, getW, Con, L } from './solver';
import { LINE_KINDS } from './solver-core';
import { solveArcs } from './arc-solver-core';
import { computeBodies, stepOf, loadKernel, importStepText, exactProps, Body as KBody } from './kernel';
import type { Spec } from './kernel-core';
import { textShapes } from './textfont';
import { parseDxf } from './dxf-import';
import { Tf, transformEntity, offsetEntity, moveTf, rotateTf, mirrorTf, scaleEntity, stretchEntity, isPt, PointE, arcConcentric, arcEqualRadius, arcConstraintNote, pointEndStep, parsePointList } from './sketch-ops';
import { arcDof, type ArcRel } from './arc-dof';
import { filletLineArc, filletArcArc, chamferCurves } from './fillet-arc';
import { nearestOnArc, SketchPat, SketchSrc, Entity, Feature, P, filletCorner, chamferCorner, chamferDistAngle, trimLine, extendLine, splitLine, buildGeometry, snap, outline, toSTL, volume, resolveLoops, circle3, incircleOfLines, arcTangentFrom, splineSample } from './geometry';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const msg = (t: string) => ($('msg').textContent = t);
const mobile = () => innerWidth < 800;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

type Mode = 'model' | 'sketch';
let mode: Mode = 'model';
let tool: 'cpt' | 'csym' | 'ccol' | 'point' | 'rect' | 'circle' | 'poly' | 'slot' | 'slotov' | 'slotcp' | 'slotca' | 'slot3a' | 'ellipse' | 'rpoly' | 'cpoly' | 'circ3' | 'ctan3' | 'arct' | 'arcc' | 'rectc' | 'rect3' | 'rect3c' | 'spline' | 'line' | 'arc' | 'dim' | 'sfil' | 'sch1' | 'sch2' | 'sch3' | 'cline' | 'trim' | 'extend' | 'split' | 'chor' | 'cver' | 'cpar' | 'cper' | 'ceq' | 'cfix' | 'ccoin' | 'crad' | 'ctanarc' | 'ctan' | 'cconc' | 'ceqr' | 'select' | 'none' = 'rect';
let conEnd: { l: Extract<Entity, { t: 'line' | 'arc' }>; e: number } | null = null; let cons: Con[] = []; let conPick: L | null = null; let symPick: L[] = []; let ptPick: PointE | null = null; let pendingSrc: SketchSrc | null = null; let matIdx = 0;
const MATS: [string, number, string][] = [['Generic (placeholder, not a real material)', 1.0, 'placeholder'], ['Aluminum 6061 (typical)', 2.70, 'MatWeb, AA typical value'], ['Steel AISI 1018', 7.87, 'MatWeb AISI 1018'], ['Stainless steel 304', 8.00, 'MatWeb UNS S30400'], ['Gray cast iron (typical)', 7.15, 'MatWeb, typical for gray cast iron; varies by class'], ['Copper (pure)', 8.96, 'Royal Society of Chemistry, element data'], ['Brass C26000', 8.53, 'MatWeb, cartridge brass UNS C26000'], ['Titanium Ti-6Al-4V', 4.43, 'ASM data sheet via MatWeb, annealed'], ['Gold (pure)', 19.32, 'NIST Star composition data'], ['Nylon 6 (average of grades)', 1.13, 'LookPolymers average of 526 grades; fillers change it']]; // g/cm3. Reference values for one specific alloy/grade each; real parts vary with alloy, temper, moisture and supplier. Check your own material data.
const matName = () => MATS[matIdx][0];
let filPt: P | null = null; let filR = 2; let chmPt: P | null = null; let chmStage = 0; let chmV1 = 0;
type Dim = { e: Entity; w: 'len' | 'dia' | 'rad' | 'w' | 'h'; pos: P; x?: string; v?: number };
let dims: Dim[] = []; let params: Param[] = []; let gparams: Param[] = []; // model parameters: copied into each NEW sketch (not live-linked)
let dimTarget: { e: Entity; w: Dim['w']; pos: P } | null = null;
let segPts: P[] = []; // line chain start / arc clicks in progress
let hover: P | null = null;
let hoverSnap: P | null = null;
let sketch: Entity[] = [];
let winA: P | null = null, winB: P | null = null, winPx = { x: 0, y: 0 }; // window-select box (world corners, start pixel)
let selE: Entity[] = []; let hist: string[] = []; let redoS: string[] = []; let restoring = false;
type PlaneId = 'XY' | 'XZ' | 'YZ';
/** Where the sketch X, Y and normal point in world axes for a plane and orientation (same mapping as the kernel). */
function sketchAxesWorld(plane: PlaneId, o: { r?: number; f?: boolean }) {
  const rot = (v: number[]) => { let [x, y, z] = v; for (let i = 0; i < (o.r ?? 0); i++) [x, y] = [-y, x]; if (o.f) { y = -y; z = -z; } return [x, y, z]; };
  const map = (v: number[]) => (plane === 'XZ' ? [v[0], -v[2], v[1]] : plane === 'YZ' ? [v[2], v[0], v[1]] : v);
  const nm = (v: number[]) => { const i = v.findIndex((c) => Math.abs(c) > 0.5); return (v[i] > 0 ? '+' : '-') + 'XYZ'[i]; };
  return { x: nm(map(rot([1, 0, 0]))), y: nm(map(rot([0, 1, 0]))), n: nm(map(rot([0, 0, 1]))) };
}
type OrientV = { r?: 0 | 1 | 2 | 3; f?: boolean };
type WorkPlane = { n: string; p: PlaneId; o: number; r: number; f: boolean }; let workPlanes: WorkPlane[] = []; let curOff = 0; let curOrient: OrientV = {}; // sketch axis orientation of the current sketch
let curPlane: PlaneId = 'XY'; // plane of the sketch being drawn, edited or waiting for a feature
let pending: Entity[] | null = null; // finished sketch not yet used by a feature
let features: Feature[] = [];
let sel: number | null = null; // selected feature
let editing: number | null = null; // feature whose sketch is being edited
let dlgKind: 'extrude' | 'revolve' | 'sweep' | 'loft' | 'coil' | null = null;
let drag: { start: P; cur: P; moved: boolean } | null = null;
let polyPts: P[] = [];
const cam = { x: 20, y: 15, s: 6 };

// ---------- 2D sketch canvas ----------
const sk = $<HTMLCanvasElement>('sk');
const ctx = sk.getContext('2d')!;
const grid = () => (cam.s > 12 ? 1 : cam.s > 4 ? 5 : 10);
const toWorld = (px: number, py: number): P => ({ x: (px - sk.width / 2) / cam.s + cam.x, y: -(py - sk.height / 2) / cam.s + cam.y });
const toScreen = (p: P) => ({ x: (p.x - cam.x) * cam.s + sk.width / 2, y: -(p.y - cam.y) * cam.s + sk.height / 2 });
/** Solve line constraints, then circle constraints (lines stay fixed). Nothing is written when either solve fails. */
/** Arc end on line end (one way): the arc end point is moved onto the line end point, the arc's middle point stays, so the arc is redrawn through the new end. Refused when that leaves no valid arc. */
function applyArcEnds() {
  for (const c of cons) { if ((c.k as string) !== 'aend') continue; const arc = c.l as unknown as Entity, ln = c.m as unknown as Entity; if (!sketch.includes(arc) || !sketch.includes(ln) || arc.t !== 'arc' || ln.t !== 'line') continue;
    const v = c.v ?? 0, q = (v & 1) ? ln.b : ln.a; const o = (v >> 1 & 1) ? arc.b : arc.a;
    if (Math.hypot(o.x - q.x, o.y - q.y) < 1e-9) continue;
    const np = { x: q.x, y: q.y }; const t = (v >> 1 & 1) ? { a: arc.a, b: np, m: arc.m } : { a: np, b: arc.b, m: arc.m };
    if (!circle3(t.a, t.b, t.m) || Math.hypot(t.a.x - t.b.x, t.a.y - t.b.y) < 1e-9) throw new Error('The arc cannot reach that line end point while keeping its middle point (the three points would not make an arc). Nothing was kept.');
    if ((v >> 1 & 1)) arc.b = np; else arc.a = np; }
}
/** Persistent arc Concentric / Equal radius: re-applied after every solve and after a reference size edit. Throws when a reference has no usable centre. */
function applyArcRels() {
  for (const c of cons) { const k = c.k as string; if (k !== 'aconc' && k !== 'aeqr') continue; const arc = c.l as unknown as Entity, ref = c.m as unknown as Entity; if (!sketch.includes(arc) || !sketch.includes(ref) || arc.t !== 'arc') continue;
    const rc = ref.t === 'arc' ? circle3(ref.a, ref.b, ref.m) : ref.t === 'circle' ? { c: ref.c, r: ref.r } : null; if (!rc) throw new Error('A reference of an arc constraint has no usable centre.');
    const nu = k === 'aconc' ? arcConcentric(arc, rc.c) : arcEqualRadius(arc, rc.r); if (!nu || nu.t !== 'arc') throw new Error('An arc constraint cannot be kept for this size.'); arc.a = nu.a; arc.b = nu.b; arc.m = nu.m; }
  // Check every relation: two constraints on one arc can disagree.
  for (const c of cons) { const k = c.k as string; if (k !== 'aconc' && k !== 'aeqr') continue; const arc = c.l as unknown as Entity, ref = c.m as unknown as Entity; if (!sketch.includes(arc) || !sketch.includes(ref) || arc.t !== 'arc') continue;
    const rc = ref.t === 'arc' ? circle3(ref.a, ref.b, ref.m) : ref.t === 'circle' ? { c: ref.c, r: ref.r } : null, ac = circle3(arc.a, arc.b, arc.m); if (!rc || !ac) throw new Error('An arc constraint cannot be checked.');
    const bad = k === 'aconc' ? Math.hypot(ac.c.x - rc.c.x, ac.c.y - rc.c.y) > 1e-6 * Math.max(1, rc.r) : Math.abs(ac.r - rc.r) > 1e-6 * Math.max(1, rc.r);
    if (bad) throw new Error('These arc constraints conflict: they cannot all be true for the same arc. Nothing was kept.'); }
  for (const c of cons) { if ((c.k as string) !== 'aend') continue; const arc = c.l as unknown as Entity, ln = c.m as unknown as Entity; if (!sketch.includes(arc) || !sketch.includes(ln) || arc.t !== 'arc' || ln.t !== 'line') continue; const v = c.v ?? 0, q = (v & 1) ? ln.b : ln.a, o2 = (v >> 1 & 1) ? arc.b : arc.a;
    if (Math.hypot(o2.x - q.x, o2.y - q.y) > 1e-6) throw new Error('The arc end can no longer stay on its line end because of another arc constraint. Nothing was kept.'); }
}
let dofRed = 0; let dofVal: number | null = null, dofSeq = 0, dofFixed = new Set<L>();
let dofCircFixed = new Set<Entity>(), dofCircSeq = 0;
const keepTanRadius = () => { const e2 = document.getElementById('tkeep') as HTMLInputElement | null; return e2 ? e2.checked : true; };
/** The Tangent default: a circle that is tangent to a line or to another circle keeps its radius, so it slides onto the shape instead of resizing. Skipped for a circle whose radius is typed (a radius/diameter dimension) or set by an Equal-radius relation, because those set the radius on purpose. Unticking the sketch panel's box gives the older behaviour back: the circle may resize. */
function tangentHolds(cs: { c: P; r: number }[]): { c: P; r: number }[] {
  if (!keepTanRadius()) return [];
  const out: { c: P; r: number }[] = [];
  for (const c of cs) { const e2 = c as unknown as Entity;
    const tan = cons.some((k) => ((k.k as string) === 'tanlc' || (k.k as string) === 'tancc') && (k.l === e2 || k.m === e2));
    const sized = dims.some((d) => d.e === e2 && ((d.w as string) === 'rad' || (d.w as string) === 'dia'));
    const eq = cons.some((k) => (k.k as string) === 'eqr' && (k.l === e2 || k.m === e2));
    if (tan && !sized && !eq) out.push(c); }
  return out;
}
function refreshCircDof() { const cs = sketch.filter((e) => e.t === 'circle') as unknown as { c: P; r: number }[]; const n = ++dofCircSeq; const set = (nm: Set<Entity>) => { const same = nm.size === dofCircFixed.size && [...nm].every((x) => dofCircFixed.has(x)); if (!same) { dofCircFixed = nm; draw(); } };
  const cc = cons.filter((c) => ['tanlc', 'tancc', 'conc', 'eqr', 'rad'].includes(c.k as string)); if (!cs.length || !cc.length) { set(new Set()); return; }
  const ls = sketch.filter((e) => e.t === 'line') as L[];
  dofCircleMarks(ls, cs, cc.map((c) => ({ k: c.k as 'tanlc' | 'tancc' | 'conc' | 'eqr' | 'rad', ...(c.v !== undefined ? { v: c.v } : {}), c: c.l as never, ...(c.k === 'tanlc' ? { l: c.m } : c.m ? { d: c.m as never } : {}) })) as never, tangentHolds(cs) as never).then((mk) => { if (n !== dofCircSeq) return; const nm = new Set<Entity>(); cs.forEach((c, i) => { if (mk[i]) nm.add(c as unknown as Entity); }); set(nm); }, () => set(new Set())); }
function arcDofText(): { t: string; ok: boolean } | null {
  const arcs = sketch.filter((e) => e.t === 'arc') as Extract<Entity, { t: 'arc' }>[]; if (!arcs.length) return null;
  const rels: ArcRel[] = [];
  const refOf = (x: unknown) => { const e = x as Entity; if (e.t === 'arc') { const i = arcs.indexOf(e); return i < 0 ? null : i; } if (e.t === 'circle') return { c: (e as unknown as { c: P }).c, r: (e as unknown as { r: number }).r }; return null; };
  for (const c of cons) {
    const k = c.k as string; const ai = arcs.indexOf(c.l as unknown as Extract<Entity, { t: 'arc' }>); if (ai < 0) continue;
    if (k === 'aconc' || k === 'aeqr') { const rf = refOf(c.m); if (rf !== null) rels.push({ k, arc: ai, ref: rf }); }
    else if (k === 'tanla') { const l = c.m as unknown as { a: P; b: P }; if (l && l.a) rels.push({ k, arc: ai, line: { a: l.a, b: l.b } }); }
    else if (k === 'aend') { const l = c.m as unknown as { a: P; b: P }; const end = ((c.v ?? 0) >> 1 & 1) as 0 | 1; const at = ((c.v ?? 0) & 1) ? l.b : l.a; rels.push({ k, arc: ai, end, at: { ...at } }); }
  }
  for (const d of dims) { const ai = arcs.indexOf(d.e as Extract<Entity, { t: 'arc' }>); if (ai < 0 || (d.w !== 'rad' && d.w !== 'dia')) continue; const a = arcs[ai]; const k3 = circle3(a.a, a.b, a.m); if (!k3) continue; rels.push({ k: 'rad', arc: ai, value: k3.r }); }
  try { const r = arcDof(arcs, rels); return { ok: r.dof === 0 && r.redundant === 0, t: `Arcs: ${r.dof} DOF left of ${r.params} (lines held fixed; relations and radius/diameter dimensions counted, other arc dimensions not counted)` + (r.redundant ? ` · ${r.redundant} redundant relation${r.redundant > 1 ? 's' : ''} (adds nothing, or touches exactly at an end)` : '') }; } catch { return null; }
}
function lineDofText(): string | null { if (dofVal === null) return null; return (dofVal === 0 ? 'Lines: fully constrained (0 DOF)' : `Lines: ${dofVal} DOF left (end points; circles and arcs not counted)`) + (dofRed ? ` · ${dofRed} redundant constraint${dofRed > 1 ? 's' : ''} (add nothing)` : ''); }
function refreshDof() { refreshCircDof(); const ls = sketch.filter((e) => e.t === 'line') as L[]; const n = ++dofSeq; if (!ls.length) { if (dofVal !== null) { dofVal = null; draw(); } return; }
  const lc = [...cons.filter((c) => LINE_KINDS.includes(c.k)), ...dimLenCons(cons)];
  (lc.length ? dofLineMarks(ls, lc) : Promise.resolve(ls.map(() => false))).then((mk) => { if (n !== dofSeq) return; const nm = new Set<L>(); ls.forEach((l, i) => { if (mk[i]) nm.add(l); }); const same = nm.size === dofFixed.size && [...nm].every((x) => dofFixed.has(x)); if (!same) { dofFixed = nm; draw(); } }, () => undefined);
  Promise.all([dofSketch(ls, lc).then((d) => d >= 0 ? d : null, () => null), redundantSketch(ls, lc)]).then(([d, rr0]) => { if (n !== dofSeq) return; const rr = d === null ? 0 : rr0; if (d !== dofVal || rr !== dofRed) { dofVal = d; dofRed = rr; draw(); } }); }
/** Persistent Point-on-end relation (kind 'pcoin'): the Point marker follows the chosen end point of a line, re-applied after every solve. */
const pcoinLast = new WeakMap<object, { pt: P; end: P }>(); let pcoinDriven = false; let pcoinBusy = false;
function applyPointRels() {
  pcoinDriven = false; applyPointRels0();
  if (pcoinDriven && !pcoinBusy) { pcoinBusy = true; pcoinDriven = false; solveAll(sketch.filter((e) => e.t === 'line') as L[], cons).catch((er) => msg((er as Error).message)).finally(() => { pcoinBusy = false; props(); draw(); }); }
}
function applyPointRels0() {
  for (const c of cons) { const k = c.k as string; if (!PT_KINDS.includes(k)) continue; const pe = c.l as unknown as PointE, tg = c.m as unknown as Entity; if (!sketch.includes(pe as unknown as Entity) || !sketch.includes(tg)) continue;
    if (k === 'pcoin') {
      const ln = tg as unknown as { a: P; b: P }; const isB = (c.v ?? 0) ? true : false; const q = isB ? ln.b : ln.a; const last = pcoinLast.get(c);
      if (pointEndStep(last, pe.p, q, dims.some((d) => d.e === (tg as Entity))) === 'drive') { const np = { x: pe.p.x, y: pe.p.y }; if (isB) ln.b = np; else ln.a = np; pcoinDriven = true; }
      const q2 = isB ? ln.b : ln.a; pe.p = { x: q2.x, y: q2.y }; pcoinLast.set(c, { pt: { ...pe.p }, end: { x: q2.x, y: q2.y } }); }
    else if (k === 'pcol') { const ln = tg as unknown as { a: P; b: P }; const dx = ln.b.x - ln.a.x, dy = ln.b.y - ln.a.y, L2 = dx * dx + dy * dy; if (L2 > 1e-12) { const u = ((pe.p.x - ln.a.x) * dx + (pe.p.y - ln.a.y) * dy) / L2; pe.p = { x: ln.a.x + u * dx, y: ln.a.y + u * dy }; } }
    else if (k === 'pcoa') { const ar = tg as unknown as { a: P; b: P; m: P }; const q = nearestOnArc(pe.p, ar.a, ar.b, ar.m); if (q) pe.p = q; }
    else { const ci = tg as unknown as { c: P; r: number }; const dx = pe.p.x - ci.c.x, dy = pe.p.y - ci.c.y, d = Math.hypot(dx, dy); if (d > 1e-9) pe.p = { x: ci.c.x + dx / d * ci.r, y: ci.c.y + dy / d * ci.r }; } } }
const PT_KINDS = ['pcoin', 'pcol', 'pcoc', 'pcoa'];
/** Typed line lengths as solver constraints: the solve and the DOF tally both count them, so a dimensioned line cannot silently lose its length and the DOF readout stays true. */
function dimLenCons(all: Con[]): Con[] { return dims.filter((d) => d.e.t === 'line' && (d.w as string) === 'len' && typeof d.v === 'number' && d.v > 0 && !all.some((c) => c.k === 'len' && (c.l as unknown) === d.e)).map((d) => ({ k: 'len' as const, l: d.e as unknown as L, v: d.v as number })); }
async function solveAll(lines: L[], all: Con[]): Promise<void> { await solveAll0(lines, all); applyArcRels(); applyPointRels(); }
async function solveAll0(lines: L[], all: Con[]): Promise<void> {
  const lineCons = all.filter((c) => LINE_KINDS.includes(c.k));
  await solveSketch(lines, [...lineCons, ...dimLenCons(lineCons)]);
  applyArcEnds();
  const ac = all.filter((c) => (c.k as string) === 'tanla');
  if (ac.length) { const arcs = sketch.filter((e) => e.t === 'arc') as unknown as { a: P; b: P; m: P }[]; solveArcs((await getW()) as never, lines, arcs, ac.map((c) => ({ k: 'tanla' as const, arc: c.l as never, l: c.m as never })) as never); }
  const cc = all.filter((c) => !LINE_KINDS.includes(c.k) && (c.k as string) !== 'tanla' && (c.k as string) !== 'aconc' && (c.k as string) !== 'aeqr' && (c.k as string) !== 'aend' && !PT_KINDS.includes(c.k as string));
  const circles = sketch.filter((e) => e.t === 'circle') as unknown as { c: P; r: number }[];
  // A typed radius is fixed for the solver, so tangency moves the circle.
  const dimRads = dims.filter((d) => d.e.t === 'circle' && ((d.w as string) === 'rad' || (d.w as string) === 'dia')).map((d) => ({ k: 'rad' as const, c: d.e as never, v: (d.v ?? 0) / 2 }));
  if (!cc.length && !dimRads.length) return;
  await solveCircleSketch(lines, circles, [...cc.map((c) => ({ k: c.k as 'tanlc' | 'tancc' | 'conc' | 'eqr' | 'rad', ...(c.v !== undefined ? { v: c.v } : {}), c: (c.k === 'tanlc' ? c.l : c.l) as never, ...(c.k === 'tanlc' ? { l: c.m } : c.m ? { d: c.m as never } : {}) })), ...dimRads] as never, tangentHolds(circles) as never);
}
const ringHit = (pr: P) => { let best: Extract<Entity, { t: 'circle' }> | null = null, bd = (10 * devicePixelRatio) / cam.s; for (const e of sketch) if (e.t === 'circle') { const d = Math.abs(Math.hypot(pr.x - e.c.x, pr.y - e.c.y) - e.r); if (d < bd) { bd = d; best = e; } } return best; };
let cirPick: Entity | null = null;
function path(pts: P[], close: boolean) { pts.forEach((p, i) => { const s = toScreen(p); i ? ctx.lineTo(s.x, s.y) : (ctx.beginPath(), ctx.moveTo(s.x, s.y)); }); if (close) ctx.closePath(); }
function current(): Entity | null {
  if (!drag) return null;
  if (tool === 'rect') return { t: 'rect', a: drag.start, b: drag.cur };
  if (tool === 'circle') return { t: 'circle', c: drag.start, r: Math.hypot(drag.cur.x - drag.start.x, drag.cur.y - drag.start.y) };
  return null;
}

// ---------- Dimension tool (driving dimensions, applied directly: no constraint solver yet) ----------
const dseg = (p: P, a: P, b: P) => { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy; const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0; return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)); };
function dimHit(p: P): { e: Entity; w: Dim['w'] } | null {
  const tol = 8 / cam.s; let best: { e: Entity; w: Dim['w'] } | null = null, bd = tol;
  for (const e of sketch) {
    if (e.t === 'line') { const d = dseg(p, e.a, e.b); if (d < bd) { bd = d; best = { e, w: 'len' }; } }
    else if (e.t === 'circle') { const d = Math.abs(Math.hypot(p.x - e.c.x, p.y - e.c.y) - e.r); if (d < bd) { bd = d; best = { e, w: 'dia' }; } }
    else if (e.t === 'arc') { const pts = outline(e); for (let i = 0; i + 1 < pts.length; i++) { const d = dseg(p, pts[i], pts[i + 1]); if (d < bd) { bd = d; best = { e, w: 'rad' }; } } }
    else if (e.t === 'rect') { const o = outline(e); for (let i = 0; i < 4; i++) { const d = dseg(p, o[i], o[(i + 1) % 4]); if (d < bd) { bd = d; best = { e, w: i % 2 === 0 ? 'w' : 'h' }; } } }
  }
  return best;
}
function dimValue(e: Entity, w: Dim['w']): number {
  if (e.t === 'line') return Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y);
  if (e.t === 'circle') return e.r * 2;
  if (e.t === 'arc') return circle3(e.a, e.b, e.m)?.r ?? 0;
  if (e.t === 'rect') return w === 'w' ? Math.abs(e.b.x - e.a.x) : Math.abs(e.b.y - e.a.y);
  return 0;
}
function dimApply(e: Entity, w: Dim['w'], v: number) {
  if (!(v > 0)) throw new Error('Dimension must be greater than 0.');
  if (e.t === 'circle') { e.r = v / 2; return; }
  if (e.t === 'rect') { if (w === 'w') e.b.x = e.a.x + Math.sign(e.b.x - e.a.x || 1) * v; else e.b.y = e.a.y + Math.sign(e.b.y - e.a.y || 1) * v; return; }
  if (e.t === 'line') {
    const L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y); if (L < 1e-12) throw new Error('Zero-length line.');
    const old = { ...e.b }; const nb = { x: e.a.x + ((e.b.x - e.a.x) / L) * v, y: e.a.y + ((e.b.y - e.a.y) / L) * v };
    for (const o of sketch) { // keep connected end points joined
      if (o === e) continue;
      for (const k of ['a', 'b'] as const) if ((o.t === 'line' || o.t === 'arc') && Math.hypot(o[k].x - old.x, o[k].y - old.y) < 1e-6) {
        // A line end follows by position; an ARC end only when a stored relation says so.
        if (o.t === 'arc' && !cons.some((c) => (c.k as string) === 'aend' && (c.l as unknown) === o && (c.m as unknown) === e && ((c.v ?? 0) & 1) === 1 && ((c.v ?? 0) >> 1 & 1) === (k === 'b' ? 1 : 0))) continue;
        o[k] = { ...nb }; }
    }
    e.b = nb; return;
  }
  if (e.t === 'arc') {
    const k = circle3(e.a, e.b, e.m); if (!k) throw new Error('Degenerate arc.');
    const mid = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }; const half = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) / 2;
    if (v < half - 1e-9) throw new Error(`Radius must be at least half the chord (${half.toFixed(3)}).`);
    const h = Math.sqrt(Math.max(0, v * v - half * half)); let nx = k.c.x - mid.x, ny = k.c.y - mid.y; const nl = Math.hypot(nx, ny);
    if (nl < 1e-9) { nx = -(e.b.y - e.a.y); ny = e.b.x - e.a.x; const sgn = nx * (e.m.x - mid.x) + ny * (e.m.y - mid.y) > 0 ? -1 : 1; nx *= sgn; ny *= sgn; }
    const L2 = Math.hypot(nx, ny); nx /= L2; ny /= L2; const c2 = { x: mid.x + nx * h, y: mid.y + ny * h };
    const dx = e.m.x - c2.x, dy = e.m.y - c2.y, dl = Math.hypot(dx, dy) || 1; e.m = { x: c2.x + (dx / dl) * v, y: c2.y + (dy / dl) * v };
  }
}
const dimText = (d: Dim) => { const v = dimValue(d.e, d.w); return (d.w === 'dia' ? '\u00D8' : d.w === 'rad' ? 'R' : '') + (+v.toFixed(3)) + (d.x ? ' = ' + d.x : ''); };
// ---------- Inventor-style typed dimensions: draw a shape, then type the number ----------
let dimChain: Array<{ e: Entity; w: Dim['w'] }> = [];
const dimName = (w: Dim['w']) => (w === 'len' ? 'Length' : w === 'dia' ? 'Diameter' : w === 'rad' ? 'Radius' : w === 'w' ? 'Width' : 'Height');
const primaryDims = (e: Entity): Dim['w'][] => (e.t === 'line' ? ['len'] : e.t === 'circle' ? ['dia'] : e.t === 'arc' ? ['rad'] : e.t === 'rect' ? ['w', 'h'] : []);
const dimAnchor = (e: Entity, w: Dim['w']): P => {
  if (e.t === 'line') return { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 };
  if (e.t === 'circle') return { x: e.c.x + e.r, y: e.c.y };
  if (e.t === 'arc') return { x: e.m.x, y: e.m.y };
  if (e.t === 'rect') return w === 'w' ? { x: (e.a.x + e.b.x) / 2, y: Math.max(e.a.y, e.b.y) } : { x: Math.max(e.a.x, e.b.x), y: (e.a.y + e.b.y) / 2 };
  return { x: 0, y: 0 };
};
/** Open the value box on one dimension. seed keeps what the user has already typed. */
function openDimBox(e: Entity, w: Dim['w'], pos: P, seed?: string) {
  dimTarget = { e, w, pos }; const box = $('dimbox'); const gr = $('gfx').getBoundingClientRect(); const s = toScreen(pos);
  box.style.display = 'flex';
  box.style.left = Math.max(4, Math.min(s.x / devicePixelRatio + 10, gr.width - 180)) + 'px';
  box.style.top = Math.max(4, Math.min(s.y / devicePixelRatio - 26, gr.height - 44)) + 'px';
  const inp = $<HTMLInputElement>('dimin'); inp.value = seed ?? String(+dimValue(e, w).toFixed(3));
  setTimeout(() => { inp.focus(); if (seed === undefined) inp.select(); else inp.setSelectionRange(seed.length, seed.length); }, 0);
}
/** After a shape is drawn, offer its dimension so the number can be typed straight away. */
function dimAfterDraw(e: Entity) {
  if (mode !== 'sketch') return;
  const ws = primaryDims(e); if (!ws.length) return;
  dimChain = ws.slice(1).map((w) => ({ e, w }));
  openDimBox(e, ws[0], dimAnchor(e, ws[0]));
  msg(`${dimName(ws[0])} (mm): type the value and press Enter, or Escape to keep ${+dimValue(e, ws[0]).toFixed(3)} mm.`);
}
/** The dimension label under a canvas point (device pixels), if any. */
const dimLabelHit = (px: number, py: number): Dim | null => {
  const dpr = devicePixelRatio; ctx.font = `${12 * dpr}px sans-serif`;
  for (let i = dims.length - 1; i >= 0; i--) { const d = dims[i]; if (!sketch.includes(d.e)) continue; const s = toScreen(d.pos); const w = ctx.measureText(dimText(d)).width + 8 * dpr; if (px >= s.x && px <= s.x + w && py >= s.y - 9 * dpr && py <= s.y + 9 * dpr) return d; }
  return null;
};
let refImg: { img: HTMLImageElement; w: number; h: number; name: string } | null = null; // session-only reference image (not saved in the file)
function draw() {
  refreshPats();
  if (mode !== 'sketch') return;
  ck();
  const dpr = devicePixelRatio; ctx.clearRect(0, 0, sk.width, sk.height);
  drawSolidRef(ctx, (shown ? shown.map((x) => x.geo) : features.map((f) => f.geo)), curPlane, curOrient, curOff, toScreen, sk.width, sk.height, dpr);
  if (refImg) { const p0 = toScreen({ x: 0, y: 0 }), p1 = toScreen({ x: refImg.w, y: refImg.h }); ctx.save(); ctx.globalAlpha = 0.5; ctx.drawImage(refImg.img, Math.min(p0.x, p1.x), Math.min(p0.y, p1.y), Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y)); ctx.restore(); }
  const g = grid(); ctx.lineWidth = 1; ctx.strokeStyle = '#dfe3ea';
  const a = toWorld(0, sk.height), b = toWorld(sk.width, 0);
  for (let x = Math.floor(a.x / g) * g; x <= b.x; x += g) { const s = toScreen({ x, y: 0 }); ctx.beginPath(); ctx.moveTo(s.x, 0); ctx.lineTo(s.x, sk.height); ctx.stroke(); }
  for (let y = Math.floor(a.y / g) * g; y <= b.y; y += g) { const s = toScreen({ x: 0, y }); ctx.beginPath(); ctx.moveTo(0, s.y); ctx.lineTo(sk.width, s.y); ctx.stroke(); }
  const o = toScreen({ x: 0, y: 0 }); ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#d33'; ctx.beginPath(); ctx.moveTo(0, o.y); ctx.lineTo(sk.width, o.y); ctx.stroke();
  ctx.strokeStyle = '#2a2'; ctx.beginPath(); ctx.moveTo(o.x, 0); ctx.lineTo(o.x, sk.height); ctx.stroke();
  if (dofCircFixed.size) { ctx.font = `${12 * dpr}px sans-serif`; ctx.fillStyle = '#1a7f37'; ctx.fillText('Green square on a circle: its constraints fix it, with the lines held where they are now (the lines themselves may still be free)', 10 * dpr, (dofVal !== null ? 38 : 20) * dpr); }
  if (dofVal !== null) { ctx.font = `${12 * dpr}px sans-serif`; ctx.fillStyle = dofVal === 0 ? '#1a7f37' : '#34506f'; ctx.fillText(lineDofText() ?? '', 10 * dpr, 20 * dpr); }
  { const ad = arcDofText(); if (ad) { ctx.font = `${12 * dpr}px sans-serif`; ctx.fillStyle = ad.ok ? '#1a7f37' : '#34506f'; ctx.fillText(ad.t, 10 * dpr, 36 * dpr); } }
  ctx.fillStyle = '#d33'; ctx.font = `${11 * dpr}px sans-serif`; const ax = sketchAxesWorld(curPlane, curOrient); ctx.fillText('X (' + ax.x + ')', sk.width - 70 * dpr, o.y - 4 * dpr); ctx.fillStyle = '#2a2'; ctx.fillText('Y (' + ax.y + ')', o.x + 5 * dpr, 14 * dpr); ctx.fillStyle = '#34506f'; ctx.fillText(`${curPlane} plane${curOff ? ` offset ${curOff} mm along the normal` : ""}, normal ${ax.n}`, 8 * dpr, sk.height - 8 * dpr);
  ctx.strokeStyle = '#1f6fd1'; ctx.lineWidth = 2 * dpr;
  const c = current(); const all = c ? [...sketch, c] : sketch;
  for (const e of all) { ctx.setLineDash(e.cn ? [8 * dpr, 5 * dpr] : []); ctx.strokeStyle = selE.includes(e) ? '#e8590c' : e.cn ? '#7a8794' : '#1f6fd1'; if (isPt(e)) { const q = toScreen((e as PointE).p); ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(q.x - 6 * dpr, q.y); ctx.lineTo(q.x + 6 * dpr, q.y); ctx.moveTo(q.x, q.y - 6 * dpr); ctx.lineTo(q.x, q.y + 6 * dpr); ctx.stroke(); ctx.beginPath(); ctx.arc(q.x, q.y, 2.5 * dpr, 0, 7); ctx.fillStyle = ctx.strokeStyle; ctx.fill(); } else if (e.t === 'line' || e.t === 'arc') { path(outline(e), false); ctx.stroke(); } else { path(outline(e), true); ctx.fillStyle = selE.includes(e) ? '#e8590c22' : '#1f6fd11a'; ctx.fill(); ctx.stroke(); } } ctx.strokeStyle = '#1f6fd1';
  ctx.setLineDash([]);
  for (const e of sketch) if (e.t === 'circle' && dofCircFixed.has(e)) { const q = toScreen(e.c); ctx.fillStyle = '#1a7f37'; ctx.fillRect(q.x - 4 * dpr, q.y - 4 * dpr, 8 * dpr, 8 * dpr); }
  for (const e of sketch) if (e.t === 'line' && dofFixed.has(e as L)) { const q = toScreen({ x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }); ctx.fillStyle = '#1a7f37'; ctx.fillRect(q.x - 4 * dpr, q.y - 4 * dpr, 8 * dpr, 8 * dpr); }
  if (winA && winB) { const a = toScreen(winA), b = toScreen(winB); const cross = winB.x < winA.x; ctx.save(); ctx.setLineDash(cross ? [6 * dpr, 4 * dpr] : []); ctx.strokeStyle = cross ? '#2a8a3a' : '#1f6fd1'; ctx.fillStyle = cross ? 'rgba(42,138,58,0.10)' : 'rgba(31,111,209,0.10)'; ctx.lineWidth = 1.2 * dpr; ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y)); ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y)); ctx.restore(); }
  if (segPts.length && hover) {
    ctx.setLineDash([6 * dpr, 4 * dpr]); const pv: Entity | null = (tool === 'line' || tool === 'cline') ? { t: 'line', a: segPts[0], b: hover } : tool === 'arc' ? (segPts.length === 1 ? { t: 'line', a: segPts[0], b: hover } : { t: 'arc', a: segPts[0], b: segPts[1], m: hover }) : null;
    if (pv) { path(outline(pv), false); ctx.stroke(); } ctx.setLineDash([]); ctx.fillStyle = '#1f6fd1'; segPts.forEach((p) => { const s = toScreen(p); ctx.fillRect(s.x - 3, s.y - 3, 6, 6); });
  }
  if (polyPts.length) { path(polyPts, false); ctx.stroke(); ctx.fillStyle = '#1f6fd1'; polyPts.forEach((p) => { const s = toScreen(p); ctx.fillRect(s.x - 3, s.y - 3, 6, 6); }); }
  dims = dims.filter((d) => sketch.includes(d.e)); cons = cons.filter((c) => sketch.includes(c.l as Entity) && (!c.m || sketch.includes(c.m as Entity)) && (!c.n || sketch.includes(c.n as Entity)));
  for (const c of cons) { const mid = (l: L) => { const ci = l as unknown as { c?: P; r?: number }; const ang = 0.9 * cons.indexOf(c); const am = (l as unknown as { m?: P }).m; if (am) return toScreen(am); return ci.c ? toScreen({ x: ci.c.x + (ci.r ?? 0) * Math.cos(ang), y: ci.c.y + (ci.r ?? 0) * Math.sin(ang) }) : toScreen({ x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 }); }; if (c.k === 'len') continue; if (PT_KINDS.includes(c.k as string)) { const s = toScreen((c.l as unknown as PointE).p); ctx.strokeStyle = '#b4531a'; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.arc(s.x, s.y, 7 * dpr, 0, 7); ctx.stroke(); continue; } if ((c.k as string) === 'aend') { const v = c.v ?? 0; const ar = c.l as unknown as { a: P; b: P }, ln = c.m as unknown as { a: P; b: P }; ctx.strokeStyle = '#b4531a'; ctx.lineWidth = 2 * dpr; for (const q of [(v >> 1 & 1) ? ar.b : ar.a, (v & 1) ? ln.b : ln.a]) { const s2 = toScreen(q); ctx.beginPath(); ctx.arc(s2.x, s2.y, 6 * dpr, 0, 7); ctx.stroke(); } continue; } if (c.k === 'coin') { const v = c.v ?? 0; const q = (l: L, e: number) => toScreen(e ? l.b : l.a); ctx.strokeStyle = '#b4531a'; ctx.lineWidth = 2 * dpr; for (const s of [q(c.l, v >> 1 & 1), q(c.m!, v & 1)]) { ctx.beginPath(); ctx.arc(s.x, s.y, 6 * dpr, 0, 7); ctx.stroke(); } continue; } const lab = ({ h: 'H', v: 'V', par: '\u2225', perp: '\u22A5', eq: '=', fix: '\u2693', tanlc: 'T', tancc: 'T', conc: '\u25CE', eqr: '=', rad: 'R', tanla: 'T', aconc: '\u25CE', aeqr: '=', col: '\u2261', sym: '\u21D4' } as Record<string, string>)[c.k]; ctx.font = `bold ${12 * dpr}px sans-serif`; ctx.fillStyle = '#b4531a'; for (const l of c.m ? [c.l, c.m] : [c.l]) { const s = mid(l); ctx.fillText(lab, s.x + 6 * dpr, s.y - 6 * dpr); } }
  for (const d of dims) { const s = toScreen(d.pos); const t = dimText(d); ctx.font = `${12 * dpr}px sans-serif`; const w = ctx.measureText(t).width + 8 * dpr; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#34506f'; ctx.lineWidth = 1 * dpr; ctx.fillRect(s.x, s.y - 9 * dpr, w, 18 * dpr); ctx.strokeRect(s.x, s.y - 9 * dpr, w, 18 * dpr); ctx.fillStyle = '#123'; ctx.fillText(t, s.x + 4 * dpr, s.y + 4 * dpr); }
  ctx.strokeStyle = '#1f6fd1';
  if (hoverSnap && tool !== 'none' && tool !== 'select' && tool !== 'trim' && tool !== 'extend' && tool !== 'split') { const hs = toScreen(hoverSnap); ctx.save(); ctx.setLineDash([]); ctx.strokeStyle = '#e8590c'; ctx.lineWidth = 2 * dpr; ctx.strokeRect(hs.x - 7 * dpr, hs.y - 7 * dpr, 14 * dpr, 14 * dpr); ctx.restore(); }
  if (hover && tool !== 'none' && Math.hypot(hover.x, hover.y) < 1e-9) { const o2 = toScreen({ x: 0, y: 0 }); ctx.fillStyle = '#2bb24c'; ctx.beginPath(); ctx.arc(o2.x, o2.y, 5 * dpr, 0, 7); ctx.fill(); }
  if (c && drag) { ctx.fillStyle = '#123'; ctx.font = `${13 * dpr}px sans-serif`; const s = toScreen(drag.cur); ctx.fillText(c.t === 'rect' ? `${Math.abs(c.b.x - c.a.x)} x ${Math.abs(c.b.y - c.a.y)} mm` : c.t === 'circle' ? `R ${c.r.toFixed(1)} mm` : '', s.x + 12, s.y - 12); }
}
function ptRaw(e: PointerEvent): P { const r = sk.getBoundingClientRect(); return toWorld((e.clientX - r.left) * devicePixelRatio, (e.clientY - r.top) * devicePixelRatio); }
function pt(e: PointerEvent): P { const r = sk.getBoundingClientRect(); const w = toWorld((e.clientX - r.left) * devicePixelRatio, (e.clientY - r.top) * devicePixelRatio); const g = grid(); const tg = snapTarget(w); if (tg) return tg; return { x: snap(w.x, g), y: snap(w.y, g) }; }
/** Snap to a Point marker, a line end point or a circle centre when the pointer is within 10 px of one. Points win over the others. */
const commitSpline = () => { if (polyPts.length < 3) return; const fit = polyPts.map((q) => ({ x: q.x, y: q.y })); sketch.push({ t: 'poly', pts: splineSample(fit), spl: fit }); polyPts = []; props(); msg(`Closed spline added (${fit.length} points). Not parametric.`); };
function snapTarget(w: P): P | null { const lim = (10 * devicePixelRatio) / cam.s; let best: P | null = null, bd = lim; const tryP = (q: P, bonus = 0) => { const d = Math.hypot(q.x - w.x, q.y - w.y) - bonus; if (d < bd) { bd = d; best = { x: q.x, y: q.y }; } };
  for (const e of sketch) { if (isPt(e)) tryP((e as PointE).p, lim * 0.5); else if (e.t === 'line') { tryP(e.a); tryP(e.b); tryP({ x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }); } else if (e.t === 'circle') tryP(e.c); else if (e.t === 'arc') { tryP(e.a); tryP(e.b); } }
  const ls = sketch.filter((e) => e.t === 'line') as Extract<Entity, { t: 'line' }>[];
  for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) { const p = ls[i], q = ls[j]; const r = { x: p.b.x - p.a.x, y: p.b.y - p.a.y }, s2 = { x: q.b.x - q.a.x, y: q.b.y - q.a.y }; const den = r.x * s2.y - r.y * s2.x; if (Math.abs(den) < 1e-12) continue; const tt = ((q.a.x - p.a.x) * s2.y - (q.a.y - p.a.y) * s2.x) / den, uu = ((q.a.x - p.a.x) * r.y - (q.a.y - p.a.y) * r.x) / den; if (tt > 1e-9 && tt < 1 - 1e-9 && uu > 1e-9 && uu < 1 - 1e-9) tryP({ x: p.a.x + tt * r.x, y: p.a.y + tt * r.y }); }
  return best; }
let pan: { x: number; y: number } | null = null;
const cap = (id: number) => { try { sk.setPointerCapture(id); } catch { /* the pointer is already gone: the tap still counts */ } };
sk.addEventListener('pointerdown', (e) => {
  if (e.button === 2) return; // right click opens the Inventor-style OK / Cancel menu
  if ((tool === 'select' || tool === 'none') && !e.shiftKey && !e.ctrlKey && !e.metaKey) { const r0 = sk.getBoundingClientRect(); const d0 = dimLabelHit((e.clientX - r0.left) * devicePixelRatio, (e.clientY - r0.top) * devicePixelRatio); if (d0) { openDimBox(d0.e, d0.w, d0.pos); msg(`${dimName(d0.w)}: type the new value and press Enter (the shape takes it exactly).`); return; } }
  if (drag && (tool === 'rect' || tool === 'circle')) { cap(e.pointerId); drag.cur = pt(e); const c = current(); if (c) { sketch.push(c); drag = null; draw(); props(); dimAfterDraw(c); return; } drag = null; draw(); props(); return; } // second click commits (lesson: click, move, click)
  if (e.button === 1 || e.shiftKey) { pan = { x: e.clientX, y: e.clientY }; return; }
  cap(e.pointerId); const p = pt(e); const pr = ptRaw(e);
  if (tool === 'select') { winA = null; winB = null; const had = pickEnt(pr, e.ctrlKey || e.metaKey); if (!had) { winA = pr; winB = pr; winPx = { x: e.clientX, y: e.clientY }; } return; }
  if (tool === 'crad') {
    const cir = ringHit(pr); if (!cir) { msg("Click a circle's outline to pin its radius."); return; }
    if (cons.some((x) => (x.k as string) === 'rad' && (x.l as unknown) === cir)) { msg('This circle already has a pinned radius.'); return; }
    const c: Con = { k: 'rad' as string as Con['k'], l: cir as unknown as L, v: cir.r }; cons.push(c); msg('Pinning radius...');
    solveAll(sketch.filter((e) => e.t === 'line') as L[], cons).then(() => { msg(`Radius pinned at ${+cir.r.toFixed(4)} mm (the circle keeps this size while other constraints move it).`); props(); draw(); }).catch((er) => { cons = cons.filter((x) => x !== c); msg((er as Error).message); draw(); });
    return;
  }
  if (tool === 'ctanarc') {
    let arc: Extract<Entity, { t: 'arc' }> | null = null, ln: Extract<Entity, { t: 'line' }> | null = null; let bd = (10 * devicePixelRatio) / cam.s, bl = bd;
    for (const e of sketch) { if (e.t === 'arc') { const d = distTo(e, pr); if (d < bd) { bd = d; arc = e; } } else if (e.t === 'line') { const d = dseg(pr, e.a, e.b); if (d < bl) { bl = d; ln = e; } } }
    const hit: Entity | null = arc && (!ln || bd <= bl) ? arc : ln; if (!hit) { msg('Click an arc, then a line (or the line first).'); return; }
    if (!cirPick || !sketch.includes(cirPick)) { cirPick = hit; msg(hit.t === 'arc' ? 'Now click the line. The line and the arc end points stay; the arc bulge changes.' : 'Now click the arc. The line and the arc end points stay; the arc bulge changes.'); return; }
    if (cirPick.t === hit.t) { msg('Pick one arc and one line.'); return; }
    const a2 = (cirPick.t === 'arc' ? cirPick : hit) as Entity, l2 = (cirPick.t === 'line' ? cirPick : hit) as Entity; cirPick = null;
    const ae = a2 as Extract<Entity, { t: 'arc' }>, le = l2 as Extract<Entity, { t: 'line' }>;
    if (![ae.a, ae.b].some((u) => [le.a, le.b].some((v) => Math.hypot(u.x - v.x, u.y - v.y) < 0.01))) { msg('Tangent (arc): an arc end point must meet a line end point first. Join them with Coincident, then apply Tangent.'); return; }
    const c: Con = { k: 'tanla', l: a2 as unknown as L, m: l2 as unknown as L }; cons.push(c); msg('Solving...');
    solveAll(sketch.filter((e) => e.t === 'line') as L[], cons).then(() => { msg('Tangent applied: the line and the arc end points stayed; the arc bulge was adjusted.'); props(); draw(); }).catch((er) => { cons = cons.filter((x) => x !== c); msg((er as Error).message); draw(); });
    return;
  }
  if (tool === 'cconc' || tool === 'ceqr') {
    let arcH: Extract<Entity, { t: 'arc' }> | null = null, bdA = (10 * devicePixelRatio) / cam.s; for (const e of sketch) if (e.t === 'arc') { const d = distTo(e, pr); if (d < bdA) { bdA = d; arcH = e; } }
    const cirH = ringHit(pr);
    if ((cirPick && cirPick.t === 'arc') || (!cirPick && arcH && !cirH)) {
      const hit: Entity | null = arcH ?? cirH; if (!hit) { msg('Click an arc or a circle (click its outline).'); return; }
      if (!cirPick || !sketch.includes(cirPick)) { cirPick = hit; msg('Now click the reference arc or circle. It stays; the first arc is adjusted and the constraint is kept.'); return; }
      if (hit === cirPick) { msg('Pick a different second shape.'); return; }
      const first = cirPick as Extract<Entity, { t: 'arc' }>; cirPick = null;
      const ref = hit.t === 'arc' ? circle3(hit.a, hit.b, hit.m) : hit.t === 'circle' ? { c: hit.c, r: hit.r } : null; if (!ref) { msg('That reference shape has no usable centre. Nothing changed.'); return; }
      if (cons.some((c2) => (c2.l === (first as unknown) || c2.m === (first as unknown)) && (c2.k as string) !== 'aconc' && (c2.k as string) !== 'aeqr') || dims.some((d2) => d2.e === first)) { msg('The first arc has other constraints or dimensions, so it cannot be changed in place. Nothing changed.'); return; }
      const shared = sketch.some((o) => o !== first && (o.t === 'line' || o.t === 'arc') && [first.a, first.b].some((q) => [o.a, o.b].some((w2) => Math.hypot(w2.x - q.x, w2.y - q.y) < 1e-6)));
      if (shared) { msg('The arc shares an end point with another shape, which would not follow. Nothing changed.'); return; }
      const old0 = { a: first.a, b: first.b, m: first.m }; const con: Con = { k: (tool === 'cconc' ? 'aconc' : 'aeqr'), l: first as unknown as L, m: hit as unknown as L }; cons.push(con);
      try { applyArcRels(); } catch (er) { cons = cons.filter((x) => x !== con); first.a = old0.a; first.b = old0.b; first.m = old0.m; msg((er as Error).message); return; }
      ck(); props(); draw(); msg(tool === 'cconc' ? 'Arc concentric constraint applied and kept: the arc follows the reference when its size is changed (Dimension tool or side panel).' : 'Arc equal radius constraint applied and kept: the arc follows the reference radius when it is changed (Dimension tool or side panel).'); return;
    }
  }
  if (tool === 'ctan' || tool === 'cconc' || tool === 'ceqr') {
    const cir = ringHit(pr); let ln: Extract<Entity, { t: 'line' }> | null = null;
    if (tool === 'ctan' && !cir) { let bd = (10 * devicePixelRatio) / cam.s; for (const e of sketch) if (e.t === 'line') { const d = dseg(pr, e.a, e.b); if (d < bd) { bd = d; ln = e; } } }
    const hit: Entity | null = cir ?? ln; const need = tool === 'ctan' ? 'a circle or a line' : 'a circle';
    if (!hit) { msg(`Click ${need} (click the circle's outline).`); return; }
    if (!cirPick || !sketch.includes(cirPick)) { if (hit.t !== 'circle') { msg('Click the circle first, then the line or the second circle.'); return; } cirPick = hit; msg('Now click the second shape. The second shape stays where it is; the first circle moves onto it and keeps its radius (it slides)' + (keepTanRadius() ? '.' : ', unless the radius has to change: the "Tangent keeps the circle radius" box is unticked.') ); return; }
    if (hit === cirPick) { msg('Pick a different second shape.'); return; }
    const first = cirPick; cirPick = null; if (hit.t === 'line' && tool !== 'ctan') { msg('This tool needs two circles.'); return; }
    const firstPinned = dims.some((d) => d.e === first && ((d.w as string) === 'dia' || (d.w as string) === 'rad'));
    const c: Con = { k: tool === 'ctan' ? (hit.t === 'line' ? 'tanlc' : 'tancc') : tool === 'cconc' ? 'conc' : 'eqr', l: first as unknown as L, m: hit as unknown as L };
    const r0 = typeof (first as unknown as { r?: number }).r === 'number' ? (first as unknown as { r: number }).r : null;
    cons.push(c); msg('Solving...');
    solveAll(sketch.filter((e) => e.t === 'line') as L[], cons).then(() => { const rr = (first as unknown as { r?: number }).r; msg(tool === 'ceqr' ? (firstPinned ? 'Constraint applied: the first circle keeps its typed radius, so the second circle took that radius.' : 'Constraint applied: the first circle took the second circle\'s radius.') : 'Constraint applied: the first circle was adjusted so it touches the second shape' + (typeof rr === 'number' && r0 !== null ? (Math.abs(rr - r0) < 1e-6 ? ` and kept its radius (r = ${+rr.toFixed(4)} mm).` : ` and its radius changed from ${+r0.toFixed(4)} to ${+rr.toFixed(4)} mm.`) : '.')); props(); draw(); }).catch((er) => { cons = cons.filter((x) => x !== c); msg((er as Error).message); draw(); });
    return;
  }
  if (tool === 'ccoin') {
    let bd = (14 * devicePixelRatio) / cam.s, best: { l: Extract<Entity, { t: 'line' | 'arc' }>; e: number } | null = null;
    for (const en of sketch) if (en.t === 'line' || en.t === 'arc') for (const e2 of [0, 1]) { const q = e2 ? en.b : en.a; const d = Math.hypot(q.x - pr.x, q.y - pr.y); if (d < bd && !(conEnd && conEnd.l === en)) { bd = d; best = { l: en, e: e2 }; } }
    if (!best) { msg('Coincident: click near a line or arc end point.'); return; }
    if (!conEnd) { conEnd = best; msg('Now click the end point to join it to.'); return; }
    const f = conEnd; conEnd = null;
    if (f.l.t === 'arc' && best.l.t === 'arc') { msg('Coincident between two arc end points is not built yet.'); return; }
    if (f.l.t === 'arc' || best.l.t === 'arc') {
      const ar = (f.l.t === 'arc' ? f : best) as { l: Extract<Entity, { t: 'arc' }>; e: number }, lr = (f.l.t === 'arc' ? best : f) as { l: Extract<Entity, { t: 'line' }>; e: number };
      if (cons.some((x) => (x.k as string) === 'aend' && (x.l as unknown) === ar.l && ((x.v ?? 0) >> 1 & 1) === ar.e)) { msg('That arc end point is already attached to a line end.'); return; }
      const c: Con = { k: 'aend', l: ar.l as unknown as L, m: lr.l as unknown as L, v: (ar.e << 1) | lr.e }; const old = { a: ar.l.a, b: ar.l.b, m: ar.l.m }; cons.push(c); msg('Solving...');
      solveAll(sketch.filter((x) => x.t === 'line') as L[], cons).then(() => { msg('Arc end on line end: the arc end follows that line end (a line change moves the arc end; typing the arc end in Properties moves the line end too; dragging or Move of the arc end does not move the line).'); props(); draw(); }).catch((er) => { cons = cons.filter((x) => x !== c); ar.l.a = old.a; ar.l.b = old.b; ar.l.m = old.m; msg((er as Error).message); draw(); });
      return; }
    const c: Con = { k: 'coin', l: f.l as Extract<Entity, { t: 'line' }>, m: best.l, v: (f.e << 1) | best.e }; cons.push(c); msg('Solving...');
    solveAll(sketch.filter((x) => x.t === 'line') as L[], cons).then(() => { msg('Coincident applied.'); props(); draw(); }).catch((er) => { cons = cons.filter((x) => x !== c); msg((er as Error).message); draw(); });
    return;
  }
  if (tool === 'cpt') {
    if (!ptPick || !sketch.includes(ptPick as unknown as Entity)) { ptPick = null; let bp: PointE | null = null, bd = (10 * devicePixelRatio) / cam.s; for (const e of sketch) if (isPt(e)) { const d = Math.hypot((e as PointE).p.x - pr.x, (e as PointE).p.y - pr.y); if (d < bd) { bd = d; bp = e as PointE; } }
      if (!bp) { msg('Point on end: click a Point marker first.'); return; }
      if (cons.some((x) => PT_KINDS.includes(x.k as string) && (x.l as unknown) === bp)) { msg('This Point is already attached.'); return; }
      ptPick = bp; msg('Now click a line end point (follows that end), a line (stays on it) or a circle (stays on it).'); return; }
    let best: { l: Extract<Entity, { t: 'line' }>; e: number } | null = null, bd2 = (10 * devicePixelRatio) / cam.s;
    for (const e of sketch) if (e.t === 'line') for (const k of [0, 1]) { const q = k ? e.b : e.a; const d = Math.hypot(q.x - pr.x, q.y - pr.y); if (d < bd2) { bd2 = d; best = { l: e, e: k }; } }
    if (!best) {
      const tol = (10 * devicePixelRatio) / cam.s; let tg: Entity | null = null, kk = '', bd3 = tol;
      for (const e of sketch) { if (e.t === 'line') { const dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, L2 = dx * dx + dy * dy; if (L2 < 1e-12) continue; const u = Math.max(0, Math.min(1, ((pr.x - e.a.x) * dx + (pr.y - e.a.y) * dy) / L2)); const d = Math.hypot(pr.x - (e.a.x + u * dx), pr.y - (e.a.y + u * dy)); if (d < bd3) { bd3 = d; tg = e; kk = 'pcol'; } } else if (e.t === 'circle') { const d = Math.abs(Math.hypot(pr.x - e.c.x, pr.y - e.c.y) - e.r); if (d < bd3) { bd3 = d; tg = e; kk = 'pcoc'; } } else if (e.t === 'arc') { const q = nearestOnArc(pr, e.a, e.b, e.m); const d = q ? Math.hypot(pr.x - q.x, pr.y - q.y) : Infinity; if (d < bd3) { bd3 = d; tg = e; kk = 'pcoa'; } } }
      if (!tg) { msg('Click near a line end point, a line, an arc or a circle.'); return; }
      const c2: Con = { k: kk as Con['k'], l: ptPick as unknown as L, m: tg as unknown as L }; ptPick = null; cons.push(c2); applyPointRels(); ck(); msg(kk === 'pcol' ? 'Point on line: it is projected onto the line and follows it (one-way).' : kk === 'pcoa' ? 'Point on arc: it is moved to the nearest spot of the arc (the end point when it is outside the arc span) and follows it (one-way).' : 'Point on circle: it is moved onto the circle and follows it (one-way).'); props(); draw(); return;
    }
    const c: Con = { k: 'pcoin' as Con['k'], l: ptPick as unknown as L, m: best.l as unknown as L, v: best.e }; ptPick = null; cons.push(c); applyPointRels(); ck(); msg('Point attached to that line end (two-way: moving the Point moves the line end, unless the line has a dimension).'); props(); draw(); return;
  }
  if (tool === 'csym') {
    let bi = -1, bd = (10 * devicePixelRatio) / cam.s;
    sketch.forEach((e, i) => { if (e.t === 'line') { const d = dseg(pr, e.a, e.b); if (d < bd) { bd = d; bi = i; } } });
    if (bi < 0) { msg('Symmetric: click a line.'); return; }
    const ln = sketch[bi] as Extract<Entity, { t: 'line' }>; symPick = symPick.filter((x) => sketch.includes(x as Entity));
    if (symPick.includes(ln)) { msg('Pick a different line.'); return; }
    symPick.push(ln); if (symPick.length === 1) { msg('Symmetric: now click the second line (it will mirror the first).'); return; } if (symPick.length === 2) { msg('Now click the axis line (the mirror line).'); return; }
    const c: Con = { k: 'sym', l: symPick[0], m: symPick[1], n: symPick[2] }; symPick = []; cons.push(c); msg('Solving...');
    solveAll(sketch.filter((e) => e.t === 'line') as L[], cons).then(() => { msg('Symmetric applied.'); props(); draw(); }).catch((er) => { cons = cons.filter((x) => x !== c); msg((er as Error).message); draw(); });
    return;
  }
  if (tool === 'ccol' || tool === 'chor' || tool === 'cver' || tool === 'cpar' || tool === 'cper' || tool === 'ceq' || tool === 'cfix') {
    let bi = -1, bd = (10 * devicePixelRatio) / cam.s;
    sketch.forEach((e, i) => { if (e.t === 'line') { const d = dseg(pr, e.a, e.b); if (d < bd) { bd = d; bi = i; } } });
    if (bi < 0) { msg('Constraint: click a line.'); return; }
    const ln = sketch[bi] as Extract<Entity, { t: 'line' }>; const two = tool === 'cpar' || tool === 'cper' || tool === 'ceq' || tool === 'ccol';
    if (two && (!conPick || !sketch.includes(conPick as Entity))) { conPick = ln; msg('Now click the second line.'); return; }
    if (two && conPick === ln) { msg('Pick a different second line.'); return; }
    const c: Con = { k: ({ chor: 'h', cver: 'v', cpar: 'par', cper: 'perp', ceq: 'eq', cfix: 'fix', ccol: 'col' } as const)[tool], l: ln, ...(two ? { m: conPick! } : {}) }; if (two) { c.l = conPick!; c.m = ln; } conPick = null;
    cons.push(c); msg('Solving...');
    solveAll(sketch.filter((e) => e.t === 'line') as L[], cons).then(() => { msg('Constraint applied.'); props(); draw(); }).catch((er) => { cons = cons.filter((x) => x !== c); msg((er as Error).message); draw(); });
    return;
  }
  if (tool === 'extend' || tool === 'split') {
    let bi = -1, bd = (10 * devicePixelRatio) / cam.s;
    sketch.forEach((e, i) => { if (e.t === 'line') { const d = dseg(pr, e.a, e.b); if (d < bd) { bd = d; bi = i; } } });
    if (bi < 0) { msg(`${tool === 'extend' ? 'Extend' : 'Split'}: click a line.`); return; }
    const l = sketch[bi] as Extract<Entity, { t: 'line' }>;
    if (usedByCon(l)) { msg('This line has constraints or dimensions, so it cannot be changed in place. Remove them first. Nothing changed.'); return; }
    if (tool === 'extend') {
      const others = sketch.filter((e, i) => i !== bi && e.t === 'line') as Extract<Entity, { t: 'line' }>[];
      const n = extendLine(l, others, pr); if (!n) { msg('Extend: no line in the way at that end. Nothing changed.'); return; }
      sketch[bi] = { t: 'line', a: n.a, b: n.b }; msg('Extended to the next line.');
    } else {
      const sp = splitLine(l, pr); if (!sp) { msg('Split: click away from the ends of the line. Nothing changed.'); return; }
      sketch.splice(bi, 1, { t: 'line', a: sp[0].a, b: sp[0].b }, { t: 'line', a: sp[1].a, b: sp[1].b }); msg('Split into two lines at that point.');
    }
    props(); draw(); return;
  }
  if (tool === 'trim') {
    let bi = -1, bd = (10 * devicePixelRatio) / cam.s;
    sketch.forEach((e, i) => { if (e.t === 'line') { const d = dseg(pr, e.a, e.b); if (d < bd) { bd = d; bi = i; } } });
    if (bi < 0) { msg('Trim: click a line (crossing lines only).'); return; }
    const l = sketch[bi] as Extract<Entity, { t: 'line' }>;
    const others = sketch.filter((e, i) => i !== bi && e.t === 'line') as Extract<Entity, { t: 'line' }>[];
    try { const parts = trimLine(l, others, pr); sketch.splice(bi, 1, ...parts.map((q) => ({ t: 'line' as const, a: q.a, b: q.b }))); msg(parts.length ? 'Trimmed.' : 'Line removed (it had no crossing).'); props(); draw(); } catch (er) { msg((er as Error).message); }
    return;
  }
  if (tool === 'sfil' || tool === 'sch1' || tool === 'sch2' || tool === 'sch3') {
    const isCh = tool !== 'sfil'; const nm = isCh ? 'Chamfer' : 'Fillet';
    const tol = (14 * devicePixelRatio) / cam.s; let best: P | null = null; let bd = tol;
    for (const e of sketch) if (e.t === 'line' || e.t === 'arc') for (const q of [e.a, e.b]) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = { ...q }; } }
    if (!best) { msg(nm + ': click a corner where two lines, a line and an arc, or two arcs meet.'); return; }
    const at = (q: P) => Math.hypot(q.x - best!.x, q.y - best!.y) < 1e-6;
    const arcsHere = sketch.filter((e) => e.t === 'arc' && (at(e.a) || at(e.b)));
    if (isCh && arcsHere.length) {
      if (tool !== 'sch1') { msg('Chamfer with an arc corner supports only the equal-distance Chamfer (the "Chamfer =" tool). Two-distance and angle chamfers on arcs are not built.'); return; }
      const lnsC = sketch.filter((e) => e.t === 'line' && (at(e.a) || at(e.b)));
      if (arcsHere.length + lnsC.length !== 2) { msg('Chamfer: exactly two curves (line or arc) must meet at that corner.'); return; }
      if (arcsHere.some((q) => usedByCon(q)) || lnsC.some((q) => usedByCon(q))) { msg('Chamfer: a line or arc with constraints or dimensions is refused (it would break them).'); return; }
      chmPt = best; chmStage = 0; filPt = null; dimTarget = null; const box = $('dimbox'); const gr = $('gfx').getBoundingClientRect(); box.style.display = 'flex'; box.style.left = Math.min(e.clientX - gr.left + 10, gr.width - 285) + 'px'; box.style.top = e.clientY - gr.top + 10 + 'px';
      const inp = $<HTMLInputElement>('dimin'); inp.value = '2'; msg('Chamfer distance (mm): straight distance from the corner to each trim point. Type it, then OK or Enter.'); setTimeout(() => { inp.focus(); inp.select(); }, 0); return;
    }
    if (!isCh && arcsHere.length) {
      const lns = sketch.filter((e) => e.t === 'line' && (at(e.a) || at(e.b)));
      const arcArc = arcsHere.length === 2 && lns.length === 0;
      if (!arcArc && (arcsHere.length !== 1 || lns.length !== 1)) { msg('Fillet: a corner needs exactly one line and one arc, or exactly two arcs, meeting there.'); return; }
      if (arcsHere.some((q) => usedByCon(q)) || lns.some((q) => usedByCon(q))) { msg('Fillet: a line or arc with constraints or dimensions is refused (it would break them).'); return; }
      filPt = best; chmPt = null; dimTarget = null; const box = $('dimbox'); const gr = $('gfx').getBoundingClientRect(); box.style.display = 'flex'; box.style.left = Math.min(e.clientX - gr.left + 10, gr.width - 285) + 'px'; box.style.top = e.clientY - gr.top + 10 + 'px'; return;
    }
    const n = sketch.filter((e) => e.t === 'line' && [e.a, e.b].some((q) => Math.hypot(q.x - best!.x, q.y - best!.y) < 1e-6)).length;
    if (n !== 2) { msg(n < 2 ? nm + ': that point is not a corner of two lines.' : nm + ': more than two lines meet there.'); return; }
    if (isCh) { const cl = sketch.filter((e) => e.t === 'line' && [e.a, e.b].some((q) => Math.hypot(q.x - best!.x, q.y - best!.y) < 1e-6)); if (cl.some((l) => usedByCon(l))) { msg('Chamfer: lines with constraints or dimensions are refused (it would break them).'); return; } }
    if (isCh) { chmPt = best; chmStage = 0; filPt = null; } else { filPt = best; chmPt = null; } dimTarget = null; const box = $('dimbox'); const gr = $('gfx').getBoundingClientRect(); box.style.display = 'flex'; box.style.left = Math.min(e.clientX - gr.left + 10, gr.width - 285) + 'px'; box.style.top = e.clientY - gr.top + 10 + 'px';
    const inp = $<HTMLInputElement>('dimin'); inp.value = isCh ? '2' : String(filR); msg(isCh ? (tool === 'sch1' ? 'Chamfer distance (mm, both sides): type the value, then OK or Enter.' : 'Chamfer distance 1 (mm, along the first line of the corner): type it, then OK or Enter.') : 'Fillet radius (mm): type the value, then OK or Enter.'); setTimeout(() => { inp.focus(); inp.select(); }, 0); return;
  }
  if (tool === 'dim') {
    const h = dimHit(p); if (!h) { msg('Dimension: click a line, circle, arc or rectangle edge.'); return; }
    dimTarget = { e: h.e, w: h.w, pos: p }; const box = $('dimbox'); const gr = $('gfx').getBoundingClientRect(); box.style.display = 'flex'; box.style.left = Math.min(e.clientX - gr.left + 10, gr.width - 285) + 'px'; box.style.top = e.clientY - gr.top + 10 + 'px';
    const inp = $<HTMLInputElement>('dimin'); inp.value = String(+dimValue(h.e, h.w).toFixed(3)); setTimeout(() => { inp.focus(); inp.select(); }, 0); return;
  }
  if (tool === 'point') { sketch.push({ t: 'point', p: { x: p.x, y: p.y } } as unknown as Entity); ck(); props(); draw(); msg(`Point at X ${p.x} Y ${p.y} mm. It is a marker only and is not part of the profile.`); return; }
  if (tool === 'line' || tool === 'cline') {
    if (!segPts.length) segPts = [p]; else if (Math.hypot(p.x - segPts[0].x, p.y - segPts[0].y) > 1e-9) { const nl: Entity = tool === 'cline' ? { t: 'line', a: segPts[0], b: p, cn: true } : { t: 'line', a: segPts[0], b: p }; sketch.push(nl); segPts = [p]; props(); dimAfterDraw(nl); }
    hover = p; draw(); return;
  }
  if (tool === 'arc') {
    segPts.push(p);
    if (segPts.length === 3) { const [a, b, mm] = segPts; const c3 = circle3(a, b, mm); if (c3) { const ar3: Entity = { t: 'arc', a, b, m: mm }; sketch.push(ar3); props(); dimAfterDraw(ar3); } else msg('Arc points are on one line: pick a point off the line.'); segPts = []; }
    hover = p; draw(); return;
  }
  if (tool === 'ctan3') {
    let bi = -1, bd = (10 * devicePixelRatio) / cam.s; sketch.forEach((e, i) => { if (e.t === 'line' && !ctan3Pick.includes(i)) { const d = dseg(pr, e.a, e.b); if (d < bd) { bd = d; bi = i; } } });
    if (bi < 0) { msg(`Circle tangent: click line ${ctan3Pick.length + 1} of 3 (a different line).`); return; }
    ctan3Pick.push(bi);
    if (ctan3Pick.length < 3) { msg(`Circle tangent: line ${ctan3Pick.length} picked. Click line ${ctan3Pick.length + 1} of 3.`); draw(); return; }
    const [l1, l2, l3] = ctan3Pick.map((i) => sketch[i] as Extract<Entity, { t: 'line' }>); ctan3Pick = [];
    const cc = incircleOfLines(l1, l2, l3); if (!cc) { msg('Circle tangent: two of the lines are parallel or the three meet at one point. Pick three lines that make a triangle.'); draw(); return; }
    sketch.push({ t: 'circle', c: cc.c, r: cc.r }); props(); draw(); msg(`Circle added: tangent to the three lines, centre (${+cc.c.x.toFixed(3)}, ${+cc.c.y.toFixed(3)}), radius ${+cc.r.toFixed(3)} mm. Not linked to the lines: it does not follow if they move.`); return;
  }
  if (tool === 'arct') {
    if (!arctStart) {
      let best: { p: P; t: P } | null = null, bd = (14 * devicePixelRatio) / cam.s;
      for (const en of sketch) if (en.t === 'line') for (const e2 of [0, 1]) { const q = e2 ? en.b : en.a, o = e2 ? en.a : en.b; const d = Math.hypot(q.x - pr.x, q.y - pr.y); if (d < bd) { bd = d; best = { p: { ...q }, t: { x: q.x - o.x, y: q.y - o.y } }; } }
      if (!best) { msg('Arc tangent: click an end point of a line first.'); return; }
      arctStart = best; msg('Now click the end point of the arc. It leaves the line end tangent to the line.'); hover = pr; draw(); return;
    }
    const st = arctStart; arctStart = null; const ar = arcTangentFrom(st.p, st.t, p);
    if (!ar) { msg('Arc tangent: the end point is on the line direction. Click off the line.'); draw(); return; }
    sketch.push({ t: 'arc', a: ar.a, b: ar.b, m: ar.m }); props(); draw(); msg(`Arc added: tangent to the line at its end point, radius ${+ar.r.toFixed(3)} mm. Not linked to the line: no tangent constraint.`); return;
  }
  if (tool === 'circ3') {
    segPts.push(p);
    if (segPts.length === 3) { const [a, b, c3] = segPts; segPts = []; const cc = circle3(a, b, c3); if (cc) { const c3p: Entity = { t: 'circle', c: cc.c, r: cc.r }; sketch.push(c3p); props(); msg(`Circle added: centre (${+cc.c.x.toFixed(3)}, ${+cc.c.y.toFixed(3)}), radius ${+cc.r.toFixed(3)} mm.`); dimAfterDraw(c3p); } else msg('Circle: the three points are on one line. Pick points off the line.'); }
    hover = p; draw(); return;
  }
  if (tool === 'arcc') {
    segPts.push(p);
    if (segPts.length === 2) { if (Math.hypot(segPts[1].x - segPts[0].x, segPts[1].y - segPts[0].y) < 1e-9) { segPts = []; msg('Arc: the start point must differ from the centre.'); draw(); return; } msg('Now click the end direction (the arc runs counter-clockwise from the start).'); }
    if (segPts.length === 3) { const [c, s0, q] = segPts; segPts = []; const r = Math.hypot(s0.x - c.x, s0.y - c.y), a0 = Math.atan2(s0.y - c.y, s0.x - c.x), a1 = Math.atan2(q.y - c.y, q.x - c.x);
      if (Math.hypot(q.x - c.x, q.y - c.y) < 1e-9) { msg('Arc: the end direction cannot be the centre.'); draw(); return; }
      let sw = a1 - a0; while (sw <= 1e-9) sw += 2 * Math.PI; while (sw > 2 * Math.PI) sw -= 2 * Math.PI; if (Math.abs(sw - 2 * Math.PI) < 1e-9) { msg('Arc: the end direction equals the start. Use Circle for a full circle.'); draw(); return; }
      const at = (an: number): P => ({ x: c.x + r * Math.cos(an), y: c.y + r * Math.sin(an) });
      const arcE: Entity = { t: 'arc', a: at(a0), b: at(a0 + sw), m: at(a0 + sw / 2) }; sketch.push(arcE); props(); msg(`Arc added: radius ${+r.toFixed(3)} mm, sweep ${+((sw * 180) / Math.PI).toFixed(3)} deg.`); dimAfterDraw(arcE); }
    hover = p; draw(); return;
  }
  if (tool === 'rectc') {
    segPts.push(p);
    if (segPts.length === 2) { const [c, q] = segPts; segPts = []; const dx = Math.abs(q.x - c.x), dy = Math.abs(q.y - c.y); if (dx < 1e-9 || dy < 1e-9) { msg('Rectangle: the corner must differ from the centre in both X and Y.'); draw(); return; } const rctE: Entity = { t: 'rect', a: { x: c.x - dx, y: c.y - dy }, b: { x: c.x + dx, y: c.y + dy } }; sketch.push(rctE); props(); msg(`Rectangle added: ${+(2 * dx).toFixed(3)} x ${+(2 * dy).toFixed(3)} mm about the centre.`); dimAfterDraw(rctE); }
    hover = p; draw(); return;
  }
  if (tool === 'rect3') {
    segPts.push(p);
    if (segPts.length === 2) { if (Math.hypot(segPts[1].x - segPts[0].x, segPts[1].y - segPts[0].y) < 1e-9) { segPts = []; msg('Rectangle: the two side points must differ.'); draw(); return; } msg('Now click a point at the rectangle width from the first side.'); }
    if (segPts.length === 3) { const [a, b, q] = segPts; segPts = []; const L = Math.hypot(b.x - a.x, b.y - a.y), d = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, nn = { x: -d.y, y: d.x }; const wd = (q.x - a.x) * nn.x + (q.y - a.y) * nn.y;
      if (Math.abs(wd) < 1e-9) { msg('Rectangle: the width point is on the first side line. Click off the line.'); draw(); return; }
      const o = { x: nn.x * wd, y: nn.y * wd }; sketch.push({ t: 'poly', pts: [{ ...a }, { ...b }, { x: b.x + o.x, y: b.y + o.y }, { x: a.x + o.x, y: a.y + o.y }] }); props(); msg(`Rectangle added: ${+L.toFixed(3)} x ${+Math.abs(wd).toFixed(3)} mm, rotated. Plain polygon, no dimensions.`); }
    hover = p; draw(); return;
  }
  if (tool === 'rect3c') {
    segPts.push(p);
    if (segPts.length === 2) { if (Math.hypot(segPts[1].x - segPts[0].x, segPts[1].y - segPts[0].y) < 1e-9) { segPts = []; msg('Rectangle: the side middle must differ from the centre.'); draw(); return; } msg('Now click a corner side point: its distance across gives the half-width.'); }
    if (segPts.length === 3) { const [c, mm, q] = segPts; segPts = []; const h = Math.hypot(mm.x - c.x, mm.y - c.y), u = { x: (mm.x - c.x) / h, y: (mm.y - c.y) / h }, nn = { x: -u.y, y: u.x }; const wd = Math.abs((q.x - c.x) * nn.x + (q.y - c.y) * nn.y);
      if (wd < 1e-9) { msg('Rectangle: the third point is on the line through the centre and the side middle. Click off the line.'); draw(); return; }
      const cr = (s1: number, s2: number): P => ({ x: c.x + u.x * h * s1 + nn.x * wd * s2, y: c.y + u.y * h * s1 + nn.y * wd * s2 });
      sketch.push({ t: 'poly', pts: [cr(1, 1), cr(1, -1), cr(-1, -1), cr(-1, 1)] }); props(); draw(); msg(`Rectangle added: ${+(2 * h).toFixed(3)} x ${+(2 * wd).toFixed(3)} mm about the centre, rotated. Plain polygon, no dimensions.`); }
    hover = p; draw(); return;
  }
  if (tool === 'rpoly' || tool === 'cpoly') {
    segPts.push(p);
    if (segPts.length === 2) { const [c, v] = segPts; segPts = []; if (Math.hypot(v.x - c.x, v.y - c.y) < 1e-9) { msg('Polygon: the vertex must differ from the centre.'); draw(); return; }
      regPts = { c, v, circ: tool === 'cpoly' }; const box = $('dimbox'); const gr = $('gfx').getBoundingClientRect(); box.style.display = 'flex'; box.style.left = Math.min(e.clientX - gr.left + 10, gr.width - 285) + 'px'; box.style.top = e.clientY - gr.top + 10 + 'px';
      const inp = $<HTMLInputElement>('dimin'); inp.value = String(regN); msg('Polygon sides: type the number (3 to 100), then OK or Enter.'); setTimeout(() => { inp.focus(); inp.select(); }, 0); }
    hover = p; draw(); return;
  }
  if (tool === 'ellipse') {
    segPts.push(p);
    if (segPts.length === 2) { if (Math.hypot(segPts[1].x - segPts[0].x, segPts[1].y - segPts[0].y) < 1e-9) { segPts = []; msg('Ellipse: the major-axis end must differ from the centre.'); draw(); return; } msg('Now click a point at the semi-minor distance from the major axis.'); }
    if (segPts.length === 3) { const [c, e1, q] = segPts; const a = Math.hypot(e1.x - c.x, e1.y - c.y), u = { x: (e1.x - c.x) / a, y: (e1.y - c.y) / a }, v = { x: -u.y, y: u.x }; const b = Math.abs((q.x - c.x) * v.x + (q.y - c.y) * v.y); segPts = [];
      if (b < 1e-9) { msg('Ellipse: the minor point is on the major axis. Click off the axis.'); draw(); return; }
      const pts: P[] = []; for (let i = 0; i < 72; i++) { const t = (i / 72) * 2 * Math.PI; pts.push({ x: c.x + u.x * a * Math.cos(t) + v.x * b * Math.sin(t), y: c.y + u.y * a * Math.cos(t) + v.y * b * Math.sin(t) }); }
      sketch.push({ t: 'poly', pts, ell: { c: { ...c }, a, b, rot: (Math.atan2(u.y, u.x) * 180) / Math.PI } }); props(); msg(`Ellipse added: semi-axes ${a.toFixed(2)} and ${b.toFixed(2)} mm. Not parametric.`); }
    hover = p; draw(); return;
  }
  if (tool === 'slotov') {
    segPts.push(p);
    if (segPts.length === 2) { if (Math.hypot(segPts[1].x - segPts[0].x, segPts[1].y - segPts[0].y) < 1e-9) { segPts = []; msg('Slot: the two end points must be different points.'); draw(); return; } msg('Now click a point at the slot half-width from the centre line.'); }
    if (segPts.length === 3) { const [e1, e2, q] = segPts; segPts = []; const L = Math.hypot(e2.x - e1.x, e2.y - e1.y), d = { x: (e2.x - e1.x) / L, y: (e2.y - e1.y) / L }, nn = { x: -d.y, y: d.x }; const wd = Math.abs((q.x - e1.x) * nn.x + (q.y - e1.y) * nn.y);
      if (wd < 1e-9) { msg('Slot: the width point is on the centre line. Click off the line.'); draw(); return; }
      if (L < 2 * wd + 1e-9) { msg(`Slot: the overall length ${+L.toFixed(3)} mm must be longer than the width ${+(2 * wd).toFixed(3)} mm.`); draw(); return; }
      const c1 = { x: e1.x + d.x * wd, y: e1.y + d.y * wd }, c2 = { x: e2.x - d.x * wd, y: e2.y - d.y * wd };
      const A1 = { x: c1.x + nn.x * wd, y: c1.y + nn.y * wd }, A2 = { x: c2.x + nn.x * wd, y: c2.y + nn.y * wd }, B2 = { x: c2.x - nn.x * wd, y: c2.y - nn.y * wd }, B1 = { x: c1.x - nn.x * wd, y: c1.y - nn.y * wd };
      sketch.push({ t: 'line', a: A1, b: A2 }, { t: 'arc', a: A2, b: B2, m: { x: c2.x + d.x * wd, y: c2.y + d.y * wd } }, { t: 'line', a: B2, b: B1 }, { t: 'arc', a: B1, b: A1, m: { x: c1.x - d.x * wd, y: c1.y - d.y * wd } }); props(); draw(); msg(`Slot added: overall length ${L.toFixed(3)} mm, width ${(2 * wd).toFixed(3)} mm.`); }
    hover = p; draw(); return;
  }
  if (tool === 'slotcp') {
    segPts.push(p);
    if (segPts.length === 2) { if (Math.hypot(segPts[1].x - segPts[0].x, segPts[1].y - segPts[0].y) < 1e-9) { segPts = []; msg('Slot: the arc centre must differ from the slot centre.'); draw(); return; } msg('Now click a point at the slot half-width from the centre line.'); }
    if (segPts.length === 3) { const [cm, c2, q] = segPts; segPts = []; const c1 = { x: 2 * cm.x - c2.x, y: 2 * cm.y - c2.y }; const L = Math.hypot(c2.x - c1.x, c2.y - c1.y), d = { x: (c2.x - c1.x) / L, y: (c2.y - c1.y) / L }, nn = { x: -d.y, y: d.x }; const wd = Math.abs((q.x - cm.x) * nn.x + (q.y - cm.y) * nn.y);
      if (wd < 1e-9) { msg('Slot: the width point is on the centre line. Click off the line.'); draw(); return; }
      const A1 = { x: c1.x + nn.x * wd, y: c1.y + nn.y * wd }, A2 = { x: c2.x + nn.x * wd, y: c2.y + nn.y * wd }, B2 = { x: c2.x - nn.x * wd, y: c2.y - nn.y * wd }, B1 = { x: c1.x - nn.x * wd, y: c1.y - nn.y * wd };
      sketch.push({ t: 'line', a: A1, b: A2 }, { t: 'arc', a: A2, b: B2, m: { x: c2.x + d.x * wd, y: c2.y + d.y * wd } }, { t: 'line', a: B2, b: B1 }, { t: 'arc', a: B1, b: A1, m: { x: c1.x - d.x * wd, y: c1.y - d.y * wd } }); props(); draw(); msg(`Slot added: width ${(2 * wd).toFixed(3)} mm, centre distance ${L.toFixed(3)} mm, centred on the first click.`); }
    hover = p; draw(); return;
  }
  if (tool === 'slotca') {
    segPts.push(p);
    if (segPts.length === 2) { if (Math.hypot(segPts[1].x - segPts[0].x, segPts[1].y - segPts[0].y) < 1e-9) { segPts = []; msg('Slot: the start point must differ from the arc centre.'); draw(); return; } msg('Now click the end direction (the slot runs counter-clockwise from the start).'); }
    if (segPts.length === 3) { const [o, s0, q] = segPts; if (Math.hypot(q.x - o.x, q.y - o.y) < 1e-9) { segPts = [segPts[0], segPts[1]]; msg('Slot: the end direction cannot be the arc centre.'); draw(); return; } msg('Now click a point at the slot half-width from the centre arc (inside or outside it).'); }
    if (segPts.length === 4) { const [o, s0, q, wp] = segPts; segPts = []; const R = Math.hypot(s0.x - o.x, s0.y - o.y), a0 = Math.atan2(s0.y - o.y, s0.x - o.x), a1 = Math.atan2(q.y - o.y, q.x - o.x), wd = Math.abs(Math.hypot(wp.x - o.x, wp.y - o.y) - R);
      let sw = a1 - a0; while (sw <= 1e-9) sw += 2 * Math.PI; while (sw > 2 * Math.PI) sw -= 2 * Math.PI;
      if (Math.abs(sw - 2 * Math.PI) < 1e-9) { msg('Slot: the end direction equals the start. Pick a different end direction.'); draw(); return; }
      if (wd < 1e-9) { msg('Slot: the width point is on the centre arc. Click inside or outside it.'); draw(); return; }
      if (wd >= R - 1e-9) { msg(`Slot: the half-width ${+wd.toFixed(3)} mm must be smaller than the centre arc radius ${+R.toFixed(3)} mm.`); draw(); return; }
      if (sw > Math.PI) { const chord = 2 * R * Math.sin((2 * Math.PI - sw) / 2); if (chord <= 2 * wd + 1e-9) { msg(`Slot: the two round ends would overlap (gap between end centres ${+chord.toFixed(3)} mm, width ${+(2 * wd).toFixed(3)} mm). Use a smaller sweep or a narrower slot.`); draw(); return; } }
      const at = (rr: number, an: number): P => ({ x: o.x + rr * Math.cos(an), y: o.y + rr * Math.sin(an) }), am = a0 + sw / 2;
      const cap = (an: number, sgn: number): P => ({ x: o.x + R * Math.cos(an) + sgn * wd * -Math.sin(an), y: o.y + R * Math.sin(an) + sgn * wd * Math.cos(an) });
      sketch.push({ t: 'arc', a: at(R + wd, a0), b: at(R + wd, a0 + sw), m: at(R + wd, am) }, { t: 'arc', a: at(R + wd, a0 + sw), b: at(R - wd, a0 + sw), m: cap(a0 + sw, 1) }, { t: 'arc', a: at(R - wd, a0 + sw), b: at(R - wd, a0), m: at(R - wd, am) }, { t: 'arc', a: at(R - wd, a0), b: at(R + wd, a0), m: cap(a0, -1) }); props(); draw(); msg(`Slot added: arc slot, centre radius ${+R.toFixed(3)} mm, width ${+(2 * wd).toFixed(3)} mm, sweep ${+((sw * 180) / Math.PI).toFixed(3)} deg.`); }
    hover = p; draw(); return;
  }
  if (tool === 'slot3a') {
    segPts.push(p);
    if (segPts.length === 3) { if (!circle3(segPts[0], segPts[1], segPts[2])) { segPts = []; msg('Slot: the three points are on one line. Pick points off the line.'); draw(); return; } msg('Now click a point at the slot half-width from the centre arc (inside or outside it).'); }
    if (segPts.length === 4) { const [s0, e1, mm, wp] = segPts; segPts = []; const cc = circle3(s0, e1, mm)!, o = cc.c, R = cc.r, wd = Math.abs(Math.hypot(wp.x - o.x, wp.y - o.y) - R);
      const TP = 2 * Math.PI, md = (v: number) => ((v % TP) + TP) % TP, a0 = Math.atan2(s0.y - o.y, s0.x - o.x), ccw = md(Math.atan2(e1.y - o.y, e1.x - o.x) - a0), midOff = md(Math.atan2(mm.y - o.y, mm.x - o.x) - a0);
      const sg = midOff < ccw ? 1 : -1, sw = sg > 0 ? ccw : TP - ccw;
      if (wd < 1e-9) { msg('Slot: the width point is on the centre arc. Click inside or outside it.'); draw(); return; }
      if (wd >= R - 1e-9) { msg(`Slot: the half-width ${+wd.toFixed(3)} mm must be smaller than the centre arc radius ${+R.toFixed(3)} mm.`); draw(); return; }
      if (sw > Math.PI) { const chord = 2 * R * Math.sin((TP - sw) / 2); if (chord <= 2 * wd + 1e-9) { msg(`Slot: the two round ends would overlap (gap between end centres ${+chord.toFixed(3)} mm, width ${+(2 * wd).toFixed(3)} mm). Use a smaller sweep or a narrower slot.`); draw(); return; } }
      const at = (rr: number, t: number): P => ({ x: o.x + rr * Math.cos(a0 + sg * t), y: o.y + rr * Math.sin(a0 + sg * t) });
      const cap = (t: number, s: number): P => { const an = a0 + sg * t; return { x: o.x + R * Math.cos(an) + s * sg * wd * -Math.sin(an), y: o.y + R * Math.sin(an) + s * sg * wd * Math.cos(an) }; };
      sketch.push({ t: 'arc', a: at(R + wd, 0), b: at(R + wd, sw), m: at(R + wd, sw / 2) }, { t: 'arc', a: at(R + wd, sw), b: at(R - wd, sw), m: cap(sw, 1) }, { t: 'arc', a: at(R - wd, sw), b: at(R - wd, 0), m: at(R - wd, sw / 2) }, { t: 'arc', a: at(R - wd, 0), b: at(R + wd, 0), m: cap(0, -1) }); props(); draw(); msg(`Slot added: 3-point arc slot, centre radius ${+R.toFixed(3)} mm, width ${+(2 * wd).toFixed(3)} mm, sweep ${+((sw * 180) / Math.PI).toFixed(3)} deg ${sg > 0 ? 'counter-clockwise' : 'clockwise'}.`); }
    hover = p; draw(); return;
  }
  if (tool === 'slot') {
    segPts.push(p);
    if (segPts.length === 2) { if (Math.hypot(segPts[1].x - segPts[0].x, segPts[1].y - segPts[0].y) < 1e-9) { segPts = []; msg('Slot: the two centres must be different points.'); draw(); return; } msg('Now click a point at the slot half-width from the centre line.'); }
    if (segPts.length === 3) { const [c1, c2, q] = segPts; const L = Math.hypot(c2.x - c1.x, c2.y - c1.y), d = { x: (c2.x - c1.x) / L, y: (c2.y - c1.y) / L }, nn = { x: -d.y, y: d.x }; const wd = Math.abs((q.x - c1.x) * nn.x + (q.y - c1.y) * nn.y); segPts = [];
      if (wd < 1e-9) { msg('Slot: the width point is on the centre line. Click off the line.'); draw(); return; }
      const A1 = { x: c1.x + nn.x * wd, y: c1.y + nn.y * wd }, A2 = { x: c2.x + nn.x * wd, y: c2.y + nn.y * wd }, B2 = { x: c2.x - nn.x * wd, y: c2.y - nn.y * wd }, B1 = { x: c1.x - nn.x * wd, y: c1.y - nn.y * wd };
      sketch.push({ t: 'line', a: A1, b: A2 }, { t: 'arc', a: A2, b: B2, m: { x: c2.x + d.x * wd, y: c2.y + d.y * wd } }, { t: 'line', a: B2, b: B1 }, { t: 'arc', a: B1, b: A1, m: { x: c1.x - d.x * wd, y: c1.y - d.y * wd } }); props(); msg(`Slot added: width ${(2 * wd).toFixed(3)} mm, centre distance ${L.toFixed(3)} mm.`); }
    hover = p; draw(); return;
  }
  if (tool === 'spline') { if (polyPts.length >= 3 && Math.hypot(p.x - polyPts[0].x, p.y - polyPts[0].y) < grid() * 0.5 + 1e-9) commitSpline(); else if (!polyPts.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1e-9)) polyPts.push(p); draw(); return; }
  if (tool === 'poly') {
    if (polyPts.length >= 3 && Math.hypot(p.x - polyPts[0].x, p.y - polyPts[0].y) < grid() * 0.5 + 1e-9) { sketch.push({ t: 'poly', pts: polyPts }); polyPts = []; props(); } else polyPts.push(p);
    draw(); return;
  }
  downAt = { x: e.clientX, y: e.clientY };
  if (tool === 'rect' || tool === 'circle') drag = { start: p, cur: p, moved: false };
});
sk.addEventListener('pointermove', (e) => {
  if (pan) { cam.x -= ((e.clientX - pan.x) * devicePixelRatio) / cam.s; cam.y += ((e.clientY - pan.y) * devicePixelRatio) / cam.s; pan = { x: e.clientX, y: e.clientY }; draw(); return; }
  if (winA) { winB = ptRaw(e); draw(); }
  const p = pt(e); hover = p; { const tg = snapTarget(ptRaw(e)); const ch = (tg?.x ?? NaN) !== (hoverSnap?.x ?? NaN) || (tg?.y ?? NaN) !== (hoverSnap?.y ?? NaN); hoverSnap = tg; if (ch && !segPts.length) draw(); } if (segPts.length) draw(); $('coord').textContent = `X ${p.x}  Y ${p.y}  mm`;
  if (drag) { drag.cur = p; drag.moved = true; draw(); }
});
let downAt = { x: 0, y: 0 };
sk.addEventListener('pointerup', (ev) => { pan = null; if (winA && winB) { if (Math.hypot(ev.clientX - winPx.x, ev.clientY - winPx.y) > 8) windowSelect(winA, winB, ev.ctrlKey || ev.metaKey); winA = null; winB = null; draw(); } if (drag && Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y) > 8) { const c = current(); if (c) { sketch.push(c); drag = null; draw(); props(); dimAfterDraw(c); return; } drag = null; draw(); props(); } });
const commitFillet = () => {
  const P0 = filPt!; const r = parseFloat($<HTMLInputElement>('dimin').value);
  try {
    const ls = sketch.filter((e) => e.t === 'line' && [e.a, e.b].some((q) => Math.hypot(q.x - P0.x, q.y - P0.y) < 1e-6)) as Extract<Entity, { t: 'line' }>[];
    const arcE = sketch.find((e) => e.t === 'arc' && (Math.hypot(e.a.x - P0.x, e.a.y - P0.y) < 1e-6 || Math.hypot(e.b.x - P0.x, e.b.y - P0.y) < 1e-6)) as Extract<Entity, { t: 'arc' }> | undefined;
    const arcsAt = sketch.filter((e) => e.t === 'arc' && (Math.hypot(e.a.x - P0.x, e.a.y - P0.y) < 1e-6 || Math.hypot(e.b.x - P0.x, e.b.y - P0.y) < 1e-6)) as Extract<Entity, { t: 'arc' }>[];
    if (arcsAt.length === 2 && ls.length === 0) {
      const [A1, A2] = arcsAt; const g = filletArcArc(P0, A1, A2, r);
      A1.a = { ...g.arc1.a }; A1.b = { ...g.arc1.b }; A1.m = { ...g.arc1.m }; A2.a = { ...g.arc2.a }; A2.b = { ...g.arc2.b }; A2.m = { ...g.arc2.m };
      sketch.push({ t: 'arc', ...g.fillet }); filR = r; msg(`Fillet R${+r.toFixed(3)} mm added between two arcs. The pieces are joined by position only (no stored relation yet), so editing one arc later does not move the others.`); props();
      filPt = null; $('dimbox').style.display = 'none'; draw(); return;
    }
    if (arcE) {
      if (ls.length !== 1) throw new Error('Fillet: a line-arc corner needs exactly one line and one arc.');
      const l = ls[0]; const lf = Math.hypot(l.a.x - P0.x, l.a.y - P0.y) < 1e-6 ? l.b : l.a;
      const g = filletLineArc(P0, lf, arcE, r);
      if (Math.hypot(l.a.x - P0.x, l.a.y - P0.y) < 1e-6) l.a = { ...g.lineEnd }; else l.b = { ...g.lineEnd };
      arcE.a = { ...g.arc.a }; arcE.b = { ...g.arc.b }; arcE.m = { ...g.arc.m };
      sketch.push({ t: 'arc', ...g.fillet }); { // stored relation: the fillet arc end sits on the trimmed line end (so Dimension keeps them joined without position guessing)
        const fa = sketch[sketch.length - 1] as Extract<Entity, { t: 'arc' }>; const lineB = Math.hypot(l.b.x - g.lineEnd.x, l.b.y - g.lineEnd.y) < 1e-9; const fe = Math.hypot(fa.b.x - g.lineEnd.x, fa.b.y - g.lineEnd.y) < Math.hypot(fa.a.x - g.lineEnd.x, fa.a.y - g.lineEnd.y) ? 1 : 0;
        cons.push({ k: 'aend', l: fa as unknown as L, m: l as unknown as L, v: (fe << 1) | (lineB ? 1 : 0) } as Con); } filR = r; msg(`Fillet R${+r.toFixed(3)} mm added between a line and an arc.`); props();
      filPt = null; $('dimbox').style.display = 'none'; draw(); return;
    }
    const far = (l: Extrude_L) => (Math.hypot(l.a.x - P0.x, l.a.y - P0.y) < 1e-6 ? l.b : l.a);
    const f = filletCorner(P0, far(ls[0]), far(ls[1]), r);
    const set = (l: Extrude_L, q: P) => { if (Math.hypot(l.a.x - P0.x, l.a.y - P0.y) < 1e-6) l.a = { ...q }; else l.b = { ...q }; };
    set(ls[0], f.t1); set(ls[1], f.t2); sketch.push({ t: 'arc', ...f.arc }); filR = r; msg(`Fillet R${+r.toFixed(3)} mm added.`); props();
  } catch (er) { msg((er as Error).message); return; }
  filPt = null; $('dimbox').style.display = 'none'; draw();
};
type Extrude_L = Extract<Entity, { t: 'line' }>;
let ctan3Pick: number[] = [];
let arctStart: { p: P; t: P } | null = null;
let regPts: { c: P; v: P; circ?: boolean } | null = null; let regN = 6;
const commitRegular = () => {
  const q = regPts!; const n = Math.round(parseFloat($<HTMLInputElement>('dimin').value));
  if (!(n >= 3 && n <= 100)) { msg('Polygon: enter a whole number of sides from 3 to 100.'); return; }
  const r0 = Math.hypot(q.v.x - q.c.x, q.v.y - q.c.y), am = Math.atan2(q.v.y - q.c.y, q.v.x - q.c.x); const r = q.circ ? r0 / Math.cos(Math.PI / n) : r0, a0 = q.circ ? am - Math.PI / n : am; const pts: P[] = [];
  for (let i = 0; i < n; i++) pts.push({ x: q.c.x + r * Math.cos(a0 + (2 * Math.PI * i) / n), y: q.c.y + r * Math.sin(a0 + (2 * Math.PI * i) / n) });
  sketch.push({ t: 'poly', pts }); regN = n; regPts = null; $('dimbox').style.display = 'none'; props(); draw(); msg(q.circ ? `Regular polygon added: ${n} sides, circumscribed about a circle of radius ${+r0.toFixed(3)} mm (circumradius ${+r.toFixed(3)} mm).` : `Regular polygon added: ${n} sides, circumradius ${+r.toFixed(3)} mm (inscribed, first vertex at the click).`);
};
const commitChamfer = () => {
  const P0 = chmPt!; const v = parseFloat($<HTMLInputElement>('dimin').value);
  try {
    if (!(v > 0)) throw new Error('The value must be greater than 0.');
    if (chmStage === 0 && tool !== 'sch1') { chmV1 = v; chmStage = 1; const inp = $<HTMLInputElement>('dimin'); inp.value = tool === 'sch2' ? '3' : '45'; msg(tool === 'sch2' ? 'Chamfer distance 2 (mm, along the second line): type it, then OK or Enter.' : 'Chamfer angle (degrees from the first line): type it, then OK or Enter.'); setTimeout(() => { inp.focus(); inp.select(); }, 0); return; }
    const ls0 = sketch.filter((e) => e.t === 'line' && [e.a, e.b].some((q) => Math.hypot(q.x - P0.x, q.y - P0.y) < 1e-6)) as Extract<Entity, { t: 'line' }>[];
    const arcs0 = sketch.filter((e) => e.t === 'arc' && (Math.hypot(e.a.x - P0.x, e.a.y - P0.y) < 1e-6 || Math.hypot(e.b.x - P0.x, e.b.y - P0.y) < 1e-6)) as Extract<Entity, { t: 'arc' }>[];
    if (arcs0.length) {
      if (ls0.length + arcs0.length !== 2 || tool !== 'sch1') throw new Error('Chamfer: this corner is not supported.');
      const cur = [...ls0, ...arcs0]; const farOf = (l: Extrude_L) => (Math.hypot(l.a.x - P0.x, l.a.y - P0.y) < 1e-6 ? l.b : l.a);
      const sd = (e: Entity) => (e.t === 'line' ? { line: farOf(e as Extrude_L) } : { arc: { a: (e as Extract<Entity, { t: 'arc' }>).a, b: (e as Extract<Entity, { t: 'arc' }>).b, m: (e as Extract<Entity, { t: 'arc' }>).m } });
      const f = chamferCurves(P0, sd(cur[0]), sd(cur[1]), v);
      [[cur[0], f.s1], [cur[1], f.s2]].forEach(([e, o]) => { const E = e as Entity; const O = o as { lineEnd?: P; arc?: { a: P; b: P; m: P } }; if (O.lineEnd) { const l = E as Extrude_L; if (Math.hypot(l.a.x - P0.x, l.a.y - P0.y) < 1e-6) l.a = { ...O.lineEnd }; else l.b = { ...O.lineEnd }; } else if (O.arc) { const A = E as Extract<Entity, { t: 'arc' }>; A.a = { ...O.arc.a }; A.b = { ...O.arc.b }; A.m = { ...O.arc.m }; } });
      sketch.push({ t: 'line', a: { ...f.t1 }, b: { ...f.t2 } } as Entity); msg(`Chamfer ${+v.toFixed(3)} mm added at the curved corner. Joined by position only (no stored relation), so later edits to one piece do not move the others.`); props();
      chmPt = null; chmStage = 0; $('dimbox').style.display = 'none'; draw(); return;
    }
    const ls = ls0;
    const far = (l: Extrude_L) => (Math.hypot(l.a.x - P0.x, l.a.y - P0.y) < 1e-6 ? l.b : l.a);
    const d1 = tool === 'sch1' ? v : chmV1; const d2 = tool === 'sch1' ? v : tool === 'sch2' ? v : chamferDistAngle(P0, far(ls[0]), far(ls[1]), chmV1, v);
    const f = chamferCorner(P0, far(ls[0]), far(ls[1]), d1, d2);
    const set = (l: Extrude_L, q: P) => { if (Math.hypot(l.a.x - P0.x, l.a.y - P0.y) < 1e-6) l.a = { ...q }; else l.b = { ...q }; };
    set(ls[0], f.t1); set(ls[1], f.t2); sketch.push({ t: 'line', a: { ...f.t1 }, b: { ...f.t2 } } as Entity); msg(`Chamfer ${+d1.toFixed(3)} x ${+d2.toFixed(3)} mm added.`); props();
  } catch (er) { msg((er as Error).message); return; }
  chmPt = null; chmStage = 0; $('dimbox').style.display = 'none'; draw();
};

/** A dimension is broken when the geometry no longer has the value it was set to (its expression result, or the number it was given). */
function brokenDim(d: Dim, vals: Record<string, number>): { want: number; got: number } | null {
  if (!sketch.includes(d.e)) return null; const want = d.x ? evalExpr(d.x, vals) : d.v; if (want === undefined) return null;
  const got = dimValue(d.e, d.w); return Math.abs(got - want) > 1e-6 * Math.max(1, Math.abs(want)) ? { want, got } : null;
}
/** Re-evaluate every dimension that keeps an expression and apply it. All or nothing: on any failure the sketch is restored. */
function reapplyExprDims(): void {
  const vals = resolveParams(params); const before = JSON.stringify(snapshotSrc());
  try {
    for (const d of dims) { if (!d.x || !sketch.includes(d.e)) continue; const v = evalExpr(d.x, vals); dimApply(d.e, d.w, v); d.v = v;
      if (d.e.t === 'line') { const ln = d.e as unknown as L; const lc = cons.find((c) => c.k === 'len' && c.l === ln); if (lc) lc.v = v; } }
    applyArcRels(); applyPointRels();
    for (const d of dims) { const b = brokenDim(d, vals); if (b) throw new Error(`The dimension ${d.x ?? +b.want.toFixed(4)} cannot be kept: dimensions that share end points disturb each other here (wanted ${+b.want.toFixed(4)}, got ${+b.got.toFixed(4)}).`); }
  } catch (er) { restoreSrc(JSON.parse(before)); throw er; }
  solveAll(sketch.filter((e) => e.t === 'line') as L[], cons).then(() => { props(); draw(); }).catch((er) => msg((er as Error).message));
}
const prmBox = document.createElement('div'); prmBox.id = 'prmbox'; prmBox.style.cssText = 'display:none;position:absolute;top:8px;right:8px;z-index:20;background:#fff;border:1px solid #34506f;border-radius:4px;padding:8px;font:12px sans-serif;max-width:360px;box-shadow:0 2px 8px #0003';
$('gfx').append(prmBox);
function refreshPrm() {
  prmBox.innerHTML = ''; const h = document.createElement('div'); h.textContent = 'Parameters (mm; kept per sketch. "Save as model parameters" gives each NEW sketch a copy). Use a name in a dimension, e.g. w*2'; h.style.marginBottom = '6px'; prmBox.append(h);
  let vals: Record<string, number> = {}; let bad = ''; try { vals = resolveParams(params); } catch (er) { bad = (er as Error).message; }
  params.forEach((q, i) => { const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:4px;margin:2px 0;align-items:center';
    const mk = (v: string, w: string, f: (t: string) => void) => { const inp = document.createElement('input'); inp.value = v; inp.style.width = w; inp.onchange = () => f(inp.value); return inp; };
    const val = document.createElement('span'); val.style.cssText = 'min-width:60px'; val.textContent = q.name in vals ? '= ' + +vals[q.name].toFixed(4) : '?';
    const del = document.createElement('button'); del.textContent = '\u2715'; del.title = 'Delete parameter'; del.onclick = () => changeParams(params.filter((_, j) => j !== i), `Parameter ${q.name} deleted.`);
    r.append(mk(q.name, '70px', (t) => changeParams(params.map((x, j) => (j === i ? { ...x, name: t.trim() } : x)), 'Name changed.')), mk(q.expr, '110px', (t) => changeParams(params.map((x, j) => (j === i ? { ...x, expr: t } : x)), 'Parameter updated.')), val, del); prmBox.append(r); });
  if (bad) { const e = document.createElement('div'); e.textContent = bad; e.style.color = '#b00020'; prmBox.append(e); }
  const add = document.createElement('button'); add.textContent = 'Add parameter'; add.onclick = () => { let n = 1; while (params.some((q) => q.name === 'p' + n)) n++; changeParams([...params, { name: 'p' + n, expr: '10' }], `Parameter p${n} added (10).`); }; prmBox.append(add);
  const sh = document.createElement('button'); sh.id = 'prmshare'; sh.textContent = 'Save as model parameters'; sh.title = 'Each NEW sketch starts with these. Existing sketches keep their own values.'; sh.style.marginLeft = '6px';
  sh.onclick = () => { try { resolveParams(params); } catch (er) { msg('Not saved: ' + (er as Error).message); return; } gparams = params.map((q) => ({ ...q })); msg(`${gparams.length} model parameter(s) saved. Each NEW sketch starts with a copy; existing sketches keep their own values (not live-linked).`); };
  prmBox.append(sh);
  if (gparams.length) { const g = document.createElement('div'); g.id = 'prmgl'; g.style.cssText = 'margin-top:6px;font-size:11px;color:#34506f'; g.textContent = 'Model parameters: ' + gparams.map((q) => `${q.name}=${q.expr}`).join(', '); prmBox.append(g); }
}
/** Try a new parameter list: it must resolve and every expression dimension must still apply. Otherwise nothing changes. */
function changeParams(next: Param[], okMsg: string) {
  const old = params; params = next;
  try {
    resolveParams(params); for (const d of dims) if (d.x) { const used = d.x; evalExpr(used, resolveParams(params)); }
    reapplyExprDims(); ck(); msg(okMsg);
  } catch (er) { params = old; msg('Parameter change refused: ' + (er as Error).message + ' Nothing changed.'); }
  refreshPrm(); draw();
}
const commitDim = async () => {
  if (chmPt) { commitChamfer(); return; }
  if (regPts) { commitRegular(); return; }
  if (filPt) { commitFillet(); return; }
  if (!dimTarget) return; const inp = $<HTMLInputElement>('dimin'); const t = dimTarget;
  let val: number; try { val = evalExpr(inp.value, resolveParams(params)); } catch (er0) { msg((er0 as Error).message); return; }
  const xt = /^\s*[-+]?(\d+\.?\d*|\.\d+)\s*$/.test(inp.value) ? undefined : inp.value.trim();
  ck(); const snapBefore = JSON.stringify(fullSnap()); const hl0 = hist.length; let conflict = false;
  try { dimApply(t.e, t.w, val); try { applyArcRels(); applyPointRels(); } catch (er2) { msg((er2 as Error).message); }
    if (t.e.t === 'arc') { const arc = t.e; const k3 = circle3(arc.a, arc.b, arc.m); const tl = cons.find((c) => (c.k as string) === 'tanla' && (c.l as unknown) === arc);
      if (k3 && tl) { const ln = tl.m as unknown as { a: P; b: P }; const ll = Math.hypot(ln.b.x - ln.a.x, ln.b.y - ln.a.y); const d = Math.abs((ln.b.x - ln.a.x) * (ln.a.y - k3.c.y) - (ln.a.x - k3.c.x) * (ln.b.y - ln.a.y)) / ll;
        if (Math.abs(d - k3.r) > 1e-3) { conflict = true; throw new Error(`Dimension refused: this arc is tangent to a line and its two ends are fixed, so a radius of ${val} mm would break the tangency. Nothing changed.`); } } }
    if (!cons.some((c) => c.k !== 'len')) { const vals0 = resolveParams(params); for (const d of dims) { if (d.e === t.e && d.w === t.w) continue; const b = brokenDim(d, vals0); if (b) { conflict = true; throw new Error(`Dimension refused: it would change another dimension (${d.x ?? +b.want.toFixed(4)} would become ${+b.got.toFixed(4)}) because they share end points. Nothing changed.`); } } }
    if (t.e.t === 'line' && cons.some((c) => c.k !== 'len')) { const ln = t.e; cons = cons.filter((c) => !(c.k === 'len' && c.l === ln)); const lc: Con = { k: 'len', l: ln, v: val }; cons.push(lc); solveAll(sketch.filter((e) => e.t === 'line') as L[], cons).then(() => { const vals1 = resolveParams(params); for (const d of dims) { if (d.e === t.e && d.w === t.w) continue; const b = brokenDim(d, vals1); if (b) { restoreSrc(JSON.parse(snapBefore)); hist.length = Math.min(hist.length, hl0); selE = []; dimTarget = null; $('dimbox').style.display = 'none'; props(); draw(); msg(`Dimension refused: the solver would change another dimension (${d.x ?? +b.want.toFixed(4)} would become ${+b.got.toFixed(4)}). Nothing changed.`); return; } } props(); draw(); }).catch((er) => { restoreSrc(JSON.parse(snapBefore)); hist.length = Math.min(hist.length, hl0); selE = []; dimTarget = null; $('dimbox').style.display = 'none'; props(); draw(); msg('Dimension refused: ' + (er as Error).message + ' Nothing changed.'); }); } { const ex = dims.find((d) => d.e === t.e && d.w === t.w); if (!ex) dims.push({ e: t.e, w: t.w, pos: t.pos, v: val, ...(xt ? { x: xt } : {}) }); else { ex.v = val; if (xt) ex.x = xt; else delete ex.x; } }
  if (t.e.t === 'circle' && cons.some((c) => ['tanlc', 'tancc', 'conc', 'eqr'].includes(c.k as string))) { try { await solveAll(sketch.filter((e) => e.t === 'line') as L[], cons); ck(); } catch { /* the dimension is kept even if the re-solve fails */ } }
  msg(`Dimension set: ${dimText({ e: t.e, w: t.w, pos: t.pos })} mm`); props(); }
  catch (er) { if (conflict) { restoreSrc(JSON.parse(snapBefore)); hist.length = Math.min(hist.length, hl0); selE = []; dimTarget = null; $('dimbox').style.display = 'none'; props(); draw(); } msg((er as Error).message); return; }
  dimTarget = null; $('dimbox').style.display = 'none'; draw();
  if (dimChain.length) { const nx = dimChain.shift()!; openDimBox(nx.e, nx.w, dimAnchor(nx.e, nx.w)); msg(`${dimName(nx.w)} (mm): type the value and press Enter, or Escape to keep ${+dimValue(nx.e, nx.w).toFixed(3)} mm.`); }
};
$('dimok').onclick = commitDim;
{ const dc = document.getElementById('dimcancel'); if (dc) dc.onclick = () => { dimTarget = null; dimChain = []; filPt = null; chmPt = null; chmStage = 0; regPts = null; $('dimbox').style.display = 'none'; msg('Value box closed. Nothing changed.'); }; }
$('dimin').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') commitDim(); if (ev.key === 'Escape') { dimTarget = null; dimChain = []; filPt = null; chmPt = null; chmStage = 0; regPts = null; $('dimbox').style.display = 'none'; } });
const ctxm = $('ctxm');
const endTool = (exitTool: boolean) => { polyPts = []; segPts = []; drag = null; if (exitTool) { tool = 'none'; refreshButtons(); } ctxm.style.display = 'none'; draw(); };
sk.addEventListener('dblclick', (e) => {
  if (mode !== 'sketch') return;
  const r = sk.getBoundingClientRect(); const dpr = devicePixelRatio;
  const d0 = dimLabelHit((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr);
  if (d0) { openDimBox(d0.e, d0.w, d0.pos); msg(`${dimName(d0.w)}: type the new value and press Enter (the shape takes it exactly).`); return; }
  const p = ptRaw(e as unknown as PointerEvent); const h = dimHit(p); if (!h) return;
  const ex = dims.find((x) => x.e === h.e && x.w === h.w); const ws = primaryDims(h.e);
  dimChain = ws.filter((w) => w !== h.w).map((w) => ({ e: h.e, w }));
  openDimBox(h.e, h.w, ex ? ex.pos : p);
  msg(`${dimName(h.w)} (mm): type the value and press Enter.`);
});
sk.addEventListener('contextmenu', (e) => { e.preventDefault(); if (mode !== 'sketch') return; const r = $('gfx').getBoundingClientRect(); ctxm.style.left = e.clientX - r.left + 'px'; ctxm.style.top = e.clientY - r.top + 'px'; ctxm.style.display = 'block'; });
$('ctxok').onclick = () => { if (tool === 'spline') commitSpline(); else if (tool === 'poly' && polyPts.length >= 3) { sketch.push({ t: 'poly', pts: polyPts }); props(); } endTool(true); };
$('ctxcancel').onclick = () => endTool(true);
addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('#ctxm')) ctxm.style.display = 'none'; });
sk.addEventListener('wheel', (e) => { e.preventDefault(); cam.s = Math.min(80, Math.max(1, cam.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); draw(); }, { passive: false });
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  if (mode === 'sketch' && (tool === 'select' || tool === 'none') && selE.length === 1 && /^[0-9]$/.test(e.key) && primaryDims(selE[0]).length) { const s0 = selE[0]; const ws = primaryDims(s0); dimChain = ws.slice(1).map((w) => ({ e: s0, w })); openDimBox(s0, ws[0], dimAnchor(s0, ws[0]), e.key); msg(`${dimName(ws[0])} (mm): finish the number and press Enter.`); return; }
  if (e.key === 'Enter' && tool === 'spline' && polyPts.length >= 3) { commitSpline(); draw(); }
  else if (e.key === 'Enter' && polyPts.length >= 3) { sketch.push({ t: 'poly', pts: polyPts }); polyPts = []; draw(); props(); }
  if (e.key === 'Escape') endTool(!(polyPts.length || segPts.length || drag));
});

// ---------- 3D view ----------
const v3 = $<HTMLCanvasElement>('v3');
const renderer = new THREE.WebGLRenderer({ canvas: v3, antialias: true, alpha: true });
const scene = new THREE.Scene();
const camera3 = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
camera3.up.set(0, 0, 1);
const controls = new OrbitControls(camera3, v3);
scene.add(new THREE.AmbientLight(0xffffff, 0.75)); const dl = new THREE.DirectionalLight(0xffffff, 1.1); dl.position.set(50, -80, 100); scene.add(dl);
// Grid and X/Y axes follow the camera.
let gridH: THREE.GridHelper | null = null; let gridKey = ''; let axisHalf = 0;
const axisX = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xb03030 }));
const axisY = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x2f8f4a }));
axisX.frustumCulled = false; axisY.frustumCulled = false; axisX.renderOrder = 2; axisY.renderOrder = 2;
scene.add(axisX, axisY);
function updateAxes() {
  const d = camera3.position.distanceTo(controls.target) || 100;
  axisHalf = d * 8 + 200;
  const t = Math.max(0.25, axisHalf / 900);
  axisX.scale.set(2 * axisHalf, t, t); axisX.position.set(0, 0, t / 2 + 0.02);
  axisY.scale.set(t, 2 * axisHalf, t); axisY.position.set(0, 0, t / 2 + 0.02);
}
function updateGrid() {
  const d = camera3.position.distanceTo(controls.target) || 100;
  const want = Math.max(200, d * 5);
  const step = [1, 5, 10, 50, 100, 500, 1000, 5000].find((v) => want / v <= 40) ?? 5000;
  const cx = Math.round(controls.target.x / step) * step, cy = Math.round(controls.target.y / step) * step;
  const key = `${step}:${cx}:${cy}`;
  if (key === gridKey) return;
  gridKey = key;
  if (gridH) { scene.remove(gridH); gridH.geometry.dispose(); (gridH.material as THREE.Material).dispose(); }
  gridH = new THREE.GridHelper(step * 40, 40, 0x7f93b5, 0xaebfda);
  gridH.rotateX(Math.PI / 2);
  gridH.position.set(cx, cy, 0);
  scene.add(gridH);
}
const group = new THREE.Group(); scene.add(group);
let shown: KBody[] | null = null; // kernel result (Join/Cut/Intersect); null = draw each feature
const isMod = (k: string) => k === 'hole' || k === 'fillet' || k === 'chamfer' || k === 'shell' || k === 'draft' || k === 'split' || k === 'combine' || k === 'pattern' || k === 'mirror' || k === 'thicken' || k === 'rib' || k === 'direct';
const needsKernel = (fs: Feature[]) => fs.some((f) => (f.kind === 'revolve' && ((f.rang ?? 360) < 360 || (f.op ?? 'new') !== 'new' || f.rax != null)) || f.kind === 'thread' || (f.kind === 'import' && !!f.step) || f.kind === 'sweep' || f.kind === 'loft' || f.kind === 'coil' || !!f.taper || (f.op ?? 'new') !== 'new' || isMod(f.kind) || f.sketch.some((e) => e.t === 'poly' && !!(e.ell || e.spl)));
const isMesh = isMeshImport; const meshGeo = (f: { stlb?: string; mfmt?: 'stl' | 'obj' }): THREE.BufferGeometry => meshGeometry(f.stlb as string, f.mfmt);
const geoOf = (f: { kind: Feature['kind']; sketch: any; depth: number; dir?: any; plane?: any; orient?: any; off?: number; depth2?: number; rax?: number; stlb?: string; mfmt?: 'stl' | 'obj' }) => (isMesh(f) ? meshGeo(f) : isMod(f.kind) || f.kind === 'import' || f.kind === 'thread' ? new THREE.BufferGeometry() : f.kind === 'revolve' && f.rax != null ? new THREE.BufferGeometry() : buildGeometry(f.kind === 'revolve' ? 'revolve' : 'extrude', f.sketch, f.kind === 'sweep' || f.kind === 'loft' || f.kind === 'coil' ? 1 : f.depth, f.dir, f.plane, f.orient, f.off, f.depth2 ?? 0));
const specOf = (f: Feature, shapes?: any): Spec => ({ shapes, kind: f.kind, sketch: f.sketch, depth: f.depth, op: f.op, dir: f.dir, edges: f.edges, epick: f.epick, fpick: f.fpick, plane: isMod(f.kind) && f.kind !== 'split' && f.kind !== 'mirror' && f.kind !== 'rib' && f.kind !== 'hole' ? undefined : f.plane, orient: isMod(f.kind) && f.kind !== 'rib' ? undefined : f.orient, off: isMod(f.kind) && f.kind !== 'split' && f.kind !== 'mirror' && f.kind !== 'rib' && f.kind !== 'hole' ? undefined : f.off, hplane: f.hplane, keep: f.keep, side: f.side, path: f.path, s2: f.s2, depth2: f.depth2, thru: f.thru, pitch: f.pitch, taper: f.taper, to: f.to, rw: f.rw, tgt: f.tgt, tool: f.tool, htype: f.htype, hd2: f.hd2, hdep2: f.hdep2, hang: f.hang, pat: f.pat, pcn: f.pcn, pcn2: f.pcn2, psp: f.psp, psp2: f.psp2, pang: f.pang, rang: f.rang, rax: f.rax, sup: f.sup, mv: f.mv });
/** Try a new feature list. Computes the solid when Join/Cut/Intersect is involved. Returns false (and a message) when it fails. */
const mixedPlaneMsg = (_fs: Feature[]) => ''; // modifiers now run in each body's own sketch frame (kernel)

/** The sketch plane of the part's base solid, so a Hole is drilled perpendicular to it (and not along world Z). */
const partPlane = (): { plane: 'XY' | 'XZ' | 'YZ'; off: number } => {
  const base = features.find((f) => !isMod(f.kind) && f.kind !== 'thread' && f.kind !== 'import');
  return { plane: (base?.plane ?? 'XY') as 'XY' | 'XZ' | 'YZ', off: base?.off ?? 0 };
};
const importCache = new WeakMap<Feature, any[]>();
/** Import a STEP feature's saved text into solid bodies (cached per feature object). */
async function importShapesOf(f: Feature): Promise<any[]> {
  const hit = importCache.get(f); if (hit) return hit;
  const t = (f.step ?? '').trim();
  if (!t) throw new Error('Import: this feature has no STEP text saved, so it cannot be rebuilt.');
  const sh = await importStepText(t);
  if (!sh.length) throw new Error('Import: that STEP file has no solid body (surfaces or a mesh only).');
  importCache.set(f, sh); return sh;
}
/** Build the solid bodies for a feature list, importing any STEP features first. */
/** Volume of the kernel result, measured by OpenCascade, not from the display mesh. */
/** A signature of the feature list, so a cached exact measurement is only used for the part it measured. */
const sigOf = (fs: Feature[]) => fs.map((f) => [f.kind, f.depth, f.dir ?? '', f.plane ?? '', f.off ?? 0, f.depth2 ?? 0, JSON.stringify(f.sketch)].join('~')).join('|');
let exactCache: ({ key: string } & ReturnType<typeof exactProps>) | null = null;
/** Measure the exact volume of a part with the kernel, even when the part did not need the kernel to be drawn. */
async function exactVolumeOf(fs: Feature[]): Promise<ReturnType<typeof exactProps> | null> {
  if (!fs.length) return null;
  try {
    const bs = await bodiesOf(fs);
    const e = exactProps(bs);
    bs.forEach((x) => x.geo.dispose());
    exactCache = { key: sigOf(fs), ...e };
    return e;
  } catch { return null; }
}
const shownVol = () => (shown ? exactProps(shown).vol : 0);
async function bodiesOf(list: Feature[]): Promise<KBody[]> {
  const specs: Spec[] = [];
  for (const f of list) specs.push(f.kind === 'import' && f.step ? specOf(f, await importShapesOf(f)) : specOf(f));
  return computeBodies(specs);
}
/** Features removed by Undo, newest last. Redo puts the newest one back. */
let undone: Feature[] = [];
/** True while Undo or Redo itself is applying, so their own change does not wipe the redo stack. */
let keepRedo = false;
async function applyFeatures(next: Feature[]): Promise<boolean> {
  { const mm = mixedPlaneMsg(next); if (mm) { msg(mm); return false; } }
  if (next.some(isMesh) && needsKernel(next)) { msg(MESH_MIX_REFUSAL); return false; }
  let bodies: KBody[] | null = null;
  if (needsKernel(next)) {
    msg('Computing solid (the first time this loads the geometry kernel)...');
    try { bodies = await bodiesOf(next); } catch (e) { msg((e as Error).message); return false; }
    if (bodies) msg(`${next.length} feature(s). Total volume: ${exactProps(bodies).vol.toFixed(1)} mm³ (exact from the kernel)`);
  }
  shown?.forEach((b) => b.geo.dispose()); shown = bodies; features = next; if (!keepRedo) undone = []; return true;
}
// ---------- sketch curves drawn on the 3D model (Inventor keeps a consumed sketch visible) ----------
let showSketches = true;
function addSketchCurves() {
  if (!showSketches) return;
  const add = (ents: Entity[] | null, plane: PlaneId, orient: OrientV | undefined, off: number | undefined) => { if (!ents || !ents.length) return; const o = sketchGroup(ents, plane, orient, off); if (o) group.add(o); };
  add(pending, curPlane, curOrient, curOff);
  { const pk = pickedOf(pending); if (pk.length && pending) { const o = sketchGroup(pk.map((i) => pending![i]), curPlane, curOrient, curOff, pickMat); if (o) group.add(o); } }
  features.forEach((f) => { if (!f.sup) add(f.sketch, f.plane ?? 'XY', f.orient, f.off); });
}
/** Saved Work Planes drawn in the 3D view as translucent amber squares, at the plane's own offset. */
let showWPs = true;
function addWorkPlanes() { if (!showWPs) return; workPlanes.forEach((w) => group.add(wpMesh(w.p, w.o))); }
/** Named work axes and work points: reference geometry drawn in the 3D view. No feature consumes them yet. */
function addWorkRefs() { drawWorkRefs(group, workAxes, workPoints, ucsList); }
function rebuild() {
  group.clear();
  if (shown) {
    shown.forEach((b, i) => {
      group.add(new THREE.Mesh(b.geo, new THREE.MeshStandardMaterial({ color: 0x5b9bf0, metalness: 0.25, roughness: 0.55, side: THREE.DoubleSide })), new THREE.LineSegments(new THREE.EdgesGeometry(b.geo, 30), new THREE.LineBasicMaterial({ color: 0x1c2533 })));
    });
    addSketchCurves();
    addWorkPlanes();
    addWorkRefs();
    return;
  }
  features.forEach((f, i) => {
    if (f.sup) return;
    const m = new THREE.Mesh(f.geo, new THREE.MeshStandardMaterial({ color: i === sel ? 0x5b9bf0 : 0x9fb3cf, metalness: 0.25, roughness: 0.55 }));
    const ed = new THREE.LineSegments(new THREE.EdgesGeometry(f.geo, 30), new THREE.LineBasicMaterial({ color: 0x1c2533 }));
    if (f.kind === 'revolve') { m.rotation.x = Math.PI / 2; ed.rotation.x = Math.PI / 2; }
    group.add(m, ed);
  });
  addSketchCurves();
  addWorkPlanes();
  addWorkRefs();
}
function setView(v: string) {
  const box = new THREE.Box3().setFromObject(group);
  const c = box.isEmpty() ? new THREE.Vector3(20, 15, 5) : box.getCenter(new THREE.Vector3());
  const r = box.isEmpty() ? 40 : Math.max(box.getSize(new THREE.Vector3()).length() / 2, 5);
  const vf = (camera3.fov * Math.PI) / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * camera3.aspect);
  const d = (r / Math.sin(Math.min(vf, hf) / 2)) * 1.15;
  const dir: Record<string, [number, number, number]> = { home: [0.55, -0.55, 0.6], all: [0.55, -0.55, 0.6], top: [0, 0.0001, 1], front: [0, -1, 0.0001], right: [1, 0, 0.0001] };
  const [x, y, z] = dir[v] ?? dir.home; const n = new THREE.Vector3(x, y, z).normalize();
  controls.target.copy(c); camera3.position.copy(c).addScaledVector(n, d); camera3.near = d / 100; camera3.far = d * 10; camera3.updateProjectionMatrix(); controls.update();
}

// ---------- Inspect > Measure, and the Navigate buttons (Orbit / Pan / Zoom / Look At) ----------
const vt = installViewerTools({ v3, camera3, controls, group, renderer, msg, hasPart: () => features.length > 0, isModel: () => mode === 'model' });
(function loop() { requestAnimationFrame(loop); if (mode === 'model') { controls.update(); vt.tick(); updateAxes(); updateGrid(); renderer.render(scene, camera3); } })();

function resize() {
  const r0 = $('gfx').getBoundingClientRect(); if (!r0.width) return; const r = { width: r0.width, height: r0.height - 22 };
  for (const c of [sk, v3]) { c.width = r.width * devicePixelRatio; c.height = r.height * devicePixelRatio; }
  renderer.setSize(r.width * devicePixelRatio, r.height * devicePixelRatio, false); camera3.aspect = r.width / r.height; camera3.updateProjectionMatrix(); draw();
}
new ResizeObserver(resize).observe($('gfx'));

// ---------- modes, ribbon, browser ----------
function showTab(t: string) {
  $('ribbon').scrollLeft = 0;
  document.querySelectorAll<HTMLElement>('#tabs button').forEach((b) => b.classList.toggle('act', b.dataset.tab === t));
  document.querySelectorAll<HTMLElement>('.tabpane').forEach((p) => p.classList.toggle('show', p.id === 'p-' + t));
}
document.querySelectorAll<HTMLButtonElement>('[data-proxy]').forEach((b) => (b.onclick = () => { $(b.dataset.proxy!).click(); showTab('model'); }));
document.querySelectorAll<HTMLButtonElement>('#tabs button').forEach((b) => (b.onclick = () => showTab(b.dataset.tab!)));
function setMode(m: Mode) {
  mode = m; $('sk').style.display = m === 'sketch' ? 'block' : 'none'; $('v3').style.display = m === 'sketch' ? 'none' : 'block';
  $('tabsk').style.display = m === 'sketch' ? '' : 'none'; $('vc').style.display = $('nav').style.display = m === 'sketch' ? 'none' : '';
  $('fin2').classList.toggle('show', m === 'sketch'); showTab(m === 'sketch' ? 'sketch' : 'model'); resize(); tree(); props(); refreshButtons(); setTouchHint(m);
}
function refreshButtons() {
  const model = mode === 'model';
  ($('extrude') as HTMLButtonElement).disabled = !model || !pending; ($('revolve') as HTMLButtonElement).disabled = !model || !pending; ($('sweep') as HTMLButtonElement).disabled = !model || !pending; { const cb = document.getElementById('coil') as HTMLButtonElement | null; if (cb) cb.disabled = !model || !pending; }
  { const lf = document.getElementById('loft') as HTMLButtonElement | null; if (lf) lf.disabled = !model || !pending; }
  ($('editft') as HTMLButtonElement).disabled = !model || sel === null; ($('delft') as HTMLButtonElement).disabled = !model || sel === null; { const sb = $('supft') as HTMLButtonElement | null; if (sb) { sb.disabled = !model || sel === null; const sl = document.getElementById('supftl'); if (sl) sl.textContent = sel !== null && features[sel]?.sup ? 'Unsuppress' : 'Suppress'; } }
  for (const id of ['hol', 'fil', 'cha', 'she', 'dra', 'spl', 'cmb', 'pat', 'mir', 'thk', 'rib']) ($(id) as HTMLButtonElement).disabled = !model || !features.length; ($('imp') as HTMLButtonElement).disabled = false;
  for (const id of ['stl', 'obj', 'step']) ($(id) as HTMLButtonElement).disabled = !features.length; ($('startsk') as HTMLButtonElement).disabled = !model;
  document.querySelectorAll<HTMLButtonElement>('[data-proxy]').forEach((b) => (b.disabled = ($(b.dataset.proxy!) as HTMLButtonElement).disabled));
  document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === tool));
}
function tree() {
  const t = $('tree'); t.innerHTML = '';
  const node = (label: string, d: number, cls: string, click?: () => void, dbl?: () => void, selected = false, fi?: number, rf?: [RefKind, number]) => {
    const n = document.createElement('div'); n.title = label; n.className = 'node' + (selected ? ' sel' : ''); n.style.setProperty('--d', String(d));
    const i = document.createElement('i'); i.className = cls; n.append(i, document.createTextNode(label));
    if (click) n.onclick = click; if (dbl) n.ondblclick = dbl; if (fi !== undefined) treeMenu(n, fi, cls === 's', !!(features[fi] && features[fi].sup)); if (rf) refMenu(n, rf[0], rf[1]); t.append(n);
  };
  node('Part1', 0, 'p'); node(`Solid Bodies(${shown ? shown.length : features.length})`, 1, ''); node('View: Master', 1, ''); node(showSketches ? 'Sketches: shown (click to hide)' : 'Sketches: hidden (click to show)', 1, '', () => { showSketches = !showSketches; rebuild(); tree(); msg(showSketches ? 'Sketch curves are shown on the model.' : 'Sketch curves are hidden. The sketches themselves are unchanged.'); }); node('Origin', 1, 'o'); node('XY Plane', 2, ''); node('X Axis', 2, ''); node('Y Axis', 2, '');
  if (workPlanes.length) {
    node(showWPs ? 'Work Planes: shown (click to hide)' : 'Work Planes: hidden (click to show)', 1, '', () => { showWPs = !showWPs; rebuild(); tree(); msg(showWPs ? 'Work Planes are shown in the 3D view.' : 'Work Planes are hidden. The saved planes themselves are unchanged.'); });
    node(`Work Planes(${workPlanes.length})`, 2, 'o');
    workPlanes.forEach((w, wi) => node(`${w.n}  (${w.p}, offset ${w.o} mm${w.r || w.f ? ', rotated/flipped' : ''}) - click to sketch`, 3, 'o', () => { const b = document.getElementById('ppwpbase') as HTMLSelectElement | null, po = document.getElementById('ppoff') as HTMLInputElement | null, ro = document.getElementById('pprot') as HTMLSelectElement | null, fl = document.getElementById('ppflip') as HTMLInputElement | null; if (b) b.value = w.p; if (po) po.value = String(w.o); if (ro) ro.value = String(w.r); if (fl) fl.checked = w.f; pickPlane(w.p); msg(`Sketch started on Work Plane "${w.n}" (${w.p}, offset ${w.o} mm).`); }, undefined, undefined, undefined, ['plane', wi]));
  }
  if (workAxes.length) { node(`Work Axes(${workAxes.length})`, 2, 'o'); workAxes.forEach((a, k) => node(`${a.n}  (along ${a.d} through ${a.x}, ${a.y}, ${a.z})`, 3, 'o', undefined, undefined, undefined, undefined, ['axis', k])); }
  if (workPoints.length) { node(`Work Points(${workPoints.length})`, 2, 'o'); workPoints.forEach((q, k) => node(`${q.n}  (${q.x}, ${q.y}, ${q.z})`, 3, 'o', undefined, undefined, undefined, undefined, ['point', k])); }
  if (ucsList.length) { node(`UCS(${ucsList.length})`, 2, 'o'); ucsList.forEach((u, k) => node(`${u.n}  (origin ${u.x}, ${u.y}, ${u.z})`, 3, 'o', undefined, undefined, undefined, undefined, ['ucs', k])); }
  features.forEach((f, i) => {
    const supTag = f.sup ? '  (suppressed)' : '';
    if (f.kind === 'hole') { const c = f.sketch[0] as any; node(`Hole${i + 1}${supTag}  (${f.htype === 'threaded' ? `threaded Ø${((f.sketch[0] as any)?.r ?? 0) * 2} mm, pitch ${f.pitch ?? '?'} mm, ${f.depth > 0 ? `${f.depth} deep` : 'through all'}, ` : f.htype === 'cbore' ? `counterbore Ø${(f.hd2 ?? 0).toFixed(2)} × ${f.hdep2 ?? 0} deep, ` : f.htype === 'csink' ? `countersink Ø${(f.hd2 ?? 0).toFixed(2)} at ${f.hang ?? 90}°, ` : ''}Ø${(2 * c.r).toFixed(2)} mm at ${c.c.x}, ${c.c.y}; ${f.depth > 0 ? f.depth + ' mm deep' : 'through all'}${f.pat === 'circ' ? `, ${f.pcn ?? 4} around Z over ${f.pang ?? 360}°` : (f.pcn ?? 1) > 1 || (f.pcn2 ?? 1) > 1 ? `, ${f.pcn ?? 1} × ${f.pcn2 ?? 1} at ${f.psp ?? 0} by ${f.psp2 ?? 0} mm` : ''})`, 1, 'f', () => { sel = i; rebuild(); tree(); refreshButtons(); }, undefined, sel === i, i); return; }
    if (f.kind === 'import') { node(`Import${i + 1}${supTag}  (${f.iname ?? 'STEP part'}${f.stlb ? (f.geo.attributes.position ? (f.mfmt === 'obj' ? ', OBJ mesh' : ', STL mesh') : ', mesh UNREADABLE') : ''})`, 1, 'f', () => { sel = i; rebuild(); tree(); refreshButtons(); }, undefined, undefined, i); return; }
    if (isMod(f.kind)) { const fk = f.kind as string; const lbl = fk === 'direct' ? `(moved ${(f.mv ?? [0, 0, 0])[0]}, ${(f.mv ?? [0, 0, 0])[1]}, ${(f.mv ?? [0, 0, 0])[2]} mm)` : fk === 'draft' ? `(${f.depth}°, ${f.edges === 'picked' ? `${(f.fpick ?? []).length} picked side face${(f.fpick ?? []).length === 1 ? '' : 's'}` : 'flat side faces'}, bottom face neutral)` : f.kind === 'split' ? `(${f.plane ?? 'XY'} plane at ${f.off ?? 0} mm, keep the ${f.side === 'high' ? 'front' : 'back'} side)` : f.kind === 'combine' ? `(${f.op === 'cut' ? 'Subtract' : f.op === 'intersect' ? 'Intersect' : 'Join'}: body ${f.tgt ?? 1} with body ${f.tool ?? 2})` : f.kind === 'rib' ? `${f.rw ?? 0} mm wide wall, ${f.depth} mm high` : f.kind === 'thicken' ? `(${f.depth} mm, ${f.depth < 0 ? 'inward' : 'outward'} on every face)` : f.kind === 'mirror' ? `(across ${f.plane ?? 'XY'} at ${f.off ?? 0} mm, ${f.keep === false ? 'the copy replaces the original' : 'the original is kept'})` : f.kind === 'pattern' ? `(${f.pat === 'circ' ? `${f.pcn ?? 4} around Z over ${f.pang ?? 360}°` : `${f.pcn ?? 2} × ${f.pcn2 ?? 1}, ${f.psp ?? 0} mm by ${f.psp2 ?? 0} mm`})` : f.kind === 'shell' ? `(${f.depth} mm, ${f.edges === 'picked' ? 'the picked face stays open' : `${f.edges ?? 'all'} open face`})` : `(${f.depth} mm, ${f.edges === 'picked' ? `${(f.epick ?? []).length} picked edge${(f.epick ?? []).length === 1 ? '' : 's'} of the part` : `${f.edges ?? 'all'} edges`})`; node(`${f.kind[0].toUpperCase()}${f.kind.slice(1)}${i + 1}  ${lbl}`, 1, 'f', () => { sel = i; rebuild(); tree(); refreshButtons(); }, undefined, sel === i, i); return; }
    node(`${featName(f)}${i + 1}${supTag}  (${f.kind === 'thread' ? `Ø${((f.sketch.find((e) => e.t === 'circle') as any)?.r ?? 0) * 2} mm, pitch ${f.pitch ?? '?'} mm, ${f.depth} mm long, ${f.op === 'cut' ? 'threaded hole' : f.op === 'join' ? 'joined thread' : 'threaded shaft'}` : f.kind === 'extrude' ? (f.thru ? 'through all' : f.dir === 'asym' ? `${f.depth} mm A, ${f.depth2 ?? 0} mm B` : f.dir === 'to' ? `${f.depth} mm up to the plane at ${f.to ?? 0} mm` : f.depth + ' mm') + (f.taper ? `, taper ${f.taper}°` : '') : f.kind === 'coil' ? `pitch ${f.pitch ?? '?'} mm, height ${f.depth} mm` : f.kind === 'sweep' ? (f.path?.length ?? 0) + ' path pt' : f.kind === 'loft' ? '2 sections, ' + Math.abs(f.depth) + ' mm apart' : (f.rang ?? 360) + '\u00B0'}${f.op && f.op !== 'new' ? ', ' + f.op : ''})`, 1, 'f', () => { sel = i; rebuild(); tree(); refreshButtons(); }, () => editFeature(i), sel === i, i);
    node(sketchLabel(features, i), 2, 's', () => { sel = i; rebuild(); tree(); refreshButtons(); }, () => editSketchOf(i), sel === i, i);
    { const sn = sharedNote(features, i, featName); if (sn) node(sn, 3, 's'); }
    if (f.onFace && !f.sup && faceGone(features.slice(0, i).filter((x) => !isMod(x.kind) && x.op !== 'cut' && !x.sup).map((x) => x.geo), f.plane ?? 'XY', f.orient, f.off ?? 0)) node(`Warning: the face of Sketch${i + 1} no longer exists. It stays at its old place.`, 3, 'w');
  });
  node('End of Part', 1, 'e');
  if (pending) node('Sketch (not used yet)', 1, 's', undefined, () => { if (mode === 'model') { editing = null; pickPlane(curPlane); } });
  if (mode === 'sketch') node(editing !== null ? `Editing Sketch${editing + 1}` : 'Sketch in progress', 1, 's', undefined, undefined, true);
}
/** Edit an arc end point from Properties. The arc keeps its middle point. When that end is joined to a line end, the line end follows (two way), then the line solver runs and may move things further; any failure restores every arc and line exactly. */
function arcEndEdit(arc: Extract<Entity, { t: 'arc' }>, which: 0 | 1, axis: 'x' | 'y', n: number) {
  const snap = { a: arc.a, b: arc.b, m: arc.m }; const lines = sketch.filter((e) => e.t === 'line') as Extract<Entity, { t: 'line' }>[]; const lsnap = lines.map((l) => ({ l, a: l.a, b: l.b }));
  const cur = which ? arc.b : arc.a; const np = { x: axis === 'x' ? n : cur.x, y: axis === 'y' ? n : cur.y };
  const t = which ? { a: arc.a, b: np, m: arc.m } : { a: np, b: arc.b, m: arc.m };
  if (!circle3(t.a, t.b, t.m) || Math.hypot(t.a.x - t.b.x, t.a.y - t.b.y) < 1e-9) { msg('That end point would leave no valid arc through its middle point. Nothing changed.'); props(); return; }
  if (which) arc.b = np; else arc.a = np;
  const rel = cons.find((c) => (c.k as string) === 'aend' && (c.l as unknown) === arc && ((c.v ?? 0) >> 1 & 1) === which);
  if (rel) { const ln = rel.m as unknown as { a: P; b: P }; if ((rel.v ?? 0) & 1) ln.b = { x: np.x, y: np.y }; else ln.a = { x: np.x, y: np.y }; }
  const restore = (er: unknown) => { arc.a = snap.a; arc.b = snap.b; arc.m = snap.m; for (const q of lsnap) { q.l.a = q.a; q.l.b = q.b; } msg((er as Error).message + ' Nothing changed.'); props(); draw(); };
  solveAll(lines as unknown as L[], cons).then(() => { const e2 = which ? arc.b : arc.a; const moved = Math.hypot(e2.x - np.x, e2.y - np.y) > 1e-6; if (moved && cons.some((c) => ['aconc', 'aeqr', 'tanla'].includes(c.k as string) && ((c.l as unknown) === arc || (c.m as unknown) === arc))) { restore(new Error('Another relation stored on this arc (concentric, equal radius or tangent) would not let the end go to the typed value.')); return; } ck(); props(); draw(); msg(rel ? (moved ? `Arc end moved, but the line's constraints put it at (${e2.x.toFixed(3)}, ${e2.y.toFixed(3)}); the line end and arc end stay joined.` : 'Arc end moved and the joined line end followed (two way).') : 'Arc end moved.'); }).catch(restore);
}
function numField(label: string, v: number, on: (n: number) => void) {
  const l = document.createElement('label'); l.textContent = label;
  const i = document.createElement('input'); i.type = 'number'; i.step = 'any'; i.value = String(+v.toFixed(4));
  i.onchange = () => { const n = parseFloat(i.value); if (isFinite(n)) { on(n); try { applyPointRels(); } catch { /* ignore */ } if (cons.some((c) => (c.k as string) === 'aconc' || (c.k as string) === 'aeqr')) { try { applyArcRels(); } catch (er) { msg((er as Error).message); } } draw(); } };
  l.append(i); return l;
}
function props() {
  const prjStat = mode === 'sketch' ? projectionStatus(sketch, features as unknown as FeatLike[], editing !== null ? editing : features.length, curPlane, curOrient) : new Map<number, { state: string }>();
  refreshDof(); const p = $('props'); p.innerHTML = ''; p.classList.toggle('show', mode === 'sketch' && sketch.length > 0);
  sketch.forEach((e, i) => {
    const r = document.createElement('div'); r.className = 'row'; const g = document.createElement('div'); g.className = 'g';
    const title = (t: string) => { const b = document.createElement('b'); const st = e.prj ? prjStat.get(e.prj) : undefined; b.textContent = t + (e.prj ? (st?.state === 'stale' ? ` [projected from Feature ${e.prj}: STALE, the source changed or this copy was edited. Press Project Geometry to refresh. Not linked]` : st?.state === 'source-missing' ? ` [projected from Feature ${e.prj}: the source feature is gone or not an Extrude. Copy only]` : ` [projected from Feature ${e.prj}: matches the source now. It is refreshed when this sketch is opened after the source changes (not while the source is being edited)]`) : ''); r.append(b); };
    if (e.t === 'rect') {
      const x = Math.min(e.a.x, e.b.x), y = Math.min(e.a.y, e.b.y), w = Math.abs(e.b.x - e.a.x), h = Math.abs(e.b.y - e.a.y);
      const set = (nx: number, ny: number, nw: number, nh: number) => { e.a = { x: nx, y: ny }; e.b = { x: nx + nw, y: ny + nh }; };
      title(`Rectangle ${i + 1}`); g.append(numField('X (mm)', x, (n) => set(n, y, w, h)), numField('Y (mm)', y, (n) => set(x, n, w, h)), numField('Width (mm)', w, (n) => n > 0 && set(x, y, n, h)), numField('Height (mm)', h, (n) => n > 0 && set(x, y, w, n)));
    } else if (e.t === 'circle') {
      title(`Circle ${i + 1}`); g.append(numField('Center X (mm)', e.c.x, (n) => (e.c.x = n)), numField('Center Y (mm)', e.c.y, (n) => (e.c.y = n)), numField('Radius (mm)', e.r, (n) => n > 0 && (e.r = n)));
    } else if (e.t === 'line') title(`Line ${i + 1} (${Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y).toFixed(2)} mm)`);
    else if (e.t === 'arc') { title(`Arc ${i + 1} (3-point)`); const nt = document.createElement('div'); nt.className = 'arcnote'; nt.style.cssText = 'font-size:11px;color:#5b6773;margin:2px 0'; nt.textContent = arcConstraintNote(cons.filter((c) => (c.l as unknown) === e || (c.m as unknown) === e).map((c) => c.k as string)); r.append(nt); const dn = document.createElement('div'); dn.className = 'arcdof'; dn.style.cssText = 'font-size:11px;font-weight:600;color:#34506f;margin:2px 0'; { const ks = cons.filter((c) => (c.l as unknown) === e).map((c) => c.k as string); const cnt = (k: string) => ks.filter((x) => x === k).length; dn.textContent = `Relations stored on this arc: ${cnt('tanla')} tangent to a line, ${cnt('aconc')} concentric, ${cnt('aeqr')} equal radius, ${cnt('aend')} end on a line end. Arc DOF (all arcs together, lines held fixed): see the Arcs line at the top of the sketch. This panel is only a tally of what is stored.`; } r.append(dn); { const gg = document.createElement('div'); gg.className = 'g'; const ar = e as Extract<Entity, { t: 'arc' }>; const nf = (lab: string, v: number, wh: 0 | 1, ax: 'x' | 'y') => { const l = document.createElement('label'); l.textContent = lab; const inp = document.createElement('input'); inp.type = 'number'; inp.step = 'any'; inp.value = String(+v.toFixed(4)); inp.onchange = () => { const nn = parseFloat(inp.value); if (isFinite(nn)) arcEndEdit(ar, wh, ax, nn); }; l.append(inp); return l; }; gg.append(nf('Start X (mm)', ar.a.x, 0, 'x'), nf('Start Y (mm)', ar.a.y, 0, 'y'), nf('End X (mm)', ar.b.x, 1, 'x'), nf('End Y (mm)', ar.b.y, 1, 'y')); r.append(gg); } }
    else if (isPt(e)) { const pe = e as PointE; title(`Point ${i + 1}`); g.append(numField('X (mm)', pe.p.x, (n) => (pe.p.x = n)), numField('Y (mm)', pe.p.y, (n) => (pe.p.y = n))); }
    else title(`Polygon ${i + 1} (${e.pts.length} points)`);
    const role = patRole(e);
    if (role) { const nt = document.createElement('i'); nt.textContent = role === 'copy' ? ' (driven by an associative pattern: read-only, edit the source shape)' : ' (pattern source: its copies follow edits made here)'; nt.style.fontSize = '11px'; r.append(nt); if (role === 'copy') g.querySelectorAll('input').forEach((x) => { x.disabled = true; }); }
    if (role === 'copy') { const pt = pats.find((q) => q.cp.some((g) => g.includes(e))); const gi = pt ? pt.cp.findIndex((g) => g.includes(e)) : -1;
      if (pt && gi >= 0) { const sb = document.createElement('button'); sb.textContent = `Suppress instance ${gi + 1}`; sb.title = 'Remove every shape of this pattern instance. The pattern stays; the source shape lists a Restore button for it.'; sb.onclick = () => { const grp = pt.cp[gi].filter((c): c is Entity => !!c && sketch.includes(c)); if (grp.some((c) => usedByCon(c))) { msg('Suppress: a shape of this instance has constraints or dimensions, so it is not removed. Nothing changed.'); return; } sketch = sketch.filter((c) => !grp.includes(c)); selE = selE.filter((c) => !grp.includes(c)); ck(); props(); draw(); msg(`Pattern instance ${gi + 1} suppressed (${grp.length} shape(s) removed). Restore it from the pattern source shape in Properties.`); }; r.append(sb); } }
    if (role === 'src') { for (const pt of pats) { if (pt.src[0] !== e) continue; pt.cp.forEach((grp, gi) => { if (!grp.some((c) => !c || !sketch.includes(c))) return; const rb = document.createElement('button'); rb.textContent = `Restore instance ${gi + 1}`; rb.title = 'Create the missing shapes of this pattern instance again from the source shape.'; rb.onclick = () => { const f = patTfOf(pt.k, pt.tf[gi]); let n = 0; pt.src.forEach((se, k) => { const c = grp[k]; if (c && sketch.includes(c)) return; const nw = transformEntity(se, f) as Entity; sketch.push(nw); grp[k] = nw; n++; }); ck(); props(); draw(); msg(`Pattern instance ${gi + 1} restored (${n} shape(s) created from the source).`); }; r.append(rb); }); } }
    const del = document.createElement('button'); del.textContent = 'Delete'; del.onclick = () => { const was = patRole(e); sketch.splice(i, 1); draw(); props(); if (was === 'src') msg('Deleted a pattern source: the pattern is dissolved and its copies are now plain shapes.'); else if (was === 'copy') msg('Deleted one pattern copy: the other copies still follow the source.'); };
    r.append(g, del); p.append(r);
  });
}


// ---------- sketch editing: select, move, copy, rotate, mirror, offset, delete, undo/redo ----------
type Pat = { k: 'prect' | 'pcirc'; src: Entity[]; cp: (Entity | undefined)[][]; tf: number[][] };
let pats: Pat[] = [];
const patTfOf = (k: Pat['k'], r: number[]): Tf => (k === 'prect' ? moveTf(r[0], r[1]) : rotateTf({ x: r[1], y: r[2] }, r[0]));
/** Associative patterns: each copy is recomputed from its source shape, so editing the source in place updates the copies. A pattern is dissolved (copies stay as plain shapes) when a source shape is deleted or replaced. */
const patRole = (e: Entity): 'src' | 'copy' | null => { for (const p of pats) { if (p.src.includes(e)) return 'src'; if (p.cp.some((g) => g.includes(e))) return 'copy'; } return null; };
function refreshPats() {
  if (!pats.length) return; const have = new Set<Entity>(sketch);
  pats = pats.filter((p) => p.src.every((e) => have.has(e)));
  for (const p of pats) p.cp.forEach((grp, gi) => { const f = patTfOf(p.k, p.tf[gi]); grp.forEach((c, k) => { if (!c || !have.has(c)) return; const nw = transformEntity(p.src[k], f) as unknown as Record<string, unknown>; const cur = c as unknown as Record<string, unknown>; if (JSON.stringify(nw) === JSON.stringify(cur)) return; for (const key of Object.keys(cur)) delete cur[key]; Object.assign(cur, nw); }); });
}
function fullSnap(): SketchSrc {
  refreshPats(); const ix = (o: unknown) => sketch.indexOf(o as Entity);
  return { ents: clone(sketch), cons: cons.filter((c) => ix(c.l) >= 0 && (!c.m || ix(c.m) >= 0) && (!c.n || ix(c.n) >= 0)).map((c) => ({ k: c.k, l: ix(c.l), ...(c.m ? { m: ix(c.m) } : {}), ...(c.n ? { n: ix(c.n) } : {}), ...(c.v !== undefined ? { v: c.v } : {}) })), dims: dims.filter((d) => ix(d.e) >= 0).map((d) => ({ e: ix(d.e), w: d.w, pos: { ...d.pos }, ...(d.x ? { x: d.x } : {}), ...(d.v !== undefined ? { v: d.v } : {}) })), ...(params.length ? { prm: params.map((q) => ({ ...q })) } : {}), ...(pats.length ? { pats: pats.map((p) => ({ k: p.k, src: p.src.map(ix), cp: p.cp.map((g) => g.map((c) => (c ? ix(c) : -1))), tf: p.tf.map((r) => [...r]) })) } : {}) };
}
function ck() {
  if (restoring || mode !== 'sketch') return;
  const s = JSON.stringify(fullSnap());
  if (s !== hist[hist.length - 1]) { hist.push(s); redoS = []; if (hist.length > 100) hist.shift(); }
}
function applySnap(s: string) { restoring = true; try { restoreSrc(JSON.parse(s)); selE = []; } finally { restoring = false; } if (prmBox.style.display !== 'none') refreshPrm(); props(); draw(); }
function undoSk() { if (mode !== 'sketch') return; ck(); if (hist.length < 2) { msg('Nothing to undo.'); return; } redoS.push(hist.pop()!); applySnap(hist[hist.length - 1]); msg('Undone.'); }
function redoSk() { if (mode !== 'sketch' || !redoS.length) { msg('Nothing to redo.'); return; } const s = redoS.pop()!; hist.push(s); applySnap(s); msg('Redone.'); }
function distTo(e: Entity, p: P): number {
  const pts = outline(e); const closed = !(e.t === 'line' || e.t === 'arc'); let best = Infinity;
  for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy; const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2)) : 0; best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))); }
  return best;
}
/** Window select: left to right takes shapes fully inside the box, right to left (dashed green) takes any shape the box touches. */
function windowSelect(a: P, b: P, add: boolean) {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y); const crossing = b.x < a.x; lastWin = { x0, y0, x1, y1 };
  const inside = (q: P) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
  const segHit = (p: P, q: P) => { let t0 = 0, t1 = 1; const dx = q.x - p.x, dy = q.y - p.y; for (const [pp, qq] of [[-dx, p.x - x0], [dx, x1 - p.x], [-dy, p.y - y0], [dy, y1 - p.y]]) { if (pp === 0) { if (qq < 0) return false; } else { const t = qq / pp; if (pp < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } } } return true; };
  const hit = (e: Entity) => { const pts = outline(e); if (!crossing) return pts.every(inside); const closed = !(e.t === 'line' || e.t === 'arc'); for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) if (segHit(pts[i], pts[(i + 1) % pts.length])) return true; return pts.some(inside); };
  const got = sketch.filter(hit); selE = add ? [...new Set([...selE, ...got])] : got; props(); msg(`${selE.length} shape(s) selected (${crossing ? 'crossing' : 'window'}).`);
}
function pickEnt(p: P, add: boolean): boolean {
  const tol = (10 * devicePixelRatio) / cam.s; let best: Entity | null = null, bd = tol;
  for (const e of sketch) { const d = distTo(e, p); if (d < bd) { bd = d; best = e; } }
  if (!best) { if (!add) selE = []; } else if (add) selE = selE.includes(best) ? selE.filter((x) => x !== best) : [...selE, best]; else selE = [best];
  msg(selE.length ? `${selE.length} shape(s) selected.` : 'Nothing selected.'); draw(); return !!best;
}
const usedByCon = (e: Entity) => cons.some((c) => c.l === (e as unknown) || c.m === (e as unknown) || c.n === (e as unknown)) || dims.some((d) => d.e === e);
function toggleConstruction() { if (!selE.length) { msg('Select shapes first (Select tool), then press Construction.'); return; } const to = !selE.every((e) => e.cn); for (const e of selE) { if (to) e.cn = true; else delete e.cn; } ck(); props(); draw(); msg(to ? `${selE.length} shape(s) are now construction (dashed, not part of the profile).` : `${selE.length} shape(s) are normal again.`); }
const xconEl = document.getElementById('xcon'); if (xconEl) xconEl.onclick = toggleConstruction;
function deleteSel() { if (!selE.length) { msg('Select shapes first (Select tool).'); return; } const n = selE.length; const hadSrc = selE.some((e) => patRole(e) === 'src'); const freed = cons.filter((c) => PT_KINDS.includes(c.k as string) && selE.includes(c.m as unknown as Entity) && !selE.includes(c.l as unknown as Entity)).length; sketch = sketch.filter((e) => !selE.includes(e)); selE = []; props(); draw(); msg(`Deleted ${n} shape(s).` + (hadSrc ? ' A pattern source was deleted: that pattern is dissolved and its copies are now plain shapes.' : '') + (freed ? ` ${freed} attached Point(s) stay where they are and are no longer attached.` : '')); }
type XOp = 'move' | 'copy' | 'rot' | 'mir' | 'off' | 'scale' | 'stretch' | 'prect' | 'pcirc';
let lastWin = { x0: 0, y0: 0, x1: 10, y1: 10 };
let xop: XOp = 'move';
const xf = (id: string) => parseFloat((document.getElementById(id) as HTMLInputElement).value);
function xOpen(op: XOp) {
  if (mode !== 'sketch') return;
  if (!selE.length) { tool = 'select'; refreshButtons(); msg('Select the shapes first: click them with the Select tool (Ctrl+click adds), then press the command again.'); return; }
  xop = op; const L = (t: string, id: string, v: string) => `<label>${t}<input id="${id}" type="number" step="any" value="${v}"/></label>`;
  const T = { move: 'Move', copy: 'Copy', rot: 'Rotate', mir: 'Mirror', off: 'Offset', scale: 'Scale', stretch: 'Stretch', prect: 'Rectangular Pattern', pcirc: 'Circular Pattern' }[op]; $('xt').textContent = `${T} (${selE.length} selected)`;
  const assoc = () => `<label style="display:flex;gap:6px;align-items:center"><input id="xassoc" type="checkbox" style="width:auto"/>Associative (copies follow the original shapes when they are edited in place; copies themselves cannot be edited)</label>`;
  const keep = (on: boolean) => `<label style="display:flex;gap:6px;align-items:center"><input id="xkeep" type="checkbox" style="width:auto" ${on ? 'checked' : ''}/>Keep the original</label>`;
  $('xin').innerHTML = op === 'move' ? L('X distance (mm)', 'xa', '0') + L('Y distance (mm)', 'xb', '0')
    : op === 'copy' ? L('X offset (mm)', 'xa', '10') + L('Y offset (mm)', 'xb', '0') + L('Number of copies', 'xn', '1')
    : op === 'rot' ? L('Angle (deg, counter-clockwise)', 'xa', '90') + L('Centre X (mm)', 'xb', '0') + L('Centre Y (mm)', 'xc', '0') + keep(false)
    : op === 'mir' ? `<label>Axis<select id="xax"><option value="y">Y axis (x = 0)</option><option value="x">X axis (y = 0)</option><option value="c">Line through two points</option></select></label>` + L('Point 1 X', 'xa', '0') + L('Point 1 Y', 'xb', '0') + L('Point 2 X', 'xc', '0') + L('Point 2 Y', 'xd', '10') + keep(true)
    : op === 'prect' ? assoc() + L('Direction 1: count (including the original)', 'xa', '3') + L('Direction 1: spacing X (mm)', 'xb', '10') + L('Direction 1: spacing Y (mm)', 'xc', '0') + L('Direction 2: count (including the original)', 'xd', '2') + L('Direction 2: spacing X (mm)', 'xe', '0') + L('Direction 2: spacing Y (mm)', 'xf2', '10') + `<label style="display:flex;gap:6px;align-items:center"><input id="xfit" type="checkbox" style="width:auto"/>Fitted (the spacings above are the TOTAL span of each direction, divided between its copies)</label>`
    : op === 'pcirc' ? assoc() + L('Count (including the original)', 'xa', '6') + L('Total angle (deg, 360 = full circle)', 'xb', '360') + L('Centre X (mm)', 'xc', '0') + L('Centre Y (mm)', 'xd', '0')
    : op === 'stretch' ? L('Window corner 1 X (mm)', 'xa', String(lastWin.x0)) + L('Window corner 1 Y (mm)', 'xb', String(lastWin.y0)) + L('Window corner 2 X (mm)', 'xc', String(lastWin.x1)) + L('Window corner 2 Y (mm)', 'xd', String(lastWin.y1)) + L('Move X (mm)', 'xe', '5') + L('Move Y (mm)', 'xf2', '0')
    : op === 'scale' ? L('Scale factor (greater than 0)', 'xa', '2') + L('Base point X (mm)', 'xb', '0') + L('Base point Y (mm)', 'xc', '0') + keep(false)
    : L('Distance (mm). Positive = outward / left of the line', 'xa', '5');
  $('xdlg').classList.add('show');
}
function xApply() {
  const sel0 = [...selE]; let out: Entity[] = []; let keepOrig = false; const patGrp: Entity[][] = [], patTf: number[][] = []; const bad = (m: string) => { msg(m); };
  try {
    if (xop === 'stretch') {
      const v = ['xa', 'xb', 'xc', 'xd', 'xe', 'xf2'].map(xf); if (!v.every(Number.isFinite)) return bad('Enter numbers.');
      const W = { x0: v[0], y0: v[1], x1: v[2], y1: v[3] }; const res = sel0.map((e) => stretchEntity(e, W, v[4], v[5]));
      if (res.some((r) => !r)) return bad('Stretch: the window cuts through an arc or an exact ellipse, which is not supported yet. Move the window so it holds the whole shape or none of it. Nothing changed.');
      const chg = sel0.map((e, i) => (res[i] !== e ? i : -1)).filter((i) => i >= 0); if (!chg.length) return bad('Stretch: no point of the selected shapes is inside the window. Nothing changed.');
      if (chg.some((i) => usedByCon(sel0[i]))) return bad('A shape to stretch has constraints or dimensions, so it cannot be changed in place. Remove them first. Nothing changed.');
      const outs = chg.map((i) => res[i] as Entity); sketch = sketch.filter((e) => !chg.some((i) => sel0[i] === e)); sketch.push(...outs); selE = outs; $('xdlg').classList.remove('show'); props(); draw(); msg(`Stretched ${outs.length} shape(s).`); return;
    }
    if (xop === 'prect') { const v = ['xa', 'xb', 'xc', 'xd', 'xe', 'xf2'].map(xf); const n1 = Math.round(v[0]), n2 = Math.round(v[3]); if (!v.every(Number.isFinite) || !(n1 >= 1 && n2 >= 1 && n1 * n2 >= 2 && n1 * n2 <= 201)) return bad('Enter numbers; the total number of copies must be between 1 and 200.'); if ((document.getElementById('xfit') as HTMLInputElement | null)?.checked) { if (n1 > 1) { v[1] /= n1 - 1; v[2] /= n1 - 1; } if (n2 > 1) { v[4] /= n2 - 1; v[5] /= n2 - 1; } } keepOrig = true; for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) { if (!i && !j) continue; const dx = i * v[1] + j * v[4], dy = i * v[2] + j * v[5]; const grp = sel0.map((e) => transformEntity(e, moveTf(dx, dy))); out.push(...grp); patGrp.push(grp); patTf.push([dx, dy]); } }
    else if (xop === 'pcirc') { const n = Math.round(xf('xa')), ang = xf('xb'), cx = xf('xc'), cy = xf('xd'); if (![ang, cx, cy].every(Number.isFinite) || !(n >= 2 && n <= 201) || ang === 0) return bad('Enter numbers; count 2 to 201 and an angle other than 0.'); keepOrig = true; const step = Math.abs(ang) >= 360 ? ang / n : ang / (n - 1); for (let k = 1; k < n; k++) { const grp = sel0.map((e) => transformEntity(e, rotateTf({ x: cx, y: cy }, step * k))); out.push(...grp); patGrp.push(grp); patTf.push([step * k, cx, cy]); } }
    else if (xop === 'move') { const a = xf('xa'), b = xf('xb'); if (![a, b].every(Number.isFinite)) return bad('Enter numbers.'); out = sel0.map((e) => transformEntity(e, moveTf(a, b))); }
    else if (xop === 'copy') { const a = xf('xa'), b = xf('xb'), n = Math.round(xf('xn')); if (![a, b].every(Number.isFinite) || !(n >= 1 && n <= 200)) return bad('Enter numbers (copies 1 to 200).'); keepOrig = true; for (let k = 1; k <= n; k++) out.push(...sel0.map((e) => transformEntity(e, moveTf(a * k, b * k)))); }
    else if (xop === 'rot') { const a = xf('xa'), cx = xf('xb'), cy = xf('xc'); if (![a, cx, cy].every(Number.isFinite)) return bad('Enter numbers.'); keepOrig = (document.getElementById('xkeep') as HTMLInputElement).checked; out = sel0.map((e) => transformEntity(e, rotateTf({ x: cx, y: cy }, a))); }
    else if (xop === 'scale') { const k = xf('xa'), cx = xf('xb'), cy = xf('xc'); if (![k, cx, cy].every(Number.isFinite) || !(k > 0)) return bad('Enter a scale factor greater than 0 and numbers for the base point.'); keepOrig = (document.getElementById('xkeep') as HTMLInputElement).checked; out = sel0.map((e) => scaleEntity(e, { x: cx, y: cy }, k) as Entity); }
    else if (xop === 'mir') {
      const ax = (document.getElementById('xax') as HTMLSelectElement).value; keepOrig = (document.getElementById('xkeep') as HTMLInputElement).checked;
      const p1 = ax === 'y' ? { x: 0, y: 0 } : ax === 'x' ? { x: 0, y: 0 } : { x: xf('xa'), y: xf('xb') }; const p2 = ax === 'y' ? { x: 0, y: 1 } : ax === 'x' ? { x: 1, y: 0 } : { x: xf('xc'), y: xf('xd') };
      if (![p1.x, p1.y, p2.x, p2.y].every(Number.isFinite) || Math.hypot(p2.x - p1.x, p2.y - p1.y) < 1e-9) return bad('Choose two different points for the axis.');
      out = sel0.map((e) => transformEntity(e, mirrorTf(p1, p2)));
    } else { const d = xf('xa'); if (!Number.isFinite(d) || d === 0) return bad('Enter a distance other than 0.'); keepOrig = true; const r = sel0.map((e) => offsetEntity(e, d)); const fail = r.findIndex((x) => !x); if (fail >= 0) return bad(`Offset is not possible for ${sel0[fail].t === 'poly' ? 'a polygon (not supported yet)' : 'this shape at that distance'}. Nothing changed.`); out = r as Entity[]; }
  } catch (er) { return bad((er as Error).message); }
  if (!keepOrig && sel0.some((e) => patRole(e) === 'copy')) return bad('A selected shape is a copy driven by an associative pattern, so it cannot be moved in place. Edit the source shape, or use Copy. Nothing changed.');
  const dissolves = !keepOrig && sel0.some((e) => patRole(e) === 'src');
  if (!keepOrig) { const locked = sel0.find(usedByCon); if (locked) return bad('A selected shape has constraints or dimensions, so it cannot be moved in place. Use Copy or Keep the original, or remove them. Nothing changed.'); sketch = sketch.filter((e) => !sel0.includes(e)); }
  if ((xop === 'prect' || xop === 'pcirc') && (document.getElementById('xassoc') as HTMLInputElement | null)?.checked) { if (sel0.some((e) => usedByCon(e))) return bad('A selected shape has constraints or dimensions. An associative pattern cannot follow a constrained shape yet. Untick Associative or remove them. Nothing changed.'); pats.push({ k: xop, src: sel0, cp: patGrp, tf: patTf }); }
  sketch.push(...out); selE = out; $('xdlg').classList.remove('show'); props(); draw(); msg(`${{ move: 'Moved', copy: 'Copied', rot: 'Rotated', mir: 'Mirrored', off: 'Offset', scale: 'Scaled', stretch: 'Stretched', prect: 'Rectangular pattern of', pcirc: 'Circular pattern of' }[xop]} ${sel0.length} shape(s).` + (dissolves ? ' The moved shape was a pattern source: that pattern is dissolved and its copies are now plain shapes.' : ''));
}
$('xmove').onclick = () => xOpen('move'); $('xcopy').onclick = () => xOpen('copy'); $('xrot').onclick = () => xOpen('rot'); $('xmir').onclick = () => xOpen('mir'); $('xoff').onclick = () => xOpen('off'); const xscEl = document.getElementById('xsc'); if (xscEl) xscEl.onclick = () => xOpen('scale'); const xprEl = document.getElementById('xpr'); if (xprEl) xprEl.onclick = () => xOpen('prect'); const xpcEl = document.getElementById('xpc'); if (xpcEl) xpcEl.onclick = () => xOpen('pcirc'); const xstEl = document.getElementById('xst'); if (xstEl) xstEl.onclick = () => xOpen('stretch');
$('xdel').onclick = deleteSel; $('xundo').onclick = undoSk; $('xredo').onclick = redoSk; $('xok').onclick = xApply; $('xcancel').onclick = () => $('xdlg').classList.remove('show');
addEventListener('keydown', (e) => {
  const t = (e.target as HTMLElement).tagName; if (t === 'INPUT' || t === 'SELECT' || mode !== 'sketch') return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && selE.length) { e.preventDefault(); deleteSel(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redoSk() : undoSk(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redoSk(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); selE = [...sketch]; draw(); msg(`${selE.length} shape(s) selected.`); }
});

// ---------- actions ----------
function snapshotSrc(): SketchSrc | null {
  if (!sketch.some((e) => e.t === 'line' || e.t === 'arc' || isPt(e) || e.cn) && !cons.length && !dims.length && !pats.length && !params.length) return null;
  refreshPats(); const ix = (o: unknown) => sketch.indexOf(o as Entity);
  return { ents: clone(sketch), cons: cons.filter((c) => ix(c.l) >= 0 && (!c.m || ix(c.m) >= 0) && (!c.n || ix(c.n) >= 0)).map((c) => ({ k: c.k, l: ix(c.l), ...(c.m ? { m: ix(c.m) } : {}), ...(c.n ? { n: ix(c.n) } : {}), ...(c.v !== undefined ? { v: c.v } : {}) })), dims: dims.filter((d) => ix(d.e) >= 0).map((d) => ({ e: ix(d.e), w: d.w, pos: { ...d.pos }, ...(d.x ? { x: d.x } : {}), ...(d.v !== undefined ? { v: d.v } : {}) })), ...(params.length ? { prm: params.map((q) => ({ ...q })) } : {}), ...(pats.length ? { pats: pats.map((p) => ({ k: p.k, src: p.src.map(ix), cp: p.cp.map((g) => g.map((c) => (c ? ix(c) : -1))), tf: p.tf.map((r) => [...r]) })) } : {}) };
}
function restoreSrc(s: SketchSrc) {
  sketch = clone(s.ents); pats = (s.pats ?? []).map((p: SketchPat) => ({ k: p.k, src: p.src.map((i) => sketch[i]), cp: p.cp.map((g) => g.map((i) => (i >= 0 ? sketch[i] : undefined))), tf: p.tf.map((r) => [...r]) })).filter((p) => p.src.every(Boolean)); dims = s.dims.map((d) => ({ e: sketch[d.e], w: d.w as Dim['w'], pos: d.pos, ...(d.x ? { x: d.x } : {}), ...(d.v !== undefined ? { v: d.v } : {}) })); params = (s.prm ?? []).map((q) => ({ ...q }));
  cons = s.cons.map((c) => ({ k: c.k as Con['k'], l: sketch[c.l] as unknown as L, ...(c.m !== undefined ? { m: sketch[c.m] as unknown as L } : {}), ...(c.n !== undefined ? { n: sketch[c.n] as unknown as L } : {}), ...(c.v !== undefined ? { v: c.v } : {}) }));
  for (const c of cons) { if ((c.k as string) !== 'pcoin') continue; const pe = c.l as unknown as PointE, ln = c.m as unknown as { a: P; b: P }; if (!pe?.p || !ln?.a) continue; const q = (c.v ?? 0) ? ln.b : ln.a; pcoinLast.set(c, { pt: { ...pe.p }, end: { x: q.x, y: q.y } }); }
}
/** Associative Project Geometry: when a sketch is opened, projected copies whose source feature changed are replaced by the current projection, unless a projected line or circle has constraints or dimensions (then it stays and is flagged STALE). Returns a message when something changed or was blocked. */
function autoRefreshProjections(): string | null {
  if (mode !== 'sketch') return null;
  const upto = editing !== null ? editing : features.length;
  const st = projectionStatus(sketch, features as unknown as FeatLike[], upto, curPlane, curOrient);
  const stale = [...st.entries()].filter(([, v]) => v.state === 'stale').map(([k]) => k);
  if (!stale.length) return null;
  const blocked: number[] = []; let replaced = 0, added = 0; const rd = (v: number) => Math.round(v * 1e6) / 1e6;
  for (const tag of stale) {
    const old = sketch.filter((e) => e.prj === tag);
    if (old.some((e) => usedByCon(e))) { blocked.push(tag); continue; }
    const f = features[tag - 1]; if (!f) continue;
    sketch = sketch.filter((e) => !old.includes(e)); replaced += old.length;
    for (const e of projectEdges(extrudeEdges(f as unknown as FeatLike), curPlane, curOrient)) { const c = clone(e); if (c.t === 'line') { c.a = { x: rd(c.a.x), y: rd(c.a.y) }; c.b = { x: rd(c.b.x), y: rd(c.b.y) }; } else if (c.t === 'circle') { c.c = { x: rd(c.c.x), y: rd(c.c.y) }; c.r = rd(c.r); } c.prj = tag; sketch.push(c); added++; }
  }
  if (replaced || added) { ck(); props(); draw(); }
  const parts: string[] = [];
  if (replaced || added) parts.push(`Project Geometry updated: its source feature changed, so ${replaced} old projected shape(s) were replaced by ${added} current one(s).`);
  if (blocked.length) parts.push(`Projected shapes from Feature ${blocked.join(', ')} are STALE but have constraints or dimensions, so they were NOT updated.`);
  return parts.join(' ');
}
function startSketch(from?: Entity[], src?: SketchSrc | null): string | null { pats = []; selE = []; hist = []; redoS = []; cons = []; dims = []; params = !from && !pending ? gparams.map((q) => ({ ...q })) : []; conPick = null; conEnd = null; sketch = from ? clone(from) : pending ? clone(pending) : [];
  if (src) restoreSrc(src); else if (!from && pending && pendingSrc) restoreSrc(pendingSrc);
  if (!from) { /* keep pendingSrc only while the pending sketch stays */ } else pendingSrc = null; if (!from && pending) pending = null; polyPts = []; setMode('sketch'); msg('Sketch: draw shapes or enter exact sizes, then Finish Sketch.'); const ar = autoRefreshProjections(); if (ar) msg(ar); return ar; }
const delRef = (k: RefKind, i: number) => {
  const nm = (k === 'plane' ? workPlanes : k === 'axis' ? workAxes : k === 'point' ? workPoints : ucsList)[i]?.n; if (nm === undefined) return;
  const nf = <T,>(l: T[]) => l.filter((_, j) => j !== i);
  if (k === 'plane') workPlanes = nf(workPlanes); else if (k === 'axis') workAxes = nf(workAxes); else if (k === 'point') workPoints = nf(workPoints); else ucsList = nf(ucsList);
  renderWP(); renderWA(); tree(); rebuild(); msg(`${k === 'ucs' ? 'UCS' : 'Work ' + (k === 'plane' ? 'Plane' : k)} "${nm}" deleted.${k === 'plane' ? ' Existing sketches keep their own plane.' : ''}`);
};
const refMenu = installRefMenu(delRef);
function renderWP(): void {
  const box = document.getElementById('ppwp'); if (!box) return; box.textContent = '';
  workPlanes.forEach((w, i) => {
    const b = document.createElement('button'); b.textContent = `${w.n} (${w.p}, off ${w.o}${w.r || w.f ? ', rotated/flipped' : ''})`; b.className = 'wpb';
    b.onclick = () => { (document.getElementById('ppoff') as HTMLInputElement).value = String(w.o); (document.getElementById('pprot') as HTMLSelectElement).value = String(w.r); (document.getElementById('ppflip') as HTMLInputElement).checked = w.f; pickPlane(w.p); };
    const d = document.createElement('button'); d.textContent = 'x'; d.title = 'Delete this Work Plane (sketches already made on it are unchanged)'; d.className = 'wpd'; d.onclick = () => delRef('plane', i);
    box.append(b, d);
  });
  if (!workPlanes.length) box.textContent = 'No Work Planes saved yet.';
}
$('ppwpsave').onclick = () => {
  const name = (document.getElementById('ppwpname') as HTMLInputElement).value.trim(); if (!name || name.length > 40) { msg('Type a Work Plane name (1 to 40 characters).'); return; }
  if (workPlanes.some((w) => w.n === name)) { msg(`A Work Plane named "${name}" already exists.`); return; }
  if (workPlanes.length >= 50) { msg('At most 50 Work Planes.'); return; }
  const po = parseFloat((document.getElementById('ppoff') as HTMLInputElement).value); const o = isFinite(po) && Math.abs(po) <= 10000 ? Math.round(po * 1e6) / 1e6 : 0;
  const base = (document.getElementById('ppwpbase') as HTMLSelectElement).value as PlaneId;
  workPlanes.push({ n: name, p: base, o, r: (parseInt((document.getElementById('pprot') as HTMLSelectElement).value, 10) || 0) % 4, f: (document.getElementById('ppflip') as HTMLInputElement).checked });
  (document.getElementById('ppwpname') as HTMLInputElement).value = ''; renderWP(); tree(); rebuild(); msg(`Work Plane "${name}" saved (${base}, offset ${o} mm). It is stored in the file and listed in the model browser; click it there to sketch on it.`);
};
/** A named work axis (along a world axis through a point) and a named work point. Both are saved, listed and drawn. */
type WorkAxis = { n: string; d: 'X' | 'Y' | 'Z'; x: number; y: number; z: number };
/** A named user coordinate system: an origin drawn with its three world-aligned axes. Saved, listed and drawn. No feature consumes it yet. */
type Ucs = { n: string; x: number; y: number; z: number };
type WorkPoint = { n: string; x: number; y: number; z: number };
let workAxes: WorkAxis[] = []; let workPoints: WorkPoint[] = []; let ucsList: Ucs[] = [];
let waMode: 'axis' | 'point' | 'ucs' = 'axis';
const waNum = (id: string) => { const v = parseFloat((document.getElementById(id) as HTMLInputElement).value); return isFinite(v) && Math.abs(v) <= 100000 ? Math.round(v * 1e6) / 1e6 : NaN; };
function renderWA(): void {
  const box = document.getElementById('walist'); if (!box) return; box.textContent = '';
  const list: { n: string }[] = waMode === 'axis' ? workAxes : waMode === 'point' ? workPoints : ucsList;
  if (!list.length) { box.textContent = waMode === 'axis' ? 'No work axes saved yet.' : waMode === 'point' ? 'No work points saved yet.' : 'No UCS saved yet.'; return; }
  const head = document.createElement('div'); head.textContent = waMode === 'axis' ? 'Saved work axes' : waMode === 'point' ? 'Saved work points' : 'Saved UCS'; box.append(head);
  list.forEach((q, i) => {
    const row = document.createElement('div'); row.style.display = 'flex'; row.style.gap = '4px'; row.style.alignItems = 'center';
    const b = document.createElement('button'); b.style.flex = '1'; b.textContent = waMode === 'axis' ? `${q.n} (along ${(q as WorkAxis).d} through ${(q as WorkAxis).x}, ${(q as WorkAxis).y}, ${(q as WorkAxis).z})` : `${q.n} (${(q as WorkPoint).x}, ${(q as WorkPoint).y}, ${(q as WorkPoint).z})`;
    const d = document.createElement('button'); d.textContent = 'x'; d.className = 'x'; d.title = 'Delete';
    d.onclick = () => delRef(waMode, i);
    row.append(b, d); box.append(row);
  });
}
const openWA = (m: 'axis' | 'point' | 'ucs') => {
  waMode = m; const t = document.getElementById('wat'); if (t) t.textContent = m === 'axis' ? 'Work Axis' : m === 'point' ? 'Work Point' : 'UCS';
  const dr = document.getElementById('wadirrow'); if (dr) dr.style.display = m === 'axis' ? '' : 'none';
  const lb = document.getElementById('walbl'); if (lb) lb.textContent = m === 'axis' ? 'Through X, Y, Z (mm)' : m === 'ucs' ? 'Origin X, Y, Z (mm)' : 'X, Y, Z (mm)';
  (document.getElementById('waname') as HTMLInputElement).value = '';
  renderWA(); document.getElementById('wadlg')!.classList.add('show');
  msg(m === 'axis' ? 'Work Axis: type a name, pick X, Y or Z, and the point it passes through, then OK.' : m === 'point' ? 'Work Point: type a name and its X, Y, Z, then OK.' : 'UCS: type a name and the origin X, Y, Z, then OK. Its X, Y and Z axes follow the world axes.');
};
$('axs').onclick = () => openWA('axis');
$('pt').onclick = () => openWA('point');
$('ucs').onclick = () => openWA('ucs');
$('wacancel').onclick = () => document.getElementById('wadlg')!.classList.remove('show');
$('waok').onclick = () => {
  const nm = (document.getElementById('waname') as HTMLInputElement).value.trim();
  if (!nm || nm.length > 40) { msg(`Type a work ${waMode} name (1 to 40 characters).`); return; }
  const list: { n: string }[] = waMode === 'axis' ? workAxes : waMode === 'point' ? workPoints : ucsList;
  const kindLabel = waMode === 'axis' ? 'work axis' : waMode === 'point' ? 'work point' : 'UCS';
  if (list.some((q) => q.n === nm)) { msg(`A ${kindLabel} named "${nm}" already exists.`); return; }
  if (list.length >= 50) { msg(`At most 50 ${kindLabel}s.`); return; }
  const x = waNum('wax'), y = waNum('way'), z = waNum('waz');
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) { msg(`Type ${waMode === 'axis' ? 'the point the axis passes through' : waMode === 'ucs' ? 'the UCS origin' : 'the point position'} as numbers between -100000 and 100000 mm.`); return; }
  if (waMode === 'axis') { const d = (document.getElementById('wadir') as HTMLSelectElement).value as 'X' | 'Y' | 'Z'; workAxes.push({ n: nm, d, x, y, z }); msg(`Work Axis "${nm}" saved (along ${d} through ${x}, ${y}, ${z}). It is drawn in the 3D view and stored in the file. No feature uses a work axis yet.`); }
  else if (waMode === 'point') { workPoints.push({ n: nm, x, y, z }); msg(`Work Point "${nm}" saved at ${x}, ${y}, ${z}. It is drawn in the 3D view and stored in the file. No feature uses a work point yet.`); }
  else { ucsList.push({ n: nm, x, y, z }); msg(`UCS "${nm}" saved with its origin at ${x}, ${y}, ${z}. Its three axes are drawn in the 3D view and it is stored in the file. No feature uses a UCS yet.`); }
  (document.getElementById('waname') as HTMLInputElement).value = ''; renderWA(); tree(); rebuild();
};
/** Work Plane mode of the plane dialog: the same dialog makes a named Work Plane instead of starting a sketch. */
let wpMode = false;
const ppHead = (t: string) => { const h = document.getElementById('pph'); if (h) h.textContent = t; };
const setWpBase = (p: PlaneId) => { (document.getElementById('ppwpbase') as HTMLSelectElement).value = p; msg(`Work Plane base set to ${p}. Set the offset and the axes, type a name, then Save Work Plane.`); };
$('startsk').onclick = () => { wpMode = false; ppHead('Start 2D Sketch: pick a plane, or pick a face of the part'); facePick = false; editing = null; renderWP(); $('pp').classList.add('show'); };
$('pln').onclick = () => { if (pending) { msg('An unfinished sketch exists. Finish or cancel it first.'); return; } wpMode = true; facePick = false; editing = null; ppHead('Work Plane: pick a base plane or a face, then name it and Save'); renderWP(); $('pp').classList.add('show'); msg('Work Plane: pick a face on the part, or set the base plane, offset and axes, then type a name and click Save Work Plane.'); };
let curOnFace = false;
const pickPlane = (p: PlaneId) => { curOnFace = false; wpMode = false; $('pp').classList.remove('show'); const keptPlane = pending ? curPlane : null, keptOr = pending ? curOrient : null; if (!pending) { curPlane = p; { const po = parseFloat((document.getElementById('ppoff') as HTMLInputElement | null)?.value ?? '0'); curOff = isFinite(po) && Math.abs(po) <= 10000 ? Math.round(po * 1e6) / 1e6 : 0; } const ro = document.getElementById('pprot') as HTMLSelectElement | null, fl = document.getElementById('ppflip') as HTMLInputElement | null; curOrient = { r: ((ro ? parseInt(ro.value, 10) || 0 : 0) % 4) as 0 | 1 | 2 | 3, f: !!fl?.checked }; } const asked = (document.getElementById('pprot') as HTMLSelectElement | null); const askOr = { r: asked ? (parseInt(asked.value, 10) || 0) % 4 : 0, f: !!(document.getElementById('ppflip') as HTMLInputElement | null)?.checked }; startSketch(); if (keptPlane && (keptPlane !== p || (keptOr && ((keptOr.r ?? 0) !== askOr.r || !!keptOr.f !== askOr.f)))) msg(`Resuming the saved unfinished sketch: it keeps its own plane (${keptPlane}${keptOr && (keptOr.r || keptOr.f) ? ', rotated/flipped' : ''}). The plane you picked was not used. Finish or cancel it first to start on a different plane.`); };
$('ppxy').onclick = () => (wpMode ? setWpBase('XY') : pickPlane('XY'));
const ppxz = document.getElementById('ppxz'), ppyz = document.getElementById('ppyz');
if (ppxz) ppxz.onclick = () => (wpMode ? setWpBase('XZ') : pickPlane('XZ'));
if (ppyz) ppyz.onclick = () => (wpMode ? setWpBase('YZ') : pickPlane('YZ'));
$('ppx').onclick = () => { wpMode = false; $('pp').classList.remove('show'); };
/** Sketch on a face: ray -> flat face lying in an X, Y or Z plane -> the sketch plane/offset/flip that reproduces it (outward normal = sketch normal). */
type FaceHit = { plane: PlaneId; off: number; flip: boolean; text: string };
/** True when a triangle next to the hit one (sharing an edge) is turned by a small angle, which means the surface is curved even if the hit triangle's own normals look flat. A crease between two flat faces (about 90 degrees) is not curvature. */
function curvedNear(g: THREE.BufferGeometry, f: THREE.Face): boolean {
  const pos = g.getAttribute('position') as THREE.BufferAttribute | undefined; if (!pos) return false;
  const idx = g.getIndex(); const key = (i: number) => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  const own = [f.a, f.b, f.c]; const ownKeys = new Set(own.map(key));
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  const nrm = (i0: number, i1: number, i2: number) => { va.fromBufferAttribute(pos, i0); vb.fromBufferAttribute(pos, i1); vc.fromBufferAttribute(pos, i2); return new THREE.Vector3().copy(vb).sub(va).cross(vc.clone().sub(va)); };
  const n0 = nrm(own[0], own[1], own[2]); if (!isFinite(n0.x) || n0.lengthSq() < 1e-18) return false; n0.normalize();
  const tris = idx ? idx.count / 3 : pos.count / 3;
  for (let t = 0; t < tris; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    if (i0 === own[0] && i1 === own[1] && i2 === own[2]) continue;
    let shared = 0; for (const i of [i0, i1, i2]) if (ownKeys.has(key(i))) shared++;
    if (shared !== 2) continue;
    const n1 = nrm(i0, i1, i2); if (!isFinite(n1.x) || n1.lengthSq() < 1e-18) continue; n1.normalize();
    const d = Math.abs(n1.dot(n0)); if (d > 0.6 && d < 0.9999) return true; // a small but real angle means a smooth surface; a sharp crease between two flat faces is close to 0
  }
  return false;
}
function faceFromRay(rc: THREE.Raycaster): FaceHit | string {
  group.updateMatrixWorld(true);
  const hits = rc.intersectObjects(group.children.filter((o) => (o as THREE.Mesh).isMesh), false);
  const h = hits[0]; if (!h || !h.face) return 'No part under that point. Click a flat face of the part.';
  const mesh = h.object as THREE.Mesh, g = mesh.geometry as THREE.BufferGeometry;
  const n = h.face.normal.clone().transformDirection(mesh.matrixWorld);
  if (rc.ray.direction.dot(n) > 0) n.negate(); // outward = toward the viewer
  const nat = g.getAttribute('normal');
  if (nat) { for (const vi of [h.face.a, h.face.b, h.face.c]) { const vn = new THREE.Vector3().fromBufferAttribute(nat as THREE.BufferAttribute, vi).transformDirection(mesh.matrixWorld); if (Math.abs(vn.dot(n)) < 0.9999) return 'That face is curved. Only flat faces parallel to the X, Y or Z planes can be sketched on.'; } }
  if (curvedNear(g, h.face)) return 'That face is curved. Only flat faces parallel to the X, Y or Z planes can be sketched on.';
  const ax = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)]; const k = ax.findIndex((v) => v > 0.9999);
  if (k < 0) return 'That face is not parallel to the X, Y or Z plane (it is curved or slanted). Only flat faces parallel to the X, Y or Z planes can be sketched on for now.';
  const v0 = new THREE.Vector3().fromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute, h.face.a).applyMatrix4(mesh.matrixWorld);
  const c = Math.round([v0.x, v0.y, v0.z][k] * 1e5) / 1e5; const sgn = [n.x, n.y, n.z][k] > 0 ? 1 : -1;
  // plane normals: XY +Z, YZ +X, XZ -Y (flipped reverses).
  const plane: PlaneId = k === 2 ? 'XY' : k === 0 ? 'YZ' : 'XZ'; const base = k === 1 ? -1 : 1; const flip = sgn !== base;
  const off = (flip ? -1 : 1) * base * c;
  return { plane, off: off === 0 ? 0 : off, flip, text: `${'XYZ'[k]} = ${c} mm, facing ${sgn > 0 ? '+' : '-'}${'XYZ'[k]}` };
}
let facePick = false;
/** Work Plane mode: take the base plane, offset and flip from the face, then reopen the dialog so it can be named. */
const wpFromFace = (r: FaceHit) => { const b = document.getElementById('ppwpbase') as HTMLSelectElement | null, po = document.getElementById('ppoff') as HTMLInputElement | null, fl = document.getElementById('ppflip') as HTMLInputElement | null; if (b) b.value = r.plane; if (po) po.value = String(r.off); if (fl) fl.checked = r.flip; wpMode = true; ppHead('Work Plane from a face: name it and Save'); renderWP(); $('pp').classList.add('show'); msg(`Work Plane base taken from the face (${r.text}): plane ${r.plane}${r.flip ? ' flipped' : ''}, offset ${r.off} mm. Type a name and click Save Work Plane.`); };
const startOnFace = (r: FaceHit) => { const po = document.getElementById('ppoff') as HTMLInputElement | null, fl = document.getElementById('ppflip') as HTMLInputElement | null, ro = document.getElementById('pprot') as HTMLSelectElement | null; if (po) po.value = String(r.off); if (fl) fl.checked = r.flip; if (ro) ro.value = '0'; pickPlane(r.plane); curOnFace = true; msg(`Sketch started on the face (${r.text}): plane ${r.plane}${r.flip ? ' flipped' : ''}, offset ${r.off} mm.`); };
{ const pf = document.getElementById('ppface'); if (pf) pf.onclick = () => { if (pending) { msg('An unfinished sketch exists. Finish or cancel it before starting one on a face.'); return; } if (!features.length) { msg('There is no part yet. Make a feature first.'); return; } $('pp').classList.remove('show'); editing = null; facePick = true; msg('Click a flat face of the part to sketch on it. Click Start 2D Sketch again to choose a plane instead.'); }; const pf2 = document.getElementById('ppface2'); if (pf2) pf2.onclick = () => (document.getElementById('ppface') as HTMLButtonElement).click(); }
let fpDown: { x: number; y: number } | null = null;
v3.addEventListener('pointerdown', (e) => { fpDown = { x: e.clientX, y: e.clientY }; });
/** Edges picked with the mouse in the 3D view for Fillet / Chamfer: world points that sit on the edge lines. */
let edgePick: number[][] = []; let facePts: number[][] = []; let edgePickOn = false;
/** The edge segment or face triangle under the mouse while a picking dialog is open. */
const hlGeo = new THREE.BufferGeometry(); hlGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3));
const hlLine = new THREE.LineSegments(hlGeo, new THREE.LineBasicMaterial({ color: 0xffb020, depthTest: false, transparent: true }));
hlLine.visible = false; hlLine.renderOrder = 9; scene.add(hlLine);
const hlHide = () => { hlLine.visible = false; };
const hlSet = (pts: number[][]) => { const a = hlGeo.getAttribute('position') as THREE.BufferAttribute; a.setXYZ(0, pts[0][0], pts[0][1], pts[0][2]); a.setXYZ(1, pts[1][0], pts[1][1], pts[1][2]); a.needsUpdate = true; hlLine.visible = true; };
const hlTri = (pts: number[][]) => { const a = hlGeo.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < 6; i++) { const q = pts[i % 3]; a.setXYZ(i, q[0], q[1], q[2]); } a.needsUpdate = true; hlLine.visible = true; };
v3.addEventListener('pointermove', (e) => {
  if (!edgePickOn) { hlHide(); return; }
  const r = v3.getBoundingClientRect(); const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera3);
  rc.params.Line.threshold = 0.8;
  const meshes = group.children.filter((c) => (c as any).isMesh && !c.userData.wp && !c.userData.wax && !c.userData.wpt);
  if ((modKind as string) === 'hole' || modKind === 'shell' || modKind === 'draft') {
    const fh = rc.intersectObjects(meshes, false)[0];
    if (!fh || !fh.face) { hlHide(); return; }
    const g = (fh.object as THREE.Mesh).geometry; const pos = g.getAttribute('position');
    const tri: number[][] = [];
    for (const k of [fh.face.a, fh.face.b, fh.face.c]) { const q = new THREE.Vector3(pos.getX(k), pos.getY(k), pos.getZ(k)).applyMatrix4(fh.object.matrixWorld); tri.push([q.x, q.y, q.z]); }
    hlTri(tri); return;
  }
  const lines = group.children.filter((c) => (c as any).isLineSegments && !c.userData.sk && !c.userData.wp && !c.userData.wax && !c.userData.wpt);
  const lh = rc.intersectObjects(lines, false)[0];
  if (!lh || lh.index === undefined) { hlHide(); return; }
  const g = (lh.object as THREE.LineSegments).geometry; const pos = g.getAttribute('position');
  const i0 = Math.floor(lh.index / 2) * 2;
  const p1 = new THREE.Vector3(pos.getX(i0), pos.getY(i0), pos.getZ(i0)).applyMatrix4(lh.object.matrixWorld);
  const p2 = new THREE.Vector3(pos.getX(i0 + 1), pos.getY(i0 + 1), pos.getZ(i0 + 1)).applyMatrix4(lh.object.matrixWorld);
  hlSet([[p1.x, p1.y, p1.z], [p2.x, p2.y, p2.z]]);
});
const pickCount = (n: number) => { const e = document.getElementById('pickcount'); if (e) e.textContent = String(n); };
const dfacesVal = () => (($('dfaces') as HTMLSelectElement | null)?.value ?? 'all');
v3.addEventListener('pointerup', (e) => {
  if (!edgePickOn || !fpDown || Math.hypot(e.clientX - fpDown.x, e.clientY - fpDown.y) > 5) return;
  const r = v3.getBoundingClientRect(); const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera3);
  rc.params.Line.threshold = 0.8;
  if ((modKind as string) === 'hole') {
    const meshes = group.children.filter((c) => (c as any).isMesh && !c.userData.wp && !c.userData.wax && !c.userData.wpt);
    const hh = rc.intersectObjects(meshes, false)[0];
    if (!hh) { msg('Hole: no face under that click. Click on a face of the part.'); return; }
    const hq = hh.object.worldToLocal(hh.point.clone());
    const hxp = Math.round(hq.x * 100) / 100, hyp = Math.round(hq.y * 100) / 100;
    ($('hx') as HTMLInputElement).value = String(hxp); ($('hy') as HTMLInputElement).value = String(hyp);
    msg(`Hole: centre set to X ${hxp}, Y ${hyp} from the face you clicked. Type the diameter, then OK.`);
    return;
  }
  if (modKind === 'shell' || modKind === 'draft') {
    const meshes = group.children.filter((c) => (c as any).isMesh && !c.userData.wp && !c.userData.wax && !c.userData.wpt);
    const fh = rc.intersectObjects(meshes, false)[0];
    const nmF = modKind === 'draft' ? 'Draft' : 'Shell';
    if (!fh) { msg(`${nmF}: no face under that click. Click on a flat face of the part.`); return; }
    const fq = fh.object.worldToLocal(fh.point.clone());
    facePts = [[+fq.x.toFixed(4), +fq.y.toFixed(4), +fq.z.toFixed(4)]];
    if (modKind === 'draft') ($('dfaces') as HTMLSelectElement).value = 'picked'; else ($('medges') as HTMLSelectElement).value = 'picked';
    pickCount(1);
    msg(modKind === 'draft' ? 'Draft: 1 face picked. That side face gets tilted. Click another face to change it, or press OK.' : 'Shell: 1 face picked. That face stays open. Click another face to change it, or press OK.');
    return;
  }
  const lines = group.children.filter((c) => (c as any).isLineSegments && !c.userData.sk && !c.userData.wp && !c.userData.wax && !c.userData.wpt);
  const hit = rc.intersectObjects(lines, false)[0];
  if (!hit) { msg('Fillet / Chamfer: no edge near that click. Click right on a visible edge line of the part.'); return; }
  const q = hit.object.worldToLocal(hit.point.clone());
  edgePick.push([+q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4)]);
  ($('medges') as HTMLSelectElement).value = 'picked'; pickCount(edgePick.length);
  msg(`${modKind === 'chamfer' ? 'Chamfer' : 'Fillet'}: ${edgePick.length} edge${edgePick.length === 1 ? '' : 's'} picked. Click more edges, or press OK.`);
});
v3.addEventListener('pointerup', (e) => {
  if (!facePick || !fpDown || Math.hypot(e.clientX - fpDown.x, e.clientY - fpDown.y) > 5) return;
  const r = v3.getBoundingClientRect(); const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera3);
  const f = faceFromRay(rc); if (typeof f === 'string') { msg(f); return; } facePick = false; if (wpMode) wpFromFace(f); else startOnFace(f);
});

installProfilePick({ el: v3, camera: camera3, can: () => mode === 'model' && !!pending && !facePick && !edgePickOn && !modKind && !dlgKind && !wpMode && showSketches, pending: () => pending, at: () => ({ plane: curPlane, orient: curOrient, off: curOff }), redraw: () => { rebuild(); tree(); }, msg });
installSketchReuse({ el: v3, camera: camera3, can: () => mode === 'model' && !pending && !facePick && !edgePickOn && !modKind && !dlgKind && !wpMode && showSketches, features: () => features, name: featName, msg, open: (e, f) => { pending = e; pendingSrc = null; curPlane = f.plane ?? 'XY'; curOrient = f.orient ?? {}; curOff = f.off ?? 0; curOnFace = !!f.onFace; rebuild(); tree(); refreshButtons(); } });
function editFeature(i: number) {
  if (isMod(features[i].kind) || features[i].kind === 'thread') { editMod(i); return; }
  const ef = features[i];
  // An Extrude/Revolve/Sweep/Loft/Coil is edited in its own dialog, as Inventor does, not in its sketch.
  if (['extrude', 'revolve', 'sweep', 'loft', 'coil'].includes(ef.kind)) { if (pending) { msg('An unfinished sketch exists. Extrude it first, or editing this feature would lose it.'); return; } editing = i; sel = i; pending = ef.sketch.map((e) => ({ ...e })); pendingSrc = ef.src ?? null; curPlane = ef.plane ?? 'XY'; curOrient = ef.orient ?? {}; curOff = ef.off ?? 0; curOnFace = !!ef.onFace; fd.open(ef.kind as 'extrude' | 'revolve' | 'sweep' | 'loft' | 'coil', ef.depth, ef.op ?? 'new', ef.dir ?? 'normal'); msg(`Editing ${featName(ef)} ${i + 1}: change the values and press OK. Cancel keeps it as it was.`); return; }
  editSketchOf(i); }
function editSketchOf(i: number) { const f = features[i]; curOnFace = !!f.onFace; editing = i; sel = i; curPlane = f.plane ?? 'XY'; curOrient = f.orient ?? {}; curOff = f.off ?? 0; const n = startSketch(f.sketch, f.src); msg(`Editing Sketch${i + 1}: change dimensions, then Finish Sketch.` + (n ? ' ' + n : '')); }
const treeMenu = installTreeMenu((i, a) => { sel = i; refreshButtons(); if (a === 'e') editFeature(i); else if (a === 's') editSketchOf(i); else ($(a === 'd' ? 'delft' : 'supft') as HTMLButtonElement).click(); });
$('editft').onclick = () => sel !== null && editFeature(sel);
$('cancelsk').onclick = () => { if (editing === null && sketch.length) { pending = null; pendingSrc = null; } editing = null; sketch = []; setMode('model'); msg('Sketch cancelled.'); };
$('clear').onclick = () => { pats = []; cons = []; sketch = []; polyPts = []; draw(); props(); };
$('fin2').onclick = () => $('finish').click();
const insAcad = document.getElementById('insacad'); if (insAcad) insAcad.onclick = () => {
  if (mode !== 'sketch') { msg('ACAD: start or open a sketch first.'); return; }
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.dxf';
  inp.onchange = async () => { const f = inp.files?.[0]; if (!f) return;
    try { const r = parseDxf(await f.text()); if (!r.shapes.length) { msg('ACAD: no LINE, CIRCLE, ARC or LWPOLYLINE shapes found.' + skipTxt(r.skipped)); return; }
      ck(); for (const q of r.shapes) sketch.push(q as unknown as Entity); props(); draw(); msg(`ACAD: ${r.shapes.length} shapes added from ${f.name} (${r.unitNote}).` + skipTxt(r.skipped)); } catch (er) { msg((er as Error).message); } };
  inp.click();
};
const skipTxt = (sk: Record<string, number>) => { const k = Object.keys(sk); return k.length ? ' Not read (skipped): ' + k.map((x) => `${x} x${sk[x]}`).join(', ') + '.' : ''; };
const insImg = document.getElementById('insimg'); if (insImg) insImg.onclick = () => {
  if (mode !== 'sketch') { msg('Image: start or open a sketch first.'); return; }
  if (refImg && window.confirm(`Remove the reference image "${refImg.name}"? (OK removes it, Cancel lets you pick another one)`)) { refImg = null; draw(); msg('Reference image removed.'); return; }
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/webp,image/gif';
  inp.onchange = () => { const f = inp.files?.[0]; if (!f) return; if (f.size > 8 * 1024 * 1024) { msg('Image: the file is larger than 8 MB. Nothing was added.'); return; }
    const ws = window.prompt('Image: width of the picture in mm (its lower-left corner goes at the origin)', '100'); if (ws === null) return; const wmm = parseFloat(ws); if (!(wmm > 0) || wmm > 1e5) { msg('Image: the width must be a number above 0. Nothing was added.'); return; }
    const url = URL.createObjectURL(f); const img = new Image();
    img.onload = () => { refImg = { img, w: wmm, h: wmm * (img.naturalHeight / img.naturalWidth), name: f.name }; draw(); msg(`Image: ${f.name} placed as a 50% see-through reference (${wmm} mm wide, ${+(refImg.h).toFixed(2)} mm high). It is NOT saved in the file and not part of the profile; use it to trace.`); };
    img.onerror = () => { URL.revokeObjectURL(url); msg('Image: that file could not be read as a picture. Nothing was added.'); }; img.src = url; };
  inp.click();
};
const insTxt = document.getElementById('instxt'); if (insTxt) insTxt.onclick = () => {
  if (mode !== 'sketch') { msg('Text: start or open a sketch first.'); return; }
  const t = window.prompt('Text: type the text (A-Z, 0-9, space, . , - / ( ) +). Single-stroke font, not a TrueType font.', 'MK CAD'); if (t === null) return;
  const hs = window.prompt('Text: letter height in mm', '10'); if (hs === null) return; const h = parseFloat(hs);
  const ss = window.prompt('Text: line thickness in mm', String(+Math.max(0.35, (isFinite(h) ? h : 10) * 0.16).toFixed(2))); if (ss === null) return;
  try { const es = textShapes(t, { height: h, stroke: parseFloat(ss) }); ck(); for (const e of es) sketch.push(e); props(); draw(); msg(`Text "${t.toUpperCase()}" added at the origin: ${es.length} closed shapes, each stroke one outline. Extrude builds the letters; the inside of a letter stays empty. Select and Move them to place the text. Single-stroke font, not a TrueType font.`); } catch (er) { msg((er as Error).message); }
};
const insPts = document.getElementById('inspts'); if (insPts) insPts.onclick = () => {
  if (mode !== 'sketch') { msg('Insert Points: start or open a sketch first.'); return; }
  const t = window.prompt('Insert Points: one point per line (or separated by ;) as X,Y in mm. Example: 10,5; 20,5; 20,15'); if (t === null) return;
  try { const ps = parsePointList(t); ck(); for (const q of ps) sketch.push({ t: 'point', p: { x: q.x, y: q.y } } as unknown as Entity); props(); draw(); msg(`Insert Points: ${ps.length} point marker${ps.length > 1 ? 's' : ''} added (typed coordinates, not snapped). Markers only, not part of the profile.`); } catch (er) { msg((er as Error).message); }
};
$('finish').onclick = () => {
  if (mode !== 'sketch') { msg(dlgKind ? 'No sketch is open. Your dialog values are kept: press OK to apply or Cancel.' : 'No sketch is open, nothing to finish.'); return; }
  if (!sketch.length) { editing = null; setMode('model'); msg('Empty sketch discarded.'); return; }
  let src: SketchSrc | null = null; let openOnly = false;
  try { src = snapshotSrc(); const prof = sketch.filter((e) => !e.cn && !isPt(e)); if (!prof.length) throw new Error('The sketch has only construction shapes or points. Draw at least one normal shape for the profile.'); let rl: Entity[]; try { rl = resolveLoops(prof); } catch (e) { if (!/^Open profile/.test((e as Error).message) || !prof.some((q) => q.t === 'line')) throw e; rl = prof; openOnly = true; } if (!openOnly) buildGeometry('extrude', rl, 1); sketch = rl; } catch (e) { msg((e as Error).message); return; }
  const kind = editing !== null ? (features[editing].kind as 'extrude' | 'revolve' | 'sweep' | 'loft' | 'coil') : null;
  pending = clone(sketch); pendingSrc = src; cons = []; dims = []; params = []; prmBox.style.display = 'none'; sketch = []; setMode('model'); rebuild(); dimTarget = null; dimChain = []; $('dimbox').style.display = 'none';
  if (openOnly) msg('Sketch finished with an open profile: Rib can use it (a wall along one straight line). Extrude, Revolve, Sweep, Loft and Coil need a closed profile.');
  else if (editing !== null && kind) fd.open(kind, features[editing].depth, features[editing].op, features[editing].dir); else msg('Sketch finished. Choose Extrude, Revolve, Sweep, Loft or Coil.');
};
let dlgOp: 'new' | 'join' | 'cut' | 'intersect' = 'new'; let dlgDir: 'normal' | 'flip' | 'sym' | 'asym' | 'to' = 'normal';
const fd = installFeatureDialog({
  $: (id) => $(id), getKind: () => dlgKind, getDir: () => dlgDir, getOp: () => dlgOp,
  setKind: (k) => { dlgKind = k; }, setDir: (d) => { dlgDir = d; }, setOp: (o) => { dlgOp = o; },
  getEditing: () => editing, getFeatures: () => features, getPending: () => pending,
  msg, fillLoftRow: (on) => fillLoftRow(on),
});
fd.wire();
function featName(f: Feature) { return f.kind === 'extrude' ? 'Extrusion' : f.kind === 'sweep' ? 'Sweep' : f.kind === 'loft' ? 'Loft' : f.kind === 'coil' ? 'Coil' : f.kind === 'thread' ? 'Thread' : f.kind === 'hole' ? 'Hole' : f.kind === 'import' ? 'Import' : f.kind === 'fillet' ? 'Fillet' : f.kind === 'chamfer' ? 'Chamfer' : f.kind === 'shell' ? 'Shell' : f.kind === 'draft' ? 'Draft' : f.kind === 'split' ? 'Split' : f.kind === 'combine' ? 'Combine' : f.kind === 'pattern' ? 'Pattern' : f.kind === 'mirror' ? 'Mirror' : f.kind === 'thicken' ? 'Thicken' : f.kind === 'rib' ? 'Rib' : f.kind === 'direct' ? 'Direct' : 'Revolution'; }
/** Fill the Loft section-2 list: earlier sketches on the same plane and orientation, at a different offset. Returns whether anything is listed. */
function fillLoftRow(show: boolean): boolean {
  const row = document.getElementById('lftrow'); if (row) row.style.display = show ? '' : 'none';
  const sl = document.getElementById('lfs2') as HTMLSelectElement | null; if (!sl) return false;
  sl.innerHTML = '';
  const sameO = (o?: { r?: number; f?: boolean }) => (o?.r ?? 0) === (curOrient.r ?? 0) && !!o?.f === !!curOrient.f;
  const cands = features.map((f, i) => ({ f, i })).filter(({ f }) => !isMod(f.kind) && (f.plane ?? 'XY') === curPlane && sameO(f.orient) && Math.abs((f.off ?? 0) - curOff) > 1e-9);
  for (const { f, i } of cands) { const o = document.createElement('option'); o.value = String(i); o.textContent = `${featName(f)}${i + 1} sketch (offset ${f.off ?? 0} mm)`; sl.append(o); }
  const want = editing !== null && features[editing]?.kind === 'loft' ? JSON.stringify(features[editing].s2 ?? []) : null;
  if (want) { const m = cands.find(({ f }) => JSON.stringify(f.sketch) === want); if (m) sl.value = String(m.i); }
  sl.onchange = () => loftDist();
  loftDist();
  return cands.length > 0;
}
function loftDist() {
  const sl = document.getElementById('lfs2') as HTMLSelectElement | null, out = document.getElementById('lfsz');
  const i = sl ? parseInt(sl.value, 10) : NaN; const f = Number.isInteger(i) ? features[i] : null;
  if (out) out.textContent = f ? `Distance between the sections: ${+((f.off ?? 0) - curOff).toFixed(3)} mm` : 'No earlier sketch on this plane at a different offset.';
}
$('dcancel').onclick = () => { const ed = editing, k = dlgKind; $('dlg').classList.remove('show'); dlgKind = null; if (editing !== null) { editing = null; pending = null; pendingSrc = null; } msg(cancelText(ed, ed !== null && features[ed] ? featName(features[ed]) : '', k)); rebuild(); tree(); };
function bbox(kind: string, geo: THREE.BufferGeometry) { const g = geo.clone(); if (kind === 'revolve') g.rotateX(Math.PI / 2); g.computeBoundingBox(); const b = g.boundingBox!.clone(); g.dispose(); return b; }
// ---- Box: a rectangular solid, built as a rectangle profile on the XY plane extruded up.
let boxDlg: HTMLDivElement | null = null;
function closeBox() { boxDlg?.remove(); boxDlg = null; }
function openBox() {
  closeBox();
  if (editing !== null) { msg('Finish the feature you are editing before adding a Box.'); return; }
  if (pending) { msg('A finished sketch is waiting for a feature. Use or cancel it before adding a Box.'); return; }
  const d = document.createElement('div'); d.id = 'boxdlg';
  d.style.cssText = 'position:fixed;left:50%;top:110px;transform:translateX(-50%);z-index:80;background:#f7f9fc;color:#1d2b3a;border:1px solid #34506f;border-radius:8px;padding:14px 16px;box-shadow:0 8px 28px #0006;font:13px system-ui,sans-serif;display:flex;flex-direction:column;gap:9px;min-width:290px';
  d.innerHTML = '<b style="font-size:14px">Box</b>'
    + '<label>Length X (mm)<input id="boxl" type="number" value="40" min="0.01" step="any" style="width:100%;box-sizing:border-box;margin-top:3px"></label>'
    + '<label>Width Y (mm)<input id="boxw" type="number" value="30" min="0.01" step="any" style="width:100%;box-sizing:border-box;margin-top:3px"></label>'
    + '<label>Height Z (mm)<input id="boxh" type="number" value="20" min="0.01" step="any" style="width:100%;box-sizing:border-box;margin-top:3px"></label>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">'
    + '<label>Base X (mm)<input id="boxx" type="number" value="0" step="any" style="width:100%;box-sizing:border-box;margin-top:3px"></label>'
    + '<label>Base Y (mm)<input id="boxy" type="number" value="0" step="any" style="width:100%;box-sizing:border-box;margin-top:3px"></label>'
    + '<label>Base Z (mm)<input id="boxz" type="number" value="0" step="any" style="width:100%;box-sizing:border-box;margin-top:3px"></label>'
    + '</div>'
    + '<div style="color:#44586d;font-size:12px;line-height:1.4">The box starts at the base corner you type and rises along +Z. It is a rectangle profile extruded up, so you can open it later with Edit Feature like any extrusion.</div>'
    + '<div style="display:flex;gap:8px;justify-content:flex-end"><button id="boxok" style="font-weight:600;padding:5px 16px">OK</button><button id="boxcancel" style="padding:5px 12px">Cancel</button></div>';
  document.body.append(d); boxDlg = d;
  const ok = document.getElementById('boxok') as HTMLButtonElement | null;
  const ca = document.getElementById('boxcancel') as HTMLButtonElement | null;
  if (ca) ca.onclick = () => { closeBox(); msg('Box cancelled. Nothing changed.'); };
  if (ok) ok.onclick = () => { void commitBox(); };
  (document.getElementById('boxl') as HTMLInputElement | null)?.focus();
}
async function commitBox() {
  const L = parseFloat(($('boxl') as HTMLInputElement).value);
  const W = parseFloat(($('boxw') as HTMLInputElement).value);
  const H = parseFloat(($('boxh') as HTMLInputElement).value);
  if (!Number.isFinite(L) || !(L > 0) || !Number.isFinite(W) || !(W > 0) || !Number.isFinite(H) || !(H > 0)) { msg('Box: length, width and height must all be greater than 0.'); return; }
  const BX = parseFloat(($('boxx') as HTMLInputElement).value);
  const BY = parseFloat(($('boxy') as HTMLInputElement).value);
  const BZ = parseFloat(($('boxz') as HTMLInputElement).value);
  if (!Number.isFinite(BX) || !Number.isFinite(BY) || !Number.isFinite(BZ)) { msg('Box: the base corner needs a number in X, Y and Z.'); return; }
  if (L > 100000 || W > 100000 || H > 100000) { msg('Box: the limit is 100000 mm on each side.'); return; }
  if (Math.abs(BX) > 100000 || Math.abs(BY) > 100000 || Math.abs(BZ) > 100000) { msg('Box: the base corner must be within 100000 mm of the origin.'); return; }
  if (pending) { msg('A finished sketch is waiting for a feature. Use or cancel it before adding a Box.'); return; }
  closeBox();
  pending = [{ t: 'rect', a: { x: BX, y: BY }, b: { x: BX + L, y: BY + W } }];
  pendingSrc = null; curPlane = 'XY'; curOrient = { r: 0, f: false }; curOff = BZ;
  const tpr = document.getElementById('tpr') as HTMLInputElement | null; if (tpr) tpr.checked = false;
  dlgKind = 'extrude'; dlgDir = 'normal'; dlgOp = 'new';
  ($('depth') as HTMLInputElement).value = String(H);
  ($('dok') as HTMLButtonElement).click();
}
const boxBtn = document.getElementById('boxbtn'); if (boxBtn) (boxBtn as HTMLButtonElement).onclick = () => openBox();
const dokRun = async () => {
  if (!dlgKind || !pending) return;
  try {
    let depth = parseFloat(($('depth') as HTMLInputElement).value); let toVal: number | undefined;
    if (dlgKind === 'extrude' && dlgDir === 'to') {
      const toz = parseFloat(($('toz') as HTMLInputElement).value);
      if (!Number.isFinite(toz)) throw new Error('To: type the plane position in mm.');
      if (curPlane !== 'XY' || curOrient.r || curOrient.f) throw new Error('To works only on a sketch on the XY plane, without rotation or flip, for now.');
      const td = toz - curOff;
      if (!(td > 0)) throw new Error('To: the plane must be above the sketch plane, so the value has to be larger than the sketch offset.');
      if (Math.abs(td) > 100000) throw new Error('To: that plane is too far from the sketch (limit 100000 mm).');
      depth = td; toVal = toz;
    }
    if (dlgKind === 'extrude' && dlgDir !== 'to' && !(depth > 0)) throw new Error('Distance must be greater than 0');
    let rAng = 360;
    if (dlgKind === 'revolve') { rAng = parseFloat(($('rang') as HTMLInputElement).value); if (!isFinite(rAng) || !(rAng > 0) || rAng > 360) { msg('Revolve: the angle must be more than 0 and at most 360 degrees.'); return; } }
    let pitch = 0; if (dlgKind === 'coil') { if (!(depth > 0)) throw new Error('Coil: height must be greater than 0'); pitch = parseFloat(($('cpitch') as HTMLInputElement).value); if (!(pitch > 0) || !Number.isFinite(pitch)) throw new Error('Coil: pitch must be greater than 0'); }
    let depth2 = 0;
    if (dlgKind === 'extrude' && dlgDir === 'asym') { depth2 = parseFloat(($('depth2') as HTMLInputElement).value); if (!Number.isFinite(depth2) || !(depth2 >= 0)) throw new Error('Asymmetric: distance B must be 0 or more'); }
    let taper = 0;
    if (dlgKind === 'extrude') { const cb = document.getElementById('tpr') as HTMLInputElement | null; if (cb?.checked) { taper = parseFloat((document.getElementById('tprang') as HTMLInputElement).value); if (!Number.isFinite(taper)) throw new Error('Taper: type an angle in degrees.'); if (taper < 0) throw new Error('Taper: only a positive angle is supported for now (the end away from the sketch plane shrinks).'); if (!(taper >= 0.01) || taper > 80) throw new Error('Taper: the angle must be between 0.01 and 80 degrees.'); if (dlgDir === 'sym' || dlgDir === 'asym') throw new Error('Taper is not available with Symmetric or Asymmetric yet: use the normal direction or Flip.'); if (dlgOp === 'cut' && (document.getElementById('thru') as HTMLInputElement | null)?.checked) throw new Error('Taper is not available with Through All.'); } }
    let path: { u: number; w: number }[] | undefined; let s2: Entity[] | undefined; let dz = 0;
    if (dlgKind === 'sweep') { const raw = ((document.getElementById('swpath') as HTMLInputElement).value || '').split(';').map((t) => t.trim()).filter(Boolean); path = raw.map((t) => { const q = t.split(',').map((x) => Number(x.trim())); if (q.length !== 2 || q.some((x) => !Number.isFinite(x) || Math.abs(x) > 100000)) throw new Error(`Path point "${t}" is not two numbers u,w.`); return { u: q[0], w: q[1] }; }); if (!path.length || path.length > 50) throw new Error('Give 1 to 50 path points.'); if (path[0].u !== 0 || !(path[0].w > 0)) throw new Error('The first path point must be u = 0 and w > 0 (the path starts along the sketch normal).'); }
    if (dlgKind === 'loft') { const sl = document.getElementById('lfs2') as HTMLSelectElement | null; const i2 = sl ? parseInt(sl.value, 10) : NaN; const src2 = Number.isInteger(i2) ? features[i2] : null; if (!src2) throw new Error('Loft: pick section 2 (an earlier sketch on the same plane at a different offset).'); dz = (src2.off ?? 0) - curOff; if (!(Math.abs(dz) > 1e-9)) throw new Error('Loft: the two sections must be at different offsets.'); s2 = clone(src2.sketch); }
    const op = dlgKind === 'coil' ? 'new' : dlgOp; const dir = dlgKind === 'extrude' ? dlgDir : 'normal';
    const rxSel = document.getElementById('raxsel') as HTMLSelectElement | null; const rx = dlgKind === 'revolve' && rxSel ? parseInt(rxSel.value, 10) : -1;
    const geo = dlgKind === 'revolve' && rx >= 0 ? new THREE.BufferGeometry() : buildGeometry(dlgKind === 'revolve' ? 'revolve' : 'extrude', pending, dlgKind === 'sweep' || dlgKind === 'loft' || dlgKind === 'coil' ? 1 : depth || 1, dir, curPlane, curOrient, curOff, depth2); const f: Feature = { kind: dlgKind, depth: dlgKind === 'loft' ? dz : dlgKind === 'sweep' ? 1 : depth || 1, ...(path ? { path } : {}), ...(s2 ? { s2 } : {}), ...(dlgKind === 'coil' ? { pitch } : {}), ...(dlgKind === 'revolve' && rAng !== 360 ? { rang: rAng } : {}), ...(dlgKind === 'revolve' && Number.isInteger(rx) && rx >= 0 ? { rax: rx } : {}), ...(dlgKind === 'extrude' && dlgDir === 'asym' ? { depth2 } : {}), ...(dlgKind === 'extrude' && dlgDir === 'to' && toVal != null ? { to: toVal } : {}), ...(dlgKind === 'extrude' && dlgOp === 'cut' && dlgDir !== 'asym' && (document.getElementById('thru') as HTMLInputElement | null)?.checked ? { thru: true } : {}), ...(taper ? { taper } : {}), sketch: clone(pending), geo, op, dir, ...(curPlane !== 'XY' ? { plane: curPlane } : {}), ...(curOrient.r || curOrient.f ? { orient: { ...curOrient } } : {}), ...(curOff ? { off: curOff } : {}), ...(curOnFace ? { onFace: true } : {}), ...(pendingSrc ? { src: pendingSrc } : {}) };
    const next = editing !== null ? features.map((o, i) => (i === editing ? f : o)) : [...features, f];
    if (!needsKernel(next)) {
      const nb = bbox(f.kind, geo).expandByScalar(-1e-6);
      const hit = features.findIndex((o, i) => i !== editing && bbox(o.kind, o.geo).intersectsBox(nb));
      if (hit >= 0) { geo.dispose(); throw new Error(`Overlaps ${features[hit].kind === 'extrude' ? 'Extrusion' : 'Revolution'}${hit + 1}. Choose Join, Cut or Intersect in the Extrude dialog, or place separate bodies apart.`); }
    }
    const old = editing !== null ? features[editing] : null; const ed = editing;
    if (!(await applyFeatures(next))) { geo.dispose(); return; }
    old?.geo.dispose(); tagShare(features, ed, pending, old); sel = ed !== null ? ed : features.length - 1; editing = null;
    pending = null; pendingSrc = null; $('dlg').classList.remove('show'); dlgKind = null; rebuild(); setView('home'); tree(); refreshButtons();
    const vol = shown ? shownVol() : volume(f.geo);
    msg(`${features.length} feature(s). ${shown ? 'Total volume' : 'Volume of last'}: ${vol.toFixed(1)} mm³${op !== 'new' ? ` (${op})` : ''}${shown ? ' (exact from the kernel)' : ' (approximate: from the display mesh)'}`);
    if (!shown) { const sig = sigOf(features); void exactVolumeOf(features).then((e) => { if (e && sig === sigOf(features)) msg(`Exact volume: ${e.vol.toFixed(2)} mm³ (measured by the geometry kernel on the solid).`); }); }
    if (mobile()) $('browser').classList.remove('open');
  } catch (err) { msg((err as Error).message); }
};
$('dok').onclick = () => runWithPick({ getPending: () => pending, setPending: (e) => { pending = e; }, getSrc: () => pendingSrc, setSrc: (x) => { pendingSrc = x as SketchSrc | null; }, getEditing: () => editing, msg, after: () => { rebuild(); tree(); refreshButtons(); } }, dokRun);
let modKind: 'fillet' | 'chamfer' | 'shell' | 'draft' | 'split' | 'combine' | 'pattern' | 'mirror' | 'thicken' | 'rib' | 'direct' | 'thread' | null = null; let modEdit: number | null = null;
function holePoints(): { x: number; y: number; f: number }[] {
  const out: { x: number; y: number; f: number }[] = [];
  features.forEach((f, i) => { if (f.kind === 'hole' || f.off || (f.plane && f.plane !== 'XY') || (f.orient && ((f.orient.r ?? 0) !== 0 || f.orient.f))) return; const ents = (f.src?.ents ?? f.sketch) as any[]; ents.forEach((e) => { if (e && e.t === 'point' && e.p) out.push({ x: e.p.x, y: e.p.y, f: i + 1 }); }); });
  return out;
}
function fillHolePts() {
  const sel = document.getElementById('hpt') as HTMLSelectElement | null; if (!sel) return;
  const pts = holePoints(); sel.innerHTML = '';
  const o0 = document.createElement('option'); o0.value = ''; o0.textContent = pts.length ? 'Typed X / Y' : 'Typed X / Y (no sketch points on the XY plane)'; sel.append(o0);
  pts.forEach((q, k) => { const o = document.createElement('option'); o.value = String(k); o.textContent = `Center point (${q.x}, ${q.y}) from Feature ${q.f}`; sel.append(o); });
  sel.onchange = () => { if (sel.value === '') return; const q = pts[+sel.value]; ($('hx') as HTMLInputElement).value = String(q.x); ($('hy') as HTMLInputElement).value = String(q.y); $('mdlgmsg').textContent = `Hole centre taken from the sketch point at (${q.x}, ${q.y}). A COPY of the position: it does not follow the point if the sketch is edited. Only XY-plane sketches are listed.`; };
}
const holeUI = (on: boolean) => document.querySelectorAll<HTMLElement>('#mdlg .holeonly').forEach((e) => (e.style.display = on ? '' : 'none'));
function holeRows() { const ty = ($('htyp') as HTMLSelectElement).value; const pt = ($('hpattyp') as HTMLSelectElement).value; ($('hpatrow') as HTMLElement).style.display = pt === 'circ' ? 'none' : ''; ($('hcpatrow') as HTMLElement).style.display = pt === 'circ' ? '' : 'none'; ($('hd2row') as HTMLElement).style.display = ty === 'cbore' || ty === 'csink' ? '' : 'none'; ($('hdep2row') as HTMLElement).style.display = ty === 'cbore' ? '' : 'none'; ($('hangrow') as HTMLElement).style.display = ty === 'csink' ? '' : 'none'; ($('hpitchrow') as HTMLElement).style.display = ty === 'threaded' ? '' : 'none'; ($('hsizerow') as HTMLElement).style.display = ty === 'threaded' ? '' : 'none'; }
function openHole() {
  if (!features.length) { msg('Create a solid first.'); return; }
  modKind = 'hole' as never; $('mdlgt').textContent = 'Hole'; holeUI(true); ($('mdlg').querySelector('.notholeonly') as HTMLElement).style.display = 'none';
  $('mlabel').textContent = 'Depth (mm, 0 = through all)'; ($('msize') as HTMLInputElement).value = '0'; ($('msize') as HTMLInputElement).min = '0'; ($('hpcn') as HTMLInputElement).value = '1'; ($('hpcn2') as HTMLInputElement).value = '1'; ($('hpsp') as HTMLInputElement).value = '20'; ($('hpsp2') as HTMLInputElement).value = '0'; ($('hpattyp') as HTMLSelectElement).value = 'rect'; ($('hpcnc') as HTMLInputElement).value = '4'; ($('hpang') as HTMLInputElement).value = '360'; ($('hsize') as HTMLSelectElement).value = '';
  holeRows();
  fillHolePts();
  $('mdlgmsg').textContent = 'Drilled from the top of the solid, along -Z. Position is on the sketch plane (mm), or click a face in the 3D view to put the centre there.'; $('mdlg').classList.add('show');
  edgePickOn = true; edgePick = []; facePts = []; pickCount(0);
}
$('hol').onclick = openHole;
function patternRows() { const rect = ($('ptyp') as HTMLSelectElement).value !== 'circ'; for (const id of ['pcn', 'pcn2', 'psp', 'psp2']) ($(id) as HTMLInputElement).parentElement!.style.display = rect ? '' : 'none'; for (const id of ['pcnc', 'pang']) ($(id) as HTMLInputElement).parentElement!.style.display = rect ? 'none' : ''; }
function openMod(k: 'fillet' | 'chamfer' | 'shell' | 'draft' | 'split' | 'combine' | 'pattern' | 'mirror' | 'thicken' | 'rib' | 'direct' | 'thread') {
  if (!features.length && k !== 'thread') { msg('Create a solid first.'); return; }
  holeUI(false); ($('mdlg').querySelector('.notholeonly') as HTMLElement).style.display = k === 'draft' || k === 'split' || k === 'combine' || k === 'pattern' || k === 'mirror' || k === 'thicken' || k === 'rib' || k === 'direct' || k === 'thread' ? 'none' : '';
  document.querySelectorAll<HTMLElement>('#mdlg .mirroronly').forEach((e) => (e.style.display = k === 'mirror' ? '' : 'none'));
  document.querySelectorAll<HTMLElement>('#mdlg .ribonly').forEach((e) => (e.style.display = k === 'rib' ? '' : 'none'));
  document.querySelectorAll<HTMLElement>('#mdlg .patternonly').forEach((e) => (e.style.display = k === 'pattern' ? '' : 'none'));
  if (k === 'pattern') patternRows();
  document.querySelectorAll<HTMLElement>('#mdlg .combineonly').forEach((e) => (e.style.display = k === 'combine' ? '' : 'none'));
  ($('msizerow') as HTMLElement).style.display = k === 'combine' || k === 'pattern' || k === 'direct' ? 'none' : '';
  document.querySelectorAll<HTMLElement>('#mdlg .directonly').forEach((e) => (e.style.display = k === 'direct' ? '' : 'none'));
  document.querySelectorAll<HTMLElement>('#mdlg .threadonly').forEach((e) => (e.style.display = k === 'thread' ? '' : 'none'));
  document.querySelectorAll<HTMLElement>('#mdlg .splitonly').forEach((e) => (e.style.display = k === 'split' ? '' : 'none'));
  document.querySelectorAll<HTMLElement>('#mdlg .draftonly').forEach((e) => (e.style.display = k === 'draft' ? '' : 'none'));
  ($('msize') as HTMLInputElement).min = k === 'draft' ? '-50' : k === 'split' || k === 'mirror' || k === 'thicken' ? '-10000' : '0.01';
  if (($('msize') as HTMLInputElement).value === '0' && k !== 'split' && k !== 'mirror') ($('msize') as HTMLInputElement).value = k === 'draft' ? '5' : '2';
  if (k === 'split' || k === 'mirror') ($('msize') as HTMLInputElement).value = '0';
  modKind = k; $('mdlgt').textContent = k[0].toUpperCase() + k.slice(1);
  edgePick = []; facePts = []; edgePickOn = k === 'fillet' || k === 'chamfer' || k === 'shell' || k === 'draft'; pickCount(0);
  document.querySelectorAll<HTMLElement>('#mdlg .pickonly').forEach((e) => (e.style.display = edgePickOn ? '' : 'none'));
  $('mlabel').textContent = k === 'thread' ? 'Length (mm)' : k === 'combine' ? 'Body numbers' : k === 'pattern' ? 'Pattern' : k === 'fillet' ? 'Radius (mm)' : k === 'chamfer' ? 'Distance (mm)' : k === 'draft' ? 'Angle (°, positive leans the walls inward toward the top)' : k === 'split' || k === 'mirror' ? 'Offset of the plane (mm, along the normal)' : k === 'thicken' ? 'Distance (mm, positive grows and rounds the corners, negative shrinks)' : k === 'rib' ? 'Height (mm, up from the sketch plane)' : 'Wall thickness (mm)';
  $('mdlgmsg').textContent = k === 'shell' ? 'Hollows every solid inward. Edges choice picks which face is left open.' : k === 'draft' ? 'Tilts the side faces by this angle. The bottom face of each solid stays where it is (neutral plane), so a positive angle leans the walls inward toward the top and a negative one outward. Faces: All flat side faces tilts every one; Picked faces tilts only the faces you click in the 3D view. Curved side faces are left alone; the kernel fails above 50°.' : k === 'split' ? 'Cuts every solid with a world work plane at this offset and keeps one side; the other side is discarded. XY is the Z = offset plane (normal +Z), XZ is Y = -offset (normal -Y), YZ is X = offset (normal +X). The offset must fall inside the part.' : k === 'combine' ? 'Combines two separate solids into one. Join fuses them (they must touch or overlap), Subtract removes the tool body from the target body, Intersect keeps only the shared part. Body numbers count the solids in the tree under Solid Bodies.' : k === 'rib' ? 'Builds a thin wall along one straight line of the finished sketch: the line is the wall centreline, the width is measured across it in the sketch plane, and the wall rises from the sketch plane by the height. The wall must touch the part so it fuses with it.' : k === 'thicken' ? 'Offsets every face of every solid by this distance. A positive distance grows the body and rounds its corners; a negative one shrinks it and keeps the corners sharp. The distance must leave some solid behind.' : k === 'mirror' ? 'Reflects every solid across a world work plane and adds the mirrored copy as a separate solid. XY is the Z = offset plane, XZ is Y = -offset, YZ is X = offset. Tick Keep the original to keep both; untick it to keep only the copy.' : k === 'pattern' ? 'Repeats every solid. Rectangular: copies along X and along Y with the given spacing. Circular: copies around the vertical axis through the origin, spread evenly over the total angle. The copies are separate solids, not joined to the original.' : k === 'thread' ? 'A real modeled thread on the circle of the finished sketch: its diameter is the thread diameter. New Solid makes a threaded shaft, Join threads it onto the part it touches, Cut makes a threaded hole in the part.' : k === 'direct' ? 'Moves every solid by the typed X, Y and Z distance. The shape itself is unchanged: same volume and same faces, only a new position. Rotation and moving a single face are not built yet.' : 'Applies to every solid. Edges choice picks which edges.';
  $('mdlg').classList.add('show');
}
$('fil').onclick = () => openMod('fillet'); $('cha').onclick = () => openMod('chamfer'); $('she').onclick = () => openMod('shell'); $('dra').onclick = () => openMod('draft'); $('spl').onclick = () => openMod('split'); $('cmb').onclick = () => openMod('combine'); $('pat').onclick = () => openMod('pattern'); $('mir').onclick = () => openMod('mirror'); $('thk').onclick = () => openMod('thicken'); $('dir').onclick = () => openMod('direct'); { const tb = document.getElementById('thr'); if (tb) tb.onclick = () => { const src = modEdit !== null ? features[modEdit].sketch : pending; if (!src || !src.some((e) => e.t === 'circle')) { msg('Thread: finish a sketch with one circle first (its diameter is the thread diameter).'); return; } openMod('thread'); }; }
{ const rb = document.getElementById('rib'); if (rb) rb.onclick = () => { if (!pending) { msg('Rib: finish a sketch with one straight line first.'); return; } openMod('rib'); }; } $('htyp').onchange = () => holeRows(); $('hpattyp').onchange = () => holeRows();
/** Standard metric coarse threads: nominal diameter and pitch, used to fill the hole diameter and the pitch. */
const THREADS: { n: string; d: number; p: number }[] = [{ n: 'M3', d: 3, p: 0.5 }, { n: 'M4', d: 4, p: 0.7 }, { n: 'M5', d: 5, p: 0.8 }, { n: 'M6', d: 6, p: 1.0 }, { n: 'M8', d: 8, p: 1.25 }, { n: 'M10', d: 10, p: 1.5 }, { n: 'M12', d: 12, p: 1.75 }];
$('hsize').onchange = () => {
  const t = THREADS.find((x) => x.n === ($('hsize') as HTMLSelectElement).value);
  if (!t) { $('mdlgmsg').textContent = 'Custom thread: type the diameter and the pitch yourself.'; return; }
  ($('hd') as HTMLInputElement).value = String(t.d); ($('hpitch') as HTMLInputElement).value = String(t.p);
  $('mdlgmsg').textContent = `${t.n}: nominal diameter ${t.d} mm with a ${t.p} mm pitch. This models the thread at the nominal diameter; the tap drill size is not modelled.`;
}; $('ptyp').onchange = () => patternRows();
$('mcancel').onclick = () => { $('mdlg').classList.remove('show'); modKind = null; modEdit = null; edgePickOn = false; edgePick = []; facePts = []; hlHide(); };
{ const pc = document.getElementById('pickclear'); if (pc) pc.onclick = () => { edgePick = []; facePts = []; pickCount(0); msg('Picked edges cleared. Click edges in the 3D view to pick them again.'); }; }
function editMod(i: number) {
  const f = features[i];
  if (f.kind === 'hole') { openHole(); const c = f.sketch[0] as Extract<Entity, { t: 'circle' }>; ($('hx') as HTMLInputElement).value = String(c.c.x); ($('hy') as HTMLInputElement).value = String(c.c.y); ($('hd') as HTMLInputElement).value = String(c.r * 2); ($('msize') as HTMLInputElement).value = String(f.depth); ($('htyp') as HTMLSelectElement).value = f.htype ?? 'simple'; ($('hd2') as HTMLInputElement).value = String(f.hd2 ?? 20); ($('hdep2') as HTMLInputElement).value = String(f.hdep2 ?? 3); ($('hang') as HTMLInputElement).value = String(f.hang ?? 90); ($('hpcn') as HTMLInputElement).value = String(f.pcn ?? 1); ($('hpcn2') as HTMLInputElement).value = String(f.pcn2 ?? 1); ($('hpsp') as HTMLInputElement).value = String(f.psp ?? 20); ($('hpsp2') as HTMLInputElement).value = String(f.psp2 ?? 0); ($('hpattyp') as HTMLSelectElement).value = f.pat === 'circ' ? 'circ' : 'rect'; ($('hpcnc') as HTMLInputElement).value = String(f.pat === 'circ' ? (f.pcn ?? 4) : 4); ($('hpang') as HTMLInputElement).value = String(f.pat === 'circ' ? (f.pang ?? 360) : 360); { const d = (f.sketch[0] as any)?.r ? (f.sketch[0] as any).r * 2 : 0; const t = THREADS.find((x) => Math.abs(x.d - d) < 1e-9 && Math.abs(x.p - (f.pitch ?? 0)) < 1e-9); ($('hsize') as HTMLSelectElement).value = t ? t.n : ''; } holeRows(); }
  else if (f.kind === 'pattern') { openMod('pattern'); ($('ptyp') as HTMLSelectElement).value = f.pat ?? 'rect'; ($('pcn') as HTMLInputElement).value = String(f.pcn ?? 3); ($('pcn2') as HTMLInputElement).value = String(f.pcn2 ?? 1); ($('psp') as HTMLInputElement).value = String(f.psp ?? 50); ($('psp2') as HTMLInputElement).value = String(f.psp2 ?? 0); ($('pcnc') as HTMLInputElement).value = String(f.pcn ?? 4); ($('pang') as HTMLInputElement).value = String(f.pang ?? 360); patternRows(); }
  else if (f.kind === 'rib') { openMod('rib'); ($('msize') as HTMLInputElement).value = String(f.depth); ($('rwid') as HTMLInputElement).value = String(f.rw ?? 4); }
  else if (f.kind === 'thicken') { openMod('thicken'); ($('msize') as HTMLInputElement).value = String(f.depth); }
  else if (f.kind === 'thread') { openMod('thread'); ($('msize') as HTMLInputElement).value = String(f.depth); ($('tpitch') as HTMLInputElement).value = String(f.pitch ?? 2); ($('topt') as HTMLSelectElement).value = f.op ?? 'new'; }
  else if (f.kind === 'direct') { openMod('direct'); const mv = f.mv ?? [0, 0, 0]; ($('dirmx') as HTMLInputElement).value = String(mv[0]); ($('dirmy') as HTMLInputElement).value = String(mv[1]); ($('dirmz') as HTMLInputElement).value = String(mv[2]); }
  else if (f.kind === 'mirror') { openMod('mirror'); ($('mrmplane') as HTMLSelectElement).value = f.plane ?? 'XY'; ($('msize') as HTMLInputElement).value = String(f.off ?? 0); ($('mkeep') as HTMLInputElement).checked = f.keep !== false; }
  else if (f.kind === 'combine') { openMod('combine'); ($('mcop') as HTMLSelectElement).value = f.op ?? 'join'; ($('mtb') as HTMLInputElement).value = String(f.tgt ?? 1); ($('mwb') as HTMLInputElement).value = String(f.tool ?? 2); }
  else if (f.kind === 'split') { openMod('split'); ($('msize') as HTMLInputElement).value = String(f.off ?? 0); ($('mplane') as HTMLSelectElement).value = f.plane ?? 'XY'; ($('mside') as HTMLSelectElement).value = f.side ?? 'low'; }
  else { openMod(f.kind as 'fillet' | 'chamfer' | 'shell' | 'draft'); ($('msize') as HTMLInputElement).value = String(f.depth); if (f.kind === 'draft') ($('dfaces') as HTMLSelectElement).value = f.edges === 'picked' ? 'picked' : 'all'; else ($('medges') as HTMLSelectElement).value = f.edges ?? 'all'; edgePick = Array.isArray(f.epick) ? f.epick.map((p) => [...p]) : []; facePts = Array.isArray(f.fpick) ? f.fpick.map((p) => [...p]) : []; pickCount(f.kind === 'shell' ? facePts.length : edgePick.length); }
  modEdit = i; msg(`Editing ${f.kind} ${i + 1}: change the values and press OK. Cancel keeps it as it was.`);
}
/** How thick the part is along Z, from the built features. Hole sketches are on XY, so this is the through-all depth. */
function partZExtent(): number {
  let lo = Infinity, hi = -Infinity;
  for (const f of features) { const g = f.geo; if (!g || !g.attributes.position) continue; g.computeBoundingBox(); const bb = g.boundingBox; if (!bb) continue; lo = Math.min(lo, bb.min.z); hi = Math.max(hi, bb.max.z); }
  return isFinite(lo) ? hi - lo : 0;
}
$('mok').onclick = async () => {
  if (!modKind) return;
  if ((modKind as string) === 'hole') {
    const hx = parseFloat(($('hx') as HTMLInputElement).value), hy = parseFloat(($('hy') as HTMLInputElement).value), hd = parseFloat(($('hd') as HTMLInputElement).value);
    let dp = parseFloat(($('msize') as HTMLInputElement).value);
    if (!(hd > 0) || !(dp >= 0) || !isFinite(hx) || !isFinite(hy)) { msg('Hole: diameter must be greater than 0, depth 0 or more, X/Y numbers.'); return; }
    const hty = ($('htyp') as HTMLSelectElement).value as 'simple' | 'cbore' | 'csink' | 'threaded';
    const hd2v = parseFloat(($('hd2') as HTMLInputElement).value), hdv2 = parseFloat(($('hdep2') as HTMLInputElement).value), hng = parseFloat(($('hang') as HTMLInputElement).value);
    const hpv = parseFloat(($('hpitch') as HTMLInputElement).value);
    if ((hty === 'cbore' || hty === 'csink') && !(hd2v > hd)) { msg('Hole: the head diameter must be larger than the hole diameter.'); return; }
    if (hty === 'threaded') { if (!(hpv >= 0.2)) { msg('Threaded hole: the pitch must be 0.2 mm or more.'); return; } const thk = dp > 0 ? dp : partZExtent(); if (!(thk > 0)) { msg('Threaded hole: through-all needs an existing solid to measure the thickness of. Make a part first, or type the depth.'); return; } if (hpv > thk / 2) { msg('Threaded hole: the pitch must be at most half the depth, so at least two turns fit.'); return; } }
    if (hty === 'cbore' && !(hdv2 > 0)) { msg('Hole: the head depth must be greater than 0.'); return; }
    if (hty === 'csink' && (!(hng > 10) || hng >= 180)) { msg('Hole: the countersink angle must be between 10 and 180 degrees.'); return; }
    const hpt = ($('hpattyp') as HTMLSelectElement).value;
    let hpat: Partial<Feature> = {};
    if (hpt === 'circ') {
      const hpc = parseInt(($('hpcnc') as HTMLInputElement).value, 10), hpa = parseFloat(($('hpang') as HTMLInputElement).value);
      if (!Number.isInteger(hpc) || hpc < 2 || hpc > 50) { msg('Hole pattern: the circular count must be a whole number from 2 to 50.'); return; }
      if (!isFinite(hpa) || hpa <= 0 || hpa > 360) { msg('Hole pattern: the total angle must be more than 0 and at most 360 degrees.'); return; }
      hpat = { pat: 'circ', pcn: hpc, pang: hpa };
    } else {
      const hpcn = parseInt(($('hpcn') as HTMLInputElement).value, 10), hpcn2 = parseInt(($('hpcn2') as HTMLInputElement).value, 10);
      const hpsp = parseFloat(($('hpsp') as HTMLInputElement).value), hpsp2 = parseFloat(($('hpsp2') as HTMLInputElement).value);
      if (!Number.isInteger(hpcn) || hpcn < 1 || hpcn > 50 || !Number.isInteger(hpcn2) || hpcn2 < 1 || hpcn2 > 50) { msg('Hole pattern: the copies must be whole numbers from 1 to 50.'); return; }
      if (!isFinite(hpsp) || !isFinite(hpsp2)) { msg('Hole pattern: the spacing must be a number.'); return; }
      if ((hpcn > 1 || hpcn2 > 1) && hpsp === 0 && hpsp2 === 0) { msg('Hole pattern: with more than one copy, at least one spacing must not be 0.'); return; }
      if (hpcn > 1 || hpcn2 > 1) hpat = { pat: 'rect', pcn: hpcn, pcn2: hpcn2, psp: hpsp, psp2: hpsp2 };
    }
    const pp = partPlane();
    const hf: Feature = { kind: 'hole', depth: dp, sketch: [{ t: 'circle', c: { x: hx, y: hy }, r: hd / 2 }], geo: new THREE.BufferGeometry(), ...(pp.plane !== 'XY' ? { hplane: pp.plane, plane: pp.plane } : {}), ...(pp.off ? { off: pp.off } : {}), ...(hty !== 'simple' ? { htype: hty } : {}), ...(hty === 'cbore' || hty === 'csink' ? { hd2: hd2v } : {}), ...(hty === 'cbore' ? { hdep2: hdv2 } : {}), ...(hty === 'csink' ? { hang: hng } : {}), ...(hty === 'threaded' ? { pitch: hpv } : {}), ...hpat };
    const hl = modEdit !== null ? features.map((x, k) => (k === modEdit ? hf : x)) : [...features, hf]; const hsel = modEdit ?? hl.length - 1;
    if (!(await applyFeatures(hl))) return;
    sel = hsel; modEdit = null; $('mdlg').classList.remove('show'); modKind = null; edgePickOn = false; edgePick = []; facePts = []; hlHide(); rebuild(); tree(); refreshButtons();
    msg(`Hole applied. Total volume: ${shownVol().toFixed(1)} mm³`); return;
  }
  if (modKind === 'rib') {
    const rh = parseFloat(($('msize') as HTMLInputElement).value), rw = parseFloat(($('rwid') as HTMLInputElement).value);
    if (!isFinite(rh) || !(rh > 0)) { msg('Rib: the height must be greater than 0.'); return; }
    if (!isFinite(rw) || !(rw > 0)) { msg('Rib: the wall width must be greater than 0.'); return; }
    const srcSketch = modEdit !== null ? features[modEdit].sketch : (pending ?? []);
    const rf: Feature = { kind: 'rib', depth: rh, sketch: srcSketch, geo: new THREE.BufferGeometry(), rw };
    const rl2 = modEdit !== null ? features.map((x, k) => (k === modEdit ? rf : x)) : [...features, rf]; const rsel = modEdit ?? rl2.length - 1;
    if (!(await applyFeatures(rl2))) return;
    sel = rsel; modEdit = null; $('mdlg').classList.remove('show'); modKind = null; pending = null; pendingSrc = null; rebuild(); tree(); refreshButtons();
    msg(`Rib applied. Total volume: ${shownVol().toFixed(1)} mm³`); return;
  }
  if (modKind === 'thread') {
    const len = parseFloat(($('msize') as HTMLInputElement).value), pit = parseFloat(($('tpitch') as HTMLInputElement).value);
    const top = (($('topt') as HTMLSelectElement).value) as 'new' | 'join' | 'cut';
    if (!isFinite(len) || !(len > 0)) { msg('Thread: the length must be greater than 0.'); return; }
    if (!isFinite(pit) || !(pit >= 0.2)) { msg('Thread: the pitch must be 0.2 mm or more.'); return; }
    if (pit > len / 2) { msg('Thread: the pitch must be at most half the length, so at least two turns fit.'); return; }
    const srcSketch = modEdit !== null ? features[modEdit].sketch : (pending ?? []);
    if (!srcSketch.some((e) => e.t === 'circle')) { msg('Thread: the sketch needs one circle.'); return; }
    const tf2: Feature = { kind: 'thread', depth: len, sketch: srcSketch, geo: new THREE.BufferGeometry(), pitch: pit, ...(top !== 'new' ? { op: top } : {}) };
    const tl3 = modEdit !== null ? features.map((x, k) => (k === modEdit ? tf2 : x)) : [...features, tf2]; const tsel2 = modEdit ?? tl3.length - 1;
    if (!(await applyFeatures(tl3))) return;
    sel = tsel2; modEdit = null; $('mdlg').classList.remove('show'); modKind = null; pending = null; pendingSrc = null; rebuild(); tree(); refreshButtons();
    msg(`Thread applied. Total volume: ${shownVol().toFixed(1)} mm³`); return;
  }
  if (modKind === 'direct') {
    const dx = parseFloat(($('dirmx') as HTMLInputElement).value) || 0, dy = parseFloat(($('dirmy') as HTMLInputElement).value) || 0, dz = parseFloat(($('dirmz') as HTMLInputElement).value) || 0;
    if (![dx, dy, dz].every((v) => isFinite(v))) { msg('Direct: the move must be three numbers (X, Y, Z in mm).'); return; }
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9 && Math.abs(dz) < 1e-9) { msg('Direct: the move is 0, 0, 0, so nothing would change.'); return; }
    if ([dx, dy, dz].some((v) => Math.abs(v) > 100000)) { msg('Direct: each move must be between -100000 and 100000 mm.'); return; }
    const df: Feature = { kind: 'direct', depth: 0, sketch: [], geo: new THREE.BufferGeometry(), mv: [dx, dy, dz] };
    const dl2 = modEdit !== null ? features.map((x, k) => (k === modEdit ? df : x)) : [...features, df]; const dsel = modEdit ?? dl2.length - 1;
    if (!(await applyFeatures(dl2))) return;
    sel = dsel; modEdit = null; $('mdlg').classList.remove('show'); modKind = null; rebuild(); tree(); refreshButtons();
    msg(`Direct applied: moved ${dx}, ${dy}, ${dz} mm. Total volume: ${shownVol().toFixed(1)} mm³`); return;
  }
  if (modKind === 'thicken') {
    const td = parseFloat(($('msize') as HTMLInputElement).value);
    if (!isFinite(td) || Math.abs(td) < 1e-6) { msg('Thicken/Offset: the distance must be a number other than 0.'); return; }
    if (Math.abs(td) > 10000) { msg('Thicken/Offset: the distance must be between -10000 and 10000 mm.'); return; }
    const tf: Feature = { kind: 'thicken', depth: td, sketch: [], geo: new THREE.BufferGeometry() };
    const tl2 = modEdit !== null ? features.map((x, k) => (k === modEdit ? tf : x)) : [...features, tf]; const tsel = modEdit ?? tl2.length - 1;
    if (!(await applyFeatures(tl2))) return;
    sel = tsel; modEdit = null; $('mdlg').classList.remove('show'); modKind = null; rebuild(); tree(); refreshButtons();
    msg(`Thicken/Offset applied. Total volume: ${shownVol().toFixed(1)} mm³`); return;
  }
  if (modKind === 'mirror') {
    const mp = ($('mrmplane') as HTMLSelectElement).value as 'XY' | 'XZ' | 'YZ';
    const mo = parseFloat(($('msize') as HTMLInputElement).value) || 0;
    if (!isFinite(mo) || Math.abs(mo) > 10000) { msg('Mirror: the plane offset must be a number between -10000 and 10000 mm.'); return; }
    const mkeep = ($('mkeep') as HTMLInputElement).checked;
    const mf: Feature = { kind: 'mirror', depth: 0, sketch: [], geo: new THREE.BufferGeometry(), plane: mp, ...(mo ? { off: mo } : {}), ...(mkeep ? {} : { keep: false }) };
    const ml2 = modEdit !== null ? features.map((x, k) => (k === modEdit ? mf : x)) : [...features, mf]; const msel2 = modEdit ?? ml2.length - 1;
    if (!(await applyFeatures(ml2))) return;
    sel = msel2; modEdit = null; $('mdlg').classList.remove('show'); modKind = null; rebuild(); tree(); refreshButtons();
    msg(`Mirror applied. Total volume: ${shownVol().toFixed(1)} mm³`); return;
  }
  if (modKind === 'combine') {
    const cop = ($('mcop') as HTMLSelectElement).value as 'join' | 'cut' | 'intersect';
    const tgt = parseInt(($('mtb') as HTMLInputElement).value, 10), tool = parseInt(($('mwb') as HTMLInputElement).value, 10);
    if (!Number.isInteger(tgt) || !Number.isInteger(tool) || tgt < 1 || tool < 1) { msg('Combine: the body numbers must be whole numbers from 1 up.'); return; }
    if (tgt === tool) { msg('Combine: the target body and the tool body must be different.'); return; }
    const cf: Feature = { kind: 'combine', depth: 0, sketch: [], geo: new THREE.BufferGeometry(), op: cop, tgt, tool };
    const cl2 = modEdit !== null ? features.map((x, k) => (k === modEdit ? cf : x)) : [...features, cf]; const csel = modEdit ?? cl2.length - 1;
    if (!(await applyFeatures(cl2))) return;
    sel = csel; modEdit = null; $('mdlg').classList.remove('show'); modKind = null; rebuild(); tree(); refreshButtons();
    msg(`Combine applied. Total volume: ${shownVol().toFixed(1)} mm³`); return;
  }
  if (modKind === 'pattern') {
    const typ = ($('ptyp') as HTMLSelectElement).value as 'rect' | 'circ';
    const iv = (id: string) => parseInt(($(id) as HTMLInputElement).value, 10), fv = (id: string) => parseFloat(($(id) as HTMLInputElement).value);
    const pf: Feature = typ === 'rect'
      ? { kind: 'pattern', depth: 0, sketch: [], geo: new THREE.BufferGeometry(), pat: 'rect', pcn: iv('pcn'), pcn2: iv('pcn2'), psp: fv('psp'), psp2: fv('psp2') }
      : { kind: 'pattern', depth: 0, sketch: [], geo: new THREE.BufferGeometry(), pat: 'circ', pcn: iv('pcnc'), pang: fv('pang') };
    const pl2 = modEdit !== null ? features.map((x, k) => (k === modEdit ? pf : x)) : [...features, pf]; const psel = modEdit ?? pl2.length - 1;
    if (!(await applyFeatures(pl2))) return;
    sel = psel; modEdit = null; $('mdlg').classList.remove('show'); modKind = null; rebuild(); tree(); refreshButtons();
    msg(`Pattern applied. Total volume: ${shownVol().toFixed(1)} mm³`); return;
  }
  const size = parseFloat(($('msize') as HTMLInputElement).value); const edges = ($('medges') as HTMLSelectElement).value as Feature['edges'];
  const isFilCha = modKind === 'fillet' || modKind === 'chamfer';
  if (isFilCha && edges === 'picked' && !edgePick.length) { msg(`${modKind === 'fillet' ? 'Fillet' : 'Chamfer'}: click the edges you want in the 3D view first, or choose another Edges option.`); return; }
  if (modKind === 'shell' && edges === 'picked' && !facePts.length) { msg('Shell: click the face that stays open in the 3D view first, or choose another Edges option.'); return; }
  if (modKind === 'draft' && dfacesVal() === 'picked' && !facePts.length) { msg('Draft: click the side face you want to tilt in the 3D view first, or choose All flat side faces.'); return; }
  if (modKind === 'draft') { if (!isFinite(size) || Math.abs(size) < 0.01 || Math.abs(size) > 50) { msg('Draft: the angle must be between -50 and 50 degrees (and not 0).'); return; } }
  else if (modKind === 'split') { if (!isFinite(size) || Math.abs(size) > 10000) { msg('Split: the plane offset must be a number between -10000 and 10000 mm.'); return; } }
  else if (!(size > 0)) { msg('Size must be greater than 0'); return; }
  const splPlane = (($('mplane') as HTMLSelectElement).value) as 'XY' | 'XZ' | 'YZ';
  const splSide = (($('mside') as HTMLSelectElement).value) as 'low' | 'high';
  const f: Feature = modKind === 'split'
    ? { kind: 'split', depth: 0, sketch: [], geo: new THREE.BufferGeometry(), plane: splPlane, side: splSide, ...(size ? { off: size } : {}) }
    : { kind: modKind, depth: size, sketch: [], geo: new THREE.BufferGeometry(), ...(modKind === 'draft' ? (dfacesVal() === 'picked' ? { edges: 'picked', fpick: facePts.map((p) => [...p]) } : {}) : { edges, ...(isFilCha && edges === 'picked' ? { epick: edgePick.map((p) => [...p]) } : {}), ...(modKind === 'shell' && edges === 'picked' ? { fpick: facePts.map((p) => [...p]) } : {}) }) };
  const ml = modEdit !== null ? features.map((x, k) => (k === modEdit ? f : x)) : [...features, f]; const msel = modEdit ?? ml.length - 1;
  if (!(await applyFeatures(ml))) return;
  sel = msel; modEdit = null; $('mdlg').classList.remove('show'); const k = modKind; modKind = null; edgePickOn = false; edgePick = []; facePts = []; hlHide(); rebuild(); tree(); refreshButtons();
  msg(`${k[0].toUpperCase() + k.slice(1)} applied. Total volume: ${shownVol().toFixed(1)} mm³`);
};
$('supft').onclick = async () => {
  if (sel === null) return;
  const i = sel, on = !features[i].sup;
  const next = features.map((f, k) => (k === i ? { ...f, sup: on ? true : undefined } : f));
  if (!(await applyFeatures(next))) return;
  sel = i; rebuild(); tree(); refreshButtons();
  msg(`${featName(features[i])} ${i + 1} ${on ? 'suppressed: the part is rebuilt without it' : 'unsuppressed: it is built again'}.`);
};
$('delft').onclick = async () => { if (sel === null) return; const i = sel; const next = features.filter((_, k) => k !== i); if (!(await applyFeatures(next))) return; sel = null; rebuild(); tree(); refreshButtons(); msg(`Deleted feature ${i + 1}.`); };
$('undo').onclick = async () => {
  if (!features.length) { msg('Nothing to undo.'); return; }
  const last = features[features.length - 1];
  keepRedo = true; const okU = await applyFeatures(features.slice(0, -1)); keepRedo = false;
  if (!okU) return;
  undone.push(last); sel = null; rebuild(); tree(); refreshButtons();
  msg(`Undone: feature ${features.length + 1} was removed. Redo puts it back.`);
};
$('redo').onclick = async () => {
  if (!undone.length) { msg('Nothing to redo.'); return; }
  const f = undone[undone.length - 1];
  keepRedo = true; const okR = await applyFeatures([...features, f]); keepRedo = false;
  if (!okR) return;
  undone.pop(); sel = features.length - 1; rebuild(); tree(); refreshButtons();
  msg(`Redone: feature ${features.length} is back.`);
};
const num = (id: string) => parseFloat(($(id) as HTMLInputElement).value);
$('addnum').onclick = () => {
  const x = num('dx') || 0, y = num('dy') || 0, a = num('d1'), b = num('d2');
  if (tool === 'circle' && a > 0) sketch.push({ t: 'circle', c: { x, y }, r: a });
  else if (tool === 'rect' && a > 0 && b > 0) sketch.push({ t: 'rect', a: { x, y }, b: { x: x + a, y: y + b } });
  else { msg('Pick Rectangle (W, H) or Circle (R) and enter positive values in mm'); return; }
  draw(); props();
};
document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((b) => (b.onclick = () => { tool = b.dataset.tool as typeof tool; filPt = null; chmPt = null; chmStage = 0; regPts = null; conPick = null; symPick = []; ptPick = null; cirPick = null; polyPts = []; segPts = []; ctan3Pick = []; arctStart = null; dimTarget = null; $('dimbox').style.display = 'none'; refreshButtons(); draw(); }));
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => (b.onclick = () => setView(b.dataset.view!)));
$('bt').onclick = () => $('browser').classList.toggle('open');

// ---------- save / open / export ----------
/** The sketch being drawn right now, so Save and the autosave keep it. A new sketch is stored as the pending sketch; the edit of an existing Sketch feature is stored as an optional 'draft'. */
const liveSketch = () => { if (mode !== 'sketch' || !sketch.length) return null; let src: SketchSrc | null = null; try { src = snapshotSrc(); } catch { src = null; } return { ents: clone(sketch), src }; };
const serialize = () => { const live = liveSketch(); const liveNew = live && editing === null ? live : null; const draft = live && editing !== null ? { i: editing, sketch: live.ents, ...(live.src ? { src: live.src } : {}) } : null; const pend = liveNew ? liveNew.ents : pending; const pSrc = liveNew ? liveNew.src : pendingSrc; return withSkIds(serialize0(pend, pSrc, draft), features); };
const serialize0 = (pending: Entity[] | null, pendingSrc: SketchSrc | null, draft: { i: number; sketch: Entity[]; src?: SketchSrc } | null) => JSON.stringify({ version: 1, ...(showSketches ? {} : { hideSk: true }), features: features.map((f) => ({ kind: f.kind, depth: f.depth, sketch: f.sketch, ...(f.edges ? { edges: f.edges } : {}), ...(f.epick && f.epick.length ? { epick: f.epick } : {}), ...(f.fpick && f.fpick.length ? { fpick: f.fpick } : {}), ...(f.src ? { src: f.src } : {}), ...(f.op && f.op !== 'new' ? { op: f.op } : {}), ...(f.dir && f.dir !== 'normal' ? { dir: f.dir } : {}), ...(f.plane && (f.plane !== 'XY' || f.kind === 'split' || f.kind === 'mirror') ? { plane: f.plane } : {}), ...(f.orient && (f.orient.r || f.orient.f) ? { orient: f.orient } : {}), ...(f.off ? { off: f.off } : {}), ...(f.onFace ? { onFace: true } : {}), ...(f.kind === 'sweep' && f.path ? { path: f.path } : {}), ...(f.kind === 'loft' && f.s2 ? { s2: f.s2 } : {}), ...(f.depth2 ? { depth2: f.depth2 } : {}), ...(f.thru ? { thru: true } : {}), ...((f.kind === 'coil' || f.kind === 'thread' || (f.kind === 'hole' && f.htype === 'threaded')) && f.pitch ? { pitch: f.pitch } : {}), ...(f.taper ? { taper: f.taper } : {}), ...(f.side ? { side: f.side } : {}), ...(f.kind === 'combine' && f.tgt ? { tgt: f.tgt } : {}), ...(f.kind === 'combine' && f.tool ? { tool: f.tool } : {}), ...((f.kind === 'pattern' || f.kind === 'hole') && f.pat ? { pat: f.pat } : {}), ...((f.kind === 'pattern' || f.kind === 'hole') && f.pcn ? { pcn: f.pcn } : {}), ...((f.kind === 'pattern' || f.kind === 'hole') && f.pcn2 ? { pcn2: f.pcn2 } : {}), ...((f.kind === 'pattern' || f.kind === 'hole') && f.psp ? { psp: f.psp } : {}), ...((f.kind === 'pattern' || f.kind === 'hole') && f.psp2 ? { psp2: f.psp2 } : {}), ...((f.kind === 'pattern' || f.kind === 'hole') && f.pang ? { pang: f.pang } : {}), ...(f.kind === 'extrude' && f.dir === 'to' && f.to != null ? { to: f.to } : {}), ...(f.kind === 'rib' && f.rw ? { rw: f.rw } : {}), ...(f.kind === 'direct' && f.mv ? { mv: f.mv } : {}), ...(f.kind === 'mirror' && f.keep === false ? { keep: false } : {}), ...(f.kind === 'import' && f.step ? { step: f.step } : {}), ...(f.kind === 'import' && f.stlb ? { stlb: f.stlb, mesh: f.mesh, ...(f.mfmt ? { mfmt: f.mfmt } : {}) } : {}), ...(f.kind === 'import' && f.iname ? { iname: f.iname } : {}), ...(f.kind === 'hole' && f.htype && f.htype !== 'simple' ? { htype: f.htype, hd2: f.hd2 } : {}), ...(f.kind === 'hole' && f.htype === 'cbore' && f.hdep2 ? { hdep2: f.hdep2 } : {}), ...(f.kind === 'hole' && f.htype === 'csink' && f.hang ? { hang: f.hang } : {}), ...(f.kind === 'revolve' && f.rang && f.rang !== 360 ? { rang: f.rang } : {}), ...(f.kind === 'revolve' && typeof f.rax === 'number' && f.rax >= 0 ? { rax: f.rax } : {}), ...(f.sup ? { sup: true } : {}), ...(f.kind === 'hole' && f.hplane && f.hplane !== 'XY' ? { hplane: f.hplane } : {}) })), sketch: pending ?? [], ...(pending && curPlane !== 'XY' ? { pendingPlane: curPlane } : {}), ...(pending && (curOrient.r || curOrient.f) ? { pendingOrient: curOrient } : {}), ...(pending && curOff ? { pendingOff: curOff } : {}), ...(pending && pendingSrc ? { pendingSrc } : {}), ...(draft ? { draft } : {}), ...(matIdx ? { mat: matName() } : {}), ...(workPlanes.length ? { wps: workPlanes } : {}), ...(workAxes.length ? { wax: workAxes } : {}), ...(workPoints.length ? { wpt: workPoints } : {}), ...(ucsList.length ? { wcs: ucsList } : {}), ...(gparams.length ? { gp: gparams } : {}) });
async function load(text: string) {
  let d: any;
  try { d = JSON.parse(text); if (!d || !Array.isArray(d.features)) throw new Error('bad'); } catch { msg('Open failed: this is not a valid MK CAD file. The current model was kept.'); return; }
  const loaded: Feature[] = d.features.map((f: any) => { const g = cleanSk({ ...f, sketch: f.sketch ?? [] }); if (typeof g.off !== 'number' || !isFinite(g.off) || g.off === 0) delete g.off; if (!Array.isArray(g.epick) || !g.epick.length || g.epick.length > 200 || !g.epick.every((q: any) => Array.isArray(q) && q.length === 3 && q.every((v: any) => typeof v === 'number' && isFinite(v)))) delete g.epick; if (!Array.isArray(g.fpick) || !g.fpick.length || g.fpick.length > 20 || !g.fpick.every((q: any) => Array.isArray(q) && q.length === 3 && q.every((v: any) => typeof v === 'number' && isFinite(v)))) delete g.fpick; if (g.kind === 'sweep') { const okp = Array.isArray(g.path) && g.path.length >= 1 && g.path.length <= 50 && g.path.every((q: any) => q && Number.isFinite(q.u) && Number.isFinite(q.w)); if (!okp) g.path = []; } else delete g.path; if (g.kind === 'loft') { if (!Array.isArray(g.s2) || !g.s2.length) g.s2 = []; } else delete g.s2; if (typeof g.depth2 !== 'number' || !isFinite(g.depth2) || g.depth2 < 0 || g.dir !== 'asym') delete g.depth2; if (typeof g.to !== 'number' || !isFinite(g.to) || g.dir !== 'to' || g.kind !== 'extrude') delete g.to; if (g.kind !== 'rib' || typeof g.rw !== 'number' || !isFinite(g.rw) || !(g.rw > 0)) delete g.rw; if (g.thru !== true || g.kind !== 'extrude' || g.op !== 'cut' || g.dir === 'asym') delete g.thru; if ((g.kind !== 'coil' && g.kind !== 'thread' && !(g.kind === 'hole' && g.htype === 'threaded')) || typeof g.pitch !== 'number' || !isFinite(g.pitch)) delete g.pitch; if (g.kind !== 'split' || (g.side !== 'low' && g.side !== 'high')) delete g.side; if (g.kind === 'split' && !['XY', 'XZ', 'YZ'].includes(g.plane)) delete g.plane; if (g.kind === 'mirror') { if (!['XY', 'XZ', 'YZ'].includes(g.plane)) delete g.plane; if (g.keep !== false) delete g.keep; } else delete g.keep; if (g.kind === 'import') { if (typeof g.step !== 'string' || !g.step.trim()) delete g.step; if (typeof g.stlb !== 'string' || !g.stlb || g.stlb.length > 4000000 || !/^[A-Za-z0-9+/=]+$/.test(g.stlb)) delete g.stlb; if (g.mfmt !== 'obj') delete g.mfmt; if (!g.stlb) delete g.mesh; else if (!g.mesh || typeof g.mesh.tris !== 'number' || !Array.isArray(g.mesh.min) || !Array.isArray(g.mesh.max)) delete g.mesh; if (typeof g.iname !== 'string' || !g.iname) delete g.iname; } else { delete g.step; delete g.iname; } if (g.kind === 'combine') { if (!Number.isInteger(g.tgt) || !Number.isInteger(g.tool) || g.tgt < 1 || g.tool < 1 || g.tgt === g.tool) { g.tgt = 1; g.tool = 2; } } else { delete g.tgt; delete g.tool; } if (g.kind === 'pattern') { if (g.pat !== 'rect' && g.pat !== 'circ') g.pat = 'rect'; if (!Number.isInteger(g.pcn) || g.pcn < 1) g.pcn = 2; if (!Number.isInteger(g.pcn2) || g.pcn2 < 1) g.pcn2 = 1; if (!isFinite(g.psp)) delete g.psp; if (!isFinite(g.psp2)) delete g.psp2; if (!isFinite(g.pang)) delete g.pang; } else if (g.kind === 'hole') { if (g.pat !== 'rect' && g.pat !== 'circ') delete g.pat; if (typeof g.pang !== 'number' || !isFinite(g.pang) || g.pang <= 0 || g.pang > 360) delete g.pang; if (!Number.isInteger(g.pcn) || g.pcn < 1 || g.pcn > 50) delete g.pcn; if (!Number.isInteger(g.pcn2) || g.pcn2 < 1 || g.pcn2 > 50) delete g.pcn2; if (typeof g.psp !== 'number' || !isFinite(g.psp) || Math.abs(g.psp) > 10000) delete g.psp; if (typeof g.psp2 !== 'number' || !isFinite(g.psp2) || Math.abs(g.psp2) > 10000) delete g.psp2 } else { delete g.pat; delete g.pcn; delete g.pcn2; delete g.psp; delete g.psp2; delete g.pang; } if (g.kind === 'hole') { if (g.hplane !== 'XZ' && g.hplane !== 'YZ') delete g.hplane; if (g.htype !== 'cbore' && g.htype !== 'csink' && g.htype !== 'threaded') { delete g.htype; delete g.hd2; } if (g.htype !== 'cbore') delete g.hdep2; if (g.htype !== 'csink') delete g.hang; } else { delete g.htype; delete g.hd2; delete g.hdep2; delete g.hang; delete g.hplane; } if (g.kind !== 'extrude' || typeof g.taper !== 'number' || !isFinite(g.taper) || !(g.taper >= 0.01) || g.taper > 80 || g.dir === 'sym' || g.dir === 'asym' || g.thru) delete g.taper; if (g.kind !== 'direct' || !Array.isArray(g.mv) || g.mv.length !== 3 || !g.mv.every((v: any) => typeof v === 'number' && isFinite(v))) delete g.mv; return { ...g, geo: geoOf(g) }; });
  { const mm = mixedPlaneMsg(loaded); if (mm) { msg('Open failed. ' + mm.replace('The model was not changed.', 'The current model was kept.')); return; } }
  const oldFeatures = features, oldShown = shown;
  features = []; shown = null;
  if (needsKernel(loaded)) {
    msg('Computing solid (the first time this loads the geometry kernel)...');
    let bodies: KBody[] | null = null;
    try { bodies = await bodiesOf(loaded); } catch (e) {
      loaded.forEach((f) => f.geo.dispose()); features = oldFeatures; shown = oldShown;
      msg(`Open failed, the file was not loaded and the current model was kept. Reason: ${(e as Error).message}`); return;
    }
    shown = bodies; features = loaded;
  } else { features = loaded; }
  oldFeatures.forEach((f) => f.geo.dispose()); oldShown?.forEach((x) => x.geo.dispose()); undone = [];
  showSketches = !d.hideSk;
  workPlanes = Array.isArray(d.wps) ? d.wps.filter((w: any) => w && typeof w.n === 'string' && ['XY', 'XZ', 'YZ'].includes(w.p) && typeof w.o === 'number' && isFinite(w.o)).slice(0, 50).map((w: any) => ({ n: String(w.n).slice(0, 40), p: w.p, o: w.o, r: [0, 1, 2, 3].includes(w.r) ? w.r : 0, f: !!w.f })) : [];
  workAxes = Array.isArray(d.wax) ? d.wax.filter((a: any) => a && typeof a.n === 'string' && ['X', 'Y', 'Z'].includes(a.d) && [a.x, a.y, a.z].every((v: any) => typeof v === 'number' && isFinite(v) && Math.abs(v) <= 100000)).slice(0, 50).map((a: any) => ({ n: String(a.n).slice(0, 40), d: a.d, x: a.x, y: a.y, z: a.z })) : [];
  workPoints = Array.isArray(d.wpt) ? d.wpt.filter((q: any) => q && typeof q.n === 'string' && [q.x, q.y, q.z].every((v: any) => typeof v === 'number' && isFinite(v) && Math.abs(v) <= 100000)).slice(0, 50).map((q: any) => ({ n: String(q.n).slice(0, 40), x: q.x, y: q.y, z: q.z })) : [];
  ucsList = Array.isArray(d.wcs) ? d.wcs.filter((u: any) => u && typeof u.n === 'string' && [u.x, u.y, u.z].every((v: any) => typeof v === 'number' && isFinite(v) && Math.abs(v) <= 100000)).slice(0, 50).map((u: any) => ({ n: String(u.n).slice(0, 40), x: u.x, y: u.y, z: u.z })) : [];
  gparams = []; if (Array.isArray(d.gp)) { const g = d.gp.filter((q: any) => q && typeof q.name === 'string' && typeof q.expr === 'string').slice(0, 50).map((q: any) => ({ name: q.name, expr: q.expr })); try { resolveParams(g); gparams = g; } catch { gparams = []; } }
  matIdx = Math.max(0, MATS.findIndex((x) => x[0] === d.mat));
  curOrient = d.pendingOrient && typeof d.pendingOrient === 'object' ? { r: ([0, 1, 2, 3].includes(d.pendingOrient.r) ? d.pendingOrient.r : 0) as 0 | 1 | 2 | 3, f: !!d.pendingOrient.f } : {}; curPlane = d.pendingPlane === 'XZ' || d.pendingPlane === 'YZ' ? d.pendingPlane : 'XY'; curOff = typeof d.pendingOff === 'number' && isFinite(d.pendingOff) ? d.pendingOff : 0; pending = d.sketch?.length ? d.sketch : null; pendingSrc = pending && d.pendingSrc ? d.pendingSrc : null; sketch = []; sel = null; editing = null; setMode('model'); rebuild(); setView('home'); tree(); refreshButtons(); const dr = d.draft; if (dr && Number.isInteger(dr.i) && features[dr.i] && Array.isArray(dr.sketch) && dr.sketch.length && !isMod(features[dr.i].kind)) { editing = dr.i; sel = dr.i; curPlane = features[dr.i].plane ?? 'XY'; curOrient = features[dr.i].orient ?? {}; curOff = features[dr.i].off ?? 0; startSketch(dr.sketch, dr.src ?? null); msg(`Opened with an unfinished edit of Sketch${dr.i + 1}. Change it, then Finish Sketch (nothing was committed).`); return; } const ov = shown ? null : overlapPair(); msg(ov ? `Opened with a warning: features ${ov[0] + 1} and ${ov[1] + 1} overlap (bounding boxes). They are separate meshes, not a joined part; export is blocked until fixed.` : `Opened: ${features.length} feature(s).`);
}
(window as any).__cad = { faceAt: (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) => faceFromRay(new THREE.Raycaster(new THREE.Vector3(ox, oy, oz), new THREE.Vector3(dx, dy, dz).normalize())), lineDofNow: lineDofText, arcDofNow: () => { const r = arcDofText(); return r ? r.t : null; }, refImgNow: () => (refImg ? { w: refImg.w, h: refImg.h, name: refImg.name } : null), bbox: () => { const bb = new THREE.Box3(); for (const g of shown ? shown.map((x) => x.geo) : features.map((f) => f.geo)) { g.computeBoundingBox(); if (g.boundingBox) bb.union(g.boundingBox); } return [bb.min.toArray().map((v) => +v.toFixed(4)), bb.max.toArray().map((v) => +v.toFixed(4))]; }, cam: () => ({ ...cam }), sketchNow: () => JSON.parse(JSON.stringify(sketch)), serialize, load, volumes: () => (shown ? shown.map((b) => volume(b.geo)) : features.map((f) => volume(f.geo))), state: () => ({ mode, features: features.length, pending: !!pending, sel }) };
(window as any).__cad.refStats = refStats; (window as any).__cad.picked = () => pickedOf(pending);
(window as any).__cad.pickAt = (x: number, y: number, add = false) => pickEnt({ x, y }, add);
(window as any).__cad.screenOf = (p: number[]) => { const q = new THREE.Vector3(p[0], p[1], p[2]).project(camera3); const r = v3.getBoundingClientRect(); return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height]; };
(window as any).__cad.edgePick = () => edgePick.map((p) => [...p]);
(window as any).__cad.facePick = () => facePts.map((p) => [...p]);
(window as any).__cad.highlight = () => ({ visible: hlLine.visible, points: (hlGeo.getAttribute('position') as THREE.BufferAttribute).count });
(window as any).__cad.sketch3d = () => ({ shown: showSketches, groups: group.children.filter((c) => c.userData.sk).length });
(window as any).__cad.workPlanes = () => workPlanes.map((w) => ({ ...w }));
(window as any).__cad.wpShown = () => ({ shown: showWPs, meshes: group.children.filter((c) => c.userData.wp).length });
(window as any).__cad.workAxes = () => workAxes.map((a) => ({ ...a }));
(window as any).__cad.workPoints = () => workPoints.map((q) => ({ ...q }));
(window as any).__cad.ucs = () => ucsList.map((u) => ({ ...u }));
(window as any).__cad.wfDrawn = () => ({ axes: group.children.filter((c) => c.userData.wax).length, points: group.children.filter((c) => c.userData.wpt).length });
(window as any).__cad.measure = vt.measure;
(window as any).__cad.cam3 = vt.cam3;
(window as any).__cad.section = vt.section;
(window as any).__cad.axes = () => ({ half: axisHalf, dist: camera3.position.distanceTo(controls.target), grid: gridKey, xVisible: axisX.visible && scene.children.includes(axisX), xColor: (axisX.material as THREE.MeshBasicMaterial).color.getHexString() });
(window as any).__cad.selCount = () => selE.length;
(window as any).__cad.consNow = () => cons.map((c) => ({ k: c.k, v: c.v }));
setInterval(() => { try { localStorage.setItem('cadlite', serialize()); } catch { /* ignore */ } }, 2000);
$('save').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([serialize()], { type: 'application/json' })); a.download = 'part.cadlite.json'; a.click(); msg('Saved part.cadlite.json. Your browser puts it in its download location.'); };
setupSaveAs(document.getElementById('saveas'), serialize, msg);
$('open').onclick = () => $('file').click();
// New part: clears the model in this browser. It asks first, because the autosave holds the only copy
// unless the user saved a file.
$('newdoc').onclick = () => {
  if (!features.length && !pending && !sketch.length) { msg('New part: the model is already empty.'); return; }
  if (!window.confirm('Start a new part? This clears the model in this browser, and the autosave with it. Save a .cadlite.json file first if you want to keep it.')) { msg('New part cancelled: the model was not changed.'); return; }
  features.forEach((f) => f.geo.dispose()); shown?.forEach((b) => b.geo.dispose());
  features = []; shown = null; pending = null; pendingSrc = null; sketch = []; sel = null; editing = null;
  workPlanes = []; workAxes = []; workPoints = []; ucsList = []; gparams = []; undone = []; matIdx = 0;
  edgePick = []; facePts = []; edgePickOn = false; hlHide();
  setMode('model'); rebuild(); setView('home'); tree(); refreshButtons();
  try { localStorage.setItem('cadlite', serialize()); } catch { /* ignore */ }
  msg('New part started. The previous model is gone from this browser; Open a saved file to get it back.');
};
setupTouch($('dimin') as HTMLInputElement);
$('imp').onclick = () => ($('impfile') as HTMLInputElement).click();
($('impfile') as HTMLInputElement).onchange = async (e) => {
  const el = e.target as HTMLInputElement; const f = el.files?.[0]; el.value = '';
  if (!f) return;
  if (f.size > 2 * 1024 * 1024) { msg(`Import: ${f.name} is larger than 2 MB, so it was not imported. Nothing changed.`); return; }
  if (/\.(stl|obj)$/i.test(f.name)) {
    let imp: MeshFeature; try { imp = await importMeshFile(f); } catch (er) { msg((er as Error).message); return; }
    const list = [...features, imp.feature];
    if (!(await applyFeatures(list))) return;
    sel = list.length - 1; rebuild(); tree(); refreshButtons();
    let out = imp.summary;
    try { localStorage.setItem('cadlite', serialize()); } catch { out += ' This mesh is too large for the browser autosave, so save a .cadlite.json file to keep it.'; }
    msg(out);
    return;
  }
  let text = ''; try { text = await f.text(); } catch { msg('Import: that file could not be read. Nothing changed.'); return; }
  if (!/ISO-10303-21/.test(text.slice(0, 400))) { msg('Import: that file does not look like a STEP file (no ISO-10303-21 header). Nothing changed.'); return; }
  const nf: Feature = { kind: 'import', depth: 0, sketch: [], geo: new THREE.BufferGeometry(), step: text, iname: f.name };
  const list = [...features, nf];
  if (!(await applyFeatures(list))) return;
  sel = list.length - 1; rebuild(); tree(); refreshButtons();
  msg(`Imported ${f.name}. Total volume: ${shownVol().toFixed(1)} mm³`);
};
($('file') as HTMLInputElement).onchange = async (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) { try { load(await f.text()); } catch { msg('Invalid file'); } } };
function overlapPair(): [number, number] | null {
  const bs = features.map((f) => bbox(f.kind, f.geo).expandByScalar(-1e-6));
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (bs[i].intersectsBox(bs[j])) return [i, j];
  return null;
}
function download(name: string, text: string, type: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }
async function export3d(ext: 'stl' | 'obj' | 'step') {
  if (!features.length) return; let exactStep = false;
  const ov = shown ? null : overlapPair();
  if (ov) { msg(`Cannot export: Extrusion/Revolution ${ov[0] + 1} and ${ov[1] + 1} overlap (bounding boxes). Use Join/Cut/Intersect in the Extrude dialog, or edit one.`); return; }
  if (ext === 'step' && features.some(isMesh)) { msg(STEP_MESH_REFUSAL); return; }
  try {
    if (ext === 'step') {
      let kb: KBody[] | null = shown;
      if (!kb && features.every((f) => f.kind === 'extrude' || (f.kind === 'revolve' && (f.op ?? 'new') === 'new'))) { msg('Building the exact solid for STEP...'); try { kb = await bodiesOf(features); } catch { kb = null; } }
      if (kb) { exactStep = true; const blob = await stepOf(kb); if (kb !== shown) kb.forEach((b) => b.geo.dispose()); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'part.step'; a.click(); }
      else download('part.step', toSTEP(features), 'application/step');
    } else if (ext === 'obj') download('part.obj', toOBJ(shown ? shown.map((b) => ({ kind: 'extrude' as const, depth: 0, sketch: [], geo: b.geo })) : features), 'text/plain');
    else { const geos = shown ? shown.map((b) => b.geo.clone()) : features.map((f) => { const g = f.geo.clone(); if (f.kind === 'revolve') g.rotateX(Math.PI / 2); return g; }); download('part.stl', toSTL(geos), 'model/stl'); }
    msg(`Exported part.${ext} (mm)${exactStep ? ', exact solid from the OpenCascade kernel (true arcs and circles)' : ext === 'step' ? ', faceted solid (this part has features the exact kernel does not cover)' : ''}.`);
  } catch (e) { msg((e as Error).message); }
}
$('stl').onclick = () => export3d('stl'); $('obj').onclick = () => export3d('obj'); $('step').onclick = () => export3d('step');
function exportDxf() {
  const src = mode === 'sketch' ? sketch : sel !== null ? features[sel].sketch : pending ?? (features.length ? features[features.length - 1].sketch : []);
  if (!src.length) { msg('Nothing to export: draw a sketch or select a feature first.'); return; }
  download('sketch.dxf', toDXF(src), 'application/dxf'); msg('Exported sketch.dxf (2D, mm).');
}
$('dxf').onclick = exportDxf; $('dxf2').onclick = exportDxf;


setMode('model'); resize(); setView('home');
try { const t = localStorage.getItem('cadlite'); if (t) load(t); } catch { /* ignore */ }

// ---------- ribbon tooltips (replace native title with a styled box) ----------
(() => {
  const tip = $('tip'); let timer: number | undefined;
  const hide = () => { clearTimeout(timer); tip.style.display = 'none'; };
  document.addEventListener('mouseover', (e) => {
    const t = (e.target as HTMLElement).closest('#ribbon button, #title button, #tabs button, #nav button, #vc button') as HTMLElement | null;
    if (!t) return hide();
    if (t.title) { t.dataset.tt = t.title; t.removeAttribute('title'); }
    let raw = t.dataset.tt || ''; if (/in development/i.test(raw)) raw = ''; const pend = t.classList.contains('pend') || t.classList.contains('pendtab');
    const name = (t.textContent || '').trim() || raw.split(/ \(| –|:/)[0] || 'Command';
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      const r = t.getBoundingClientRect();
      tip.innerHTML = '<b></b><span></span>' + (pend ? '<div class="st">In development / قيد التطوير</div>' : '');
      (tip.children[0] as HTMLElement).textContent = name; (tip.children[1] as HTMLElement).textContent = raw && raw !== name ? raw.replace(/\s*\(in development[^)]*\)/i, '') : '';
      tip.style.display = 'block'; tip.style.left = Math.min(r.left, innerWidth - 250) + 'px'; tip.style.top = r.bottom + 6 + 'px';
    }, 350);
  });
  document.addEventListener('mouseout', hide); document.addEventListener('click', hide);
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:' && !location.hostname.match(/^(localhost|127\.)/)) addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
// Touch: two fingers pinch and pan; one finger places a point.
const tpts = new Map<number, { x: number; y: number }>(); let pinch: { d: number; mx: number; my: number } | null = null;
const tinfo = () => { const a = [...tpts.values()]; return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, mx: (a[0].x + a[1].x) / 2, my: (a[0].y + a[1].y) / 2 }; };
let replaying = false; let held: { id: number; init: PointerEventInit; t: number } | null = null;
const release = () => { if (!held) return; const h = held; held = null; clearTimeout(h.t); replaying = true; sk.dispatchEvent(new PointerEvent('pointerdown', h.init)); replaying = false; };
sk.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch' || replaying) return; tpts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (tpts.size >= 2) { if (held) { clearTimeout(held.t); held = null; } drag = null; pan = null; pinch = tinfo(); e.stopImmediatePropagation(); draw(); return; }
  // hold the first finger briefly: if a second finger lands it is a pinch, not a click
  e.stopImmediatePropagation(); held = { id: e.pointerId, init: { pointerId: e.pointerId, pointerType: 'touch', isPrimary: true, clientX: e.clientX, clientY: e.clientY, button: 0, buttons: 1, bubbles: true, cancelable: true }, t: window.setTimeout(release, 70) }; }, true);
sk.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch' || !tpts.has(e.pointerId)) return; tpts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (tpts.size >= 2 && pinch) { const n = tinfo(); cam.x -= ((n.mx - pinch.mx) * devicePixelRatio) / cam.s; cam.y += ((n.my - pinch.my) * devicePixelRatio) / cam.s; cam.s = Math.min(80, Math.max(1, cam.s * (n.d / pinch.d))); pinch = n; draw(); e.stopImmediatePropagation(); } else if (pinch) e.stopImmediatePropagation(); }, true);
const tend = (e: PointerEvent) => { if (e.pointerType !== 'touch') return; if (held && held.id === e.pointerId) release(); const was = pinch; tpts.delete(e.pointerId); if (tpts.size < 2) pinch = tpts.size ? pinch : null; if (was) e.stopImmediatePropagation(); if (!tpts.size) pinch = null; };
sk.addEventListener('pointerup', tend, true); sk.addEventListener('pointercancel', tend, true);
// Warm the 3D kernel once the page is idle (not on data saver) so the app also works offline later.
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !location.hostname.match(/^(localhost|127\.)/)) addEventListener('load', () => setTimeout(() => { const c = (navigator as any).connection; if (navigator.onLine && !(c && c.saveData)) loadKernel().catch(() => {}); }, 5000));

// ---------- Inspect: physical properties (mass, volume, area, center of gravity) ----------

function physProps(): Phys {
  const meshes = features.filter(isMesh);
  if (meshes.length) return { bodies: features.length, mesh: true, bbox: boxOfPositions(features.map((f) => (f.geo.attributes.position ? (f.geo.attributes.position.array as ArrayLike<number>) : []))) };
  if (shown) { const e = exactProps(shown); return { bodies: shown.length, ...e, exact: true }; }
  if (exactCache && exactCache.key === sigOf(features)) { const { key: _k, ...e } = exactCache; return { bodies: features.length, ...e, exact: true }; }
  const geos = features.map((f) => f.geo);
  let V = 0, A = 0, cx = 0, cy = 0, cz = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const g of geos) { const pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(pos, idx ? idx.getX(i) : i); b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1); c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2);
      const v = a.dot(b.clone().cross(c)) / 6; V += v; cx += (v * (a.x + b.x + c.x)) / 4; cy += (v * (a.y + b.y + c.y)) / 4; cz += (v * (a.z + b.z + c.z)) / 4;
      A += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2; } }
  const s = V < 0 ? -1 : 1; V *= s; return { bodies: geos.length, vol: V, area: A, cg: V > 1e-12 ? { x: (cx * s) / V, y: (cy * s) / V, z: (cz * s) / V } : null, exact: false, bbox: boxOfPositions(geos.map((g) => g.attributes.position.array as ArrayLike<number>)) };
}
function physCard() {
  if (!shown && features.length && !features.some(isMesh) && !(exactCache && exactCache.key === sigOf(features))) {
    void exactVolumeOf(features).then((e) => { if (e && document.getElementById('phys')) physCard(); });
  }
  let box = document.getElementById('phys');
  if (!box) { box = document.createElement('div'); box.id = 'phys'; box.style.cssText = 'position:fixed;left:50%;top:150px;transform:translateX(-50%);z-index:30;width:min(340px,94vw);background:#f4f6fa;border:1px solid #8a93a5;box-shadow:0 4px 14px #0004;border-radius:4px;font-size:12px'; document.body.appendChild(box); }
  box.innerHTML = `<h5 style="margin:0;padding:5px 8px;background:#cfd6e2;border-bottom:1px solid #b9c0cf;display:flex;justify-content:space-between">Physical properties<button id="physx" style="border:0;background:none;font-size:14px">\u2715</button></h5><div style="padding:8px;display:grid;gap:5px">${physView(physProps(), MATS, matIdx)}</div>`;
  (document.getElementById('physx') as HTMLElement).onclick = () => box!.remove();
  (document.getElementById('physmat') as HTMLSelectElement).onchange = (e) => { matIdx = +(e.target as HTMLSelectElement).value; physCard(); try { localStorage.setItem('cadlite', serialize()); } catch { /* ignore */ } };
}
$('physbtn').onclick = physCard;
(window as any).__cad.phys = physProps;
(window as any).__cad.dof = () => dofVal;
(window as any).__cad.dofMarks = () => sketch.map((e, i) => e.t === 'line' ? [i, dofFixed.has(e as L)] : e.t === 'circle' ? [i, dofCircFixed.has(e)] : null).filter(Boolean);

// Ribbon scroll affordance: edge arrows appear only when the ribbon is wider than the window.
(() => {
  const rb = document.getElementById('ribbon'); if (!rb || !rb.parentElement) return;
  const wrap = document.createElement('div'); wrap.id = 'ribwrap'; wrap.style.cssText = 'position:relative';
  rb.parentElement.insertBefore(wrap, rb); wrap.appendChild(rb);
  const mk = (id: string, label: string, side: string, dir: number) => { const b = document.createElement('button'); b.id = id; b.type = 'button'; b.textContent = label; b.setAttribute('aria-label', dir < 0 ? 'Scroll ribbon left' : 'Scroll ribbon right');
    b.style.cssText = `position:absolute;top:0;${side}:0;height:100%;width:26px;border:0;background:rgba(30,60,110,.78);color:#fff;font-size:20px;cursor:pointer;display:none;z-index:5`;
    b.onclick = () => rb.scrollBy({ left: dir * Math.max(200, rb.clientWidth * 0.6), behavior: 'smooth' }); wrap.appendChild(b); return b; };
  const l = mk('ribL', '‹', 'left', -1), r = mk('ribR', '›', 'right', 1);
  const upd = () => { l.style.display = rb.scrollLeft > 2 ? 'block' : 'none'; r.style.display = rb.scrollLeft + rb.clientWidth < rb.scrollWidth - 2 ? 'block' : 'none'; };
  rb.addEventListener('scroll', upd); addEventListener('resize', upd); document.addEventListener('click', () => setTimeout(upd, 80)); setTimeout(upd, 300); setTimeout(upd, 1500);
})();

document.getElementById('prjbtn')?.addEventListener('click', () => {
  if (mode !== 'sketch') { msg('Project Geometry: start or edit a sketch first.'); return; }
  const upto = editing !== null ? editing : features.length; const okF = (i: number) => features[i].kind === 'extrude' && features[i].op !== 'cut' && features[i].op !== 'intersect';
  const idx = sel !== null && sel < upto && okF(sel) ? [sel] : features.map((_, i) => i).filter((i) => i < upto && okF(i));
  if (!idx.length) { msg('Project Geometry: no earlier extrude feature to project (Cut and Intersect profiles are not projected; only Extrude, Join and New).'); return; }
  let refreshed = 0;
  { const st = projectionStatus(sketch, features as unknown as FeatLike[], upto, curPlane, curOrient); const stale = idx.filter((i) => st.get(i + 1)?.state === 'stale');
    if (stale.length) {
      const old = sketch.filter((e) => e.prj !== undefined && stale.includes(e.prj - 1));
      if (old.some((e) => usedByCon(e))) { msg('Project Geometry: a stale projected line or circle has constraints or dimensions, so it cannot be replaced. Nothing changed. Delete those constraints first.'); return; }
      refreshed = old.length; sketch = sketch.filter((e) => !old.includes(e)); } }
  const have = new Set(sketch.filter((e) => e.prj).map((e) => JSON.stringify([e.prj, e.t, e.t === 'line' ? [e.a, e.b] : e.t === 'circle' ? [e.c, e.r] : 0])));
  const nk = (e: Entity, n: number) => JSON.stringify([n, e.t, e.t === 'line' ? [e.a, e.b] : e.t === 'circle' ? [e.c, e.r] : 0]); const rd = (v: number) => Math.round(v * 1e6) / 1e6;
  let lines = 0, circles = 0, skipped = 0;
  for (const i of idx) {
    const ed = extrudeEdges(features[i] as unknown as FeatLike); skipped += ed.skipped;
    for (const e of projectEdges(ed, curPlane, curOrient)) { const c = clone(e); if (c.t === 'line') { c.a = { x: rd(c.a.x), y: rd(c.a.y) }; c.b = { x: rd(c.b.x), y: rd(c.b.y) }; } else if (c.t === 'circle') { c.c = { x: rd(c.c.x), y: rd(c.c.y) }; c.r = rd(c.r); } c.prj = i + 1; if (have.has(nk(c, i + 1))) continue; sketch.push(c); if (c.t === 'line') lines++; else circles++; }
  }
  ck(); props(); draw();
  msg(lines + circles ? `Project Geometry: ${lines} line(s), ${circles} circle(s) from Feature ${idx.map((i) => i + 1).join(', ')}${refreshed ? ` (replaced ${refreshed} stale projected shape(s))` : ''}. It refreshes automatically when the sketch is opened again after the source feature changed (unless the projected shapes have constraints or dimensions: then it is flagged STALE and kept).${skipped ? ' ' + skipped + ' arc/ellipse/spline skipped.' : ''}` : 'Project Geometry: nothing new to add (already projected, or the profile lies edge-on to this plane).');
});
document.getElementById('prmbtn')?.addEventListener('click', () => { if (mode !== 'sketch') { msg('Parameters: start or edit a sketch first.'); return; } prmBox.style.display = prmBox.style.display === 'none' ? 'block' : 'none'; if (prmBox.style.display !== 'none') refreshPrm(); });
