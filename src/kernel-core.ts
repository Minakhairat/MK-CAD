// Solid modelling with OpenCascade (replicad). The replicad module is injected so the same code runs in the browser and in Node tests.
import type * as Replicad from 'replicad';
import { Entity, outline, inside, splineBeziers } from './geometry';

export type Op = 'new' | 'join' | 'cut' | 'intersect';
export type Dir = 'normal' | 'flip' | 'sym' | 'asym' | 'to';
export type Edges = 'all' | 'vertical' | 'top' | 'bottom' | 'picked';
export type Plane = 'XY' | 'XZ' | 'YZ';
export type Orient = { r?: 0 | 1 | 2 | 3; f?: boolean };
export type Spec = { plane?: Plane; orient?: Orient; kind: 'extrude' | 'revolve' | 'sweep' | 'loft' | 'coil' | 'fillet' | 'chamfer' | 'shell' | 'draft' | 'split' | 'combine' | 'pattern' | 'mirror' | 'import' | 'thicken' | 'rib' | 'direct' | 'thread' | 'hole'; sketch: Entity[]; depth: number; op?: Op; dir?: Dir; edges?: Edges; epick?: number[][]; fpick?: number[][]; off?: number; path?: { u: number; w: number }[]; s2?: Entity[]; depth2?: number; thru?: boolean; pitch?: number; taper?: number; to?: number; side?: 'low' | 'high'; tgt?: number; tool?: number; pat?: 'rect' | 'circ'; pcn?: number; pcn2?: number; psp?: number; psp2?: number; pang?: number; rang?: number; rax?: number; sup?: boolean; hplane?: Plane; htype?: 'simple' | 'cbore' | 'csink' | 'threaded'; hd2?: number; hdep2?: number; hang?: number; keep?: boolean; shapes?: Replicad.Shape3D[]; rw?: number; mv?: [number, number, number] };
type R = typeof Replicad;

const valid = (e: Entity) => (e.t === 'rect' ? Math.abs(e.a.x - e.b.x) > 1e-6 && Math.abs(e.a.y - e.b.y) > 1e-6 : e.t === 'circle' ? e.r > 1e-6 : e.t === 'poly');

/** Extruded solid of one sketch: nested loops alternate solid / hole. Spans z0..z0+h. */
export function extrudeSolid(R: R, sketch: Entity[], h: number, z0: number): Replicad.Shape3D {
  const ents = sketch.filter(valid); if (!ents.length) throw new Error('Draw a closed shape first');
  const outs = ents.map(outline);
  // A shape is a hole only when another shape contains the whole of it. Testing one point made two overlapping shapes
  // (a corner of one inside the other) cut each other instead of fusing into their union.
  const samples = outs.map((l) => (l.length > 24 ? Array.from({ length: 24 }, (_, k) => l[Math.floor((k * l.length) / 24)]) : l));
  const contains = (i: number, j: number) => samples[i].every((p) => inside(p, outs[j]));
  const depthOf = outs.map((_, i) => outs.filter((o, j) => j !== i && contains(i, j)).length);
  const make = (e: Entity): Replicad.Shape3D => {
    if (e.t === 'rect') return R.makeBox([Math.min(e.a.x, e.b.x), Math.min(e.a.y, e.b.y), z0], [Math.max(e.a.x, e.b.x), Math.max(e.a.y, e.b.y), z0 + h]);
    if (e.t === 'circle') return R.makeCylinder(e.r, h, [e.c.x, e.c.y, z0], [0, 0, 1]);
    if (e.t === 'poly' && e.spl && e.spl.length >= 3) { const bz = splineBeziers(e.spl); let dr: any = R.draw([bz[0].a.x, bz[0].a.y]); for (const s of bz) dr = dr.cubicBezierCurveTo([s.b.x, s.b.y], [s.c1.x, s.c1.y], [s.c2.x, s.c2.y]); return dr.close().sketchOnPlane('XY', z0).extrude(h) as Replicad.Shape3D; }
    if (e.t === 'poly' && e.ell) { const q = e.ell; let dr: any = (R as any).drawEllipse(q.a, q.b); if (q.rot) dr = dr.rotate(q.rot, [0, 0]); return dr.translate(q.c.x, q.c.y).sketchOnPlane('XY', z0).extrude(h) as Replicad.Shape3D; }
    let d: any;
    if (e.t === 'poly' && e.segs?.length) { // true arcs: keep arc edges exact
      d = R.draw([e.segs[0].a.x, e.segs[0].a.y]);
      for (const g of e.segs) d = g.m ? d.threePointsArcTo([g.b.x, g.b.y], [g.m.x, g.m.y]) : d.lineTo([g.b.x, g.b.y]);
    } else { const pts = outline(e); d = R.draw([pts[0].x, pts[0].y]); for (let i = 1; i < pts.length; i++) d = d.lineTo([pts[i].x, pts[i].y]); }
    return d.close().sketchOnPlane('XY', z0).extrude(h) as Replicad.Shape3D;
  };
  let solid: Replicad.Shape3D | null = null;
  const order = ents.map((_, i) => i).sort((a, b) => depthOf[a] - depthOf[b]);
  for (const i of order) {
    const s = make(ents[i]);
    if (depthOf[i] % 2 === 0) solid = solid ? solid.fuse(s) : s; else if (solid) solid = solid.cut(s);
  }
  if (!solid) throw new Error('Draw a closed shape first');
  return solid;
}

/** Revolve the first outline 360 degrees about the Z axis (profile x = radius, sketch y = height), matching the display. Profile must lie at x >= 0. */
export type RevolveAxis = { ax: number; ay: number; bx: number; by: number };
export function revolveSolid(R: R, sketch: Entity[], angleDeg = 360, axis?: RevolveAxis): Replicad.Shape3D {
  const e = sketch.filter(valid)[0]; if (!e) throw new Error('Draw a closed shape first');
  if (!axis && outline(e).some((p) => p.x < -1e-9)) throw new Error('For revolve, keep the shape on the right of the vertical axis (x >= 0)');
  let sk: any;
  if (e.t === 'circle') sk = R.drawCircle(e.r).translate(e.c.x, e.c.y);
  else if (e.t === 'rect') sk = R.draw([e.a.x, e.a.y]).lineTo([e.b.x, e.a.y]).lineTo([e.b.x, e.b.y]).lineTo([e.a.x, e.b.y]).close();
  else if (e.t === 'poly' && e.segs?.length) { let d: any = R.draw([e.segs[0].a.x, e.segs[0].a.y]); for (const g of e.segs) d = g.m ? d.threePointsArcTo([g.b.x, g.b.y], [g.m.x, g.m.y]) : d.lineTo([g.b.x, g.b.y]); sk = d.close(); }
  else { const pts = outline(e); let d: any = R.draw([pts[0].x, pts[0].y]); for (let i = 1; i < pts.length; i++) d = d.lineTo([pts[i].x, pts[i].y]); sk = d.close(); }
  if (!axis) return sk.sketchOnPlane('XZ').revolve([0, 0, 1], { angle: angleDeg }) as Replicad.Shape3D; // replicad takes the angle in degrees
  // A picked axis line: turn the sketch so that line becomes the vertical axis, revolve about it, then turn the solid back.
  const dx = axis.bx - axis.ax, dy = axis.by - axis.ay;
  if (!(Math.hypot(dx, dy) > 1e-9)) throw new Error('Revolve: the picked axis line has no length.');
  // The revolve axis is the sketch y axis, so the picked line is turned to +y first: theta = 90 - the line's angle.
  const theta = 90 - (Math.atan2(dy, dx) * 180) / Math.PI;
  const ca = Math.cos((-theta * Math.PI) / 180), sa = Math.sin((-theta * Math.PI) / 180);
  const xs = outline(e).map((p) => { const x = p.x - axis.ax, y = p.y - axis.ay; return x * ca - y * sa; });
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  if (minX < -1e-9 && maxX > 1e-9) throw new Error('Revolve: the shape crosses the picked axis. Keep the shape on one side of it.');
  const flip = maxX <= 1e-9 ? 180 : 0;
  let d = sk.translate(-axis.ax, -axis.ay).rotate(-theta);
  if (flip) d = d.rotate(180);
  const solid = d.sketchOnPlane('XZ').revolve([0, 0, 1], { angle: angleDeg }) as Replicad.Shape3D;
  return solid.rotate(-theta - flip, [0, 0, 0], [0, 1, 0]).translate(axis.ax, 0, axis.ay) as Replicad.Shape3D;
}

/** Coil: the first circle of the sketch is the wire cross-section. Its centre x is the helix radius, its centre y the start height; the axis is the sketch y axis (as in Revolve). The wire circle is placed perpendicular to the helix tangent at the start and swept along a helix of the given pitch and height. */
export function coilSolid(R: R, sketch: Entity[], pitch: number, height: number): Replicad.Shape3D {
  const e = sketch.filter(valid)[0]; if (!e || e.t !== 'circle') throw new Error('Coil: draw a circle first. Its radius is the wire radius, its centre x the coil radius and its centre y the start height.');
  if (!(pitch > 0) || !(height > 0) || !Number.isFinite(pitch) || !Number.isFinite(height)) throw new Error('Coil: pitch and height must be greater than 0.');
  if (height / pitch > 200) throw new Error('Coil: more than 200 turns is not supported.');
  if (!(e.c.x > e.r + 1e-9)) throw new Error('Coil: the circle must lie fully to the right of the vertical axis (centre x greater than its radius).');
  if (!(pitch > 2 * e.r + 1e-9)) throw new Error('Coil: the pitch must be larger than the wire diameter, otherwise the turns overlap.');
  const t = Math.atan2(pitch, 2 * Math.PI * e.c.x);
  const helix = (R as any).makeHelix(pitch, height, e.c.x, [0, 0, e.c.y], [0, 0, 1]);
  const prof = (R as any).assembleWire([(R as any).makeCircle(e.r, [e.c.x, 0, e.c.y], [0, Math.cos(t), Math.sin(t)])]);
  return (R as any).genericSweep(prof, helix, {}) as Replicad.Shape3D;
}

/** Sweep the first closed outline (sketch plane XY, profile placed where it was drawn) along a polyline path in the vertical plane through the sketch origin: path point (u, w) = (sketch X, along the sketch normal), starting at the origin. The first segment must run along +w so the profile is perpendicular to the path. */
export function sweepSolid(R: R, sketch: Entity[], path: { u: number; w: number }[]): Replicad.Shape3D {
  const e = sketch.filter(valid)[0]; if (!e) throw new Error('Draw a closed shape first');
  if (!Array.isArray(path) || !path.length || path.length > 50 || path.some((q) => !q || !Number.isFinite(q.u) || !Number.isFinite(q.w))) throw new Error('Sweep: give 1 to 50 path points as numbers.');
  if (Math.abs(path[0].u) > 1e-9 || !(path[0].w > 0)) throw new Error('Sweep: the first path point must have u = 0 and w > 0 so the path starts along the sketch normal (perpendicular to the profile).');
  let prev = { u: 0, w: 0 }; for (const q of path) { if (Math.hypot(q.u - prev.u, q.w - prev.w) < 1e-6) throw new Error('Sweep: two path points are the same.'); prev = q; }
  let d: any = R.draw([0, 0]); for (const q of path) d = d.lineTo([q.u, q.w]);
  const spine = d.done().sketchOnPlane('XZ').wire;
  let sk: any;
  if (e.t === 'circle') sk = R.drawCircle(e.r).translate(e.c.x, e.c.y);
  else if (e.t === 'rect') sk = R.draw([e.a.x, e.a.y]).lineTo([e.b.x, e.a.y]).lineTo([e.b.x, e.b.y]).lineTo([e.a.x, e.b.y]).close();
  else if (e.t === 'poly' && e.segs?.length) { let q: any = R.draw([e.segs[0].a.x, e.segs[0].a.y]); for (const g of e.segs) q = g.m ? q.threePointsArcTo([g.b.x, g.b.y], [g.m.x, g.m.y]) : q.lineTo([g.b.x, g.b.y]); sk = q.close(); }
  else { const pts = outline(e); let q: any = R.draw([pts[0].x, pts[0].y]); for (let i = 1; i < pts.length; i++) q = q.lineTo([pts[i].x, pts[i].y]); sk = q.close(); }
  const prof = sk.sketchOnPlane('XY').wire;
  return (R as any).genericSweep(prof, spine, { transitionMode: 'round' }) as Replicad.Shape3D;
}

/** Closed profile of one sketch entity, in sketch coordinates (x, y). */
function profileSketch(R: R, e: Entity): any {
  if (e.t === 'circle') return R.drawCircle(e.r).translate(e.c.x, e.c.y);
  if (e.t === 'rect') return R.draw([e.a.x, e.a.y]).lineTo([e.b.x, e.a.y]).lineTo([e.b.x, e.b.y]).lineTo([e.a.x, e.b.y]).close();
  if (e.t === 'poly' && e.segs?.length) { let q: any = R.draw([e.segs[0].a.x, e.segs[0].a.y]); for (const g of e.segs) q = g.m ? q.threePointsArcTo([g.b.x, g.b.y], [g.m.x, g.m.y]) : q.lineTo([g.b.x, g.b.y]); return q.close(); }
  const pts = outline(e); let q: any = R.draw([pts[0].x, pts[0].y]); for (let i = 1; i < pts.length; i++) q = q.lineTo([pts[i].x, pts[i].y]); return q.close();
}

/** Extrude with a taper angle: the end away from the sketch plane is the profile offset by height*tan(angle), joined to the sketch-plane end with straight sides. A positive angle shrinks that end, a negative one grows it. One closed profile without holes for now. */
export function extrudeTapered(R: R, sketch: Entity[], h: number, z0: number, flip: boolean, taper: number): Replicad.Shape3D {
  const ents = sketch.filter(valid);
  if (!ents.length) throw new Error('Draw a closed shape first');
  if (ents.length > 1) throw new Error('Taper works on a single closed profile without holes yet.');
  const d = Math.abs(h) * Math.tan(taper * Math.PI / 180);
  if (!(d > 1e-9)) throw new Error('Taper: the angle is too small to change the shape.');
  const base = profileSketch(R, ents[0]);
  let small: any;
  try { small = base.offset(-d, { kind: 'intersection' }); }
  catch { throw new Error('Taper: the angle is too large for this profile, so the end away from the sketch plane would vanish.'); }
  let farArea = 0;
  try { farArea = R.measureArea(small.sketchOnPlane('XY', 0).face()); } catch { farArea = 0; }
  if (!(farArea > 1e-6)) throw new Error('Taper: the angle is too large for this profile, so the end away from the sketch plane would vanish.');
  const zPlane = flip ? z0 + h : z0, zFar = flip ? z0 : z0 + h;
  const out = base.sketchOnPlane('XY', zPlane).loftWith(small.sketchOnPlane('XY', zFar), { ruled: true }) as Replicad.Shape3D;
  if (!isValidSolid(out)) throw new Error('Taper produced a geometry the kernel reports as invalid (OpenCascade BRepCheck), so it was rejected. Try a smaller angle.');
  return out;
}

/** Loft between the first closed outline of two sketches drawn in the same sketch axes: section 1 at the sketch plane, section 2 at dz along the sketch normal. */
export function loftSolid(R: R, a: Entity[], b: Entity[], dz: number): Replicad.Shape3D {
  const ea = a.filter(valid)[0], eb = b.filter(valid)[0];
  if (!ea || !eb) throw new Error('Loft needs a closed shape in both sketches.');
  if (!Number.isFinite(dz) || Math.abs(dz) < 1e-9) throw new Error('Loft: the two sections must be on planes at different offsets.');
  const sa = profileSketch(R, ea).sketchOnPlane('XY', 0), sb = profileSketch(R, eb).sketchOnPlane('XY', dz);
  return sa.loftWith(sb, { ruled: false }) as Replicad.Shape3D;
}

/** Move a solid built in sketch space (x,y in the plane, z along the extrusion) onto its sketch plane. XY: unchanged. XZ: sketch x to X, sketch y to Z, extrusion to -Y. YZ: sketch x to Y, sketch y to Z, extrusion to +X (a cyclic permutation: 120 degrees about (1,1,1)). */
/** Sketch axis orientation: turn the sketch x axis by r*90 degrees about the plane normal, and f flips the plane normal (a half turn about the sketch x axis). Proper rotations only. Applied in sketch space, before the plane mapping. */
export function orientSolid(s: Replicad.Shape3D, o?: Orient): Replicad.Shape3D { let t: any = s; if (o?.r) t = t.rotate(90 * o.r, [0, 0, 0], [0, 0, 1]); if (o?.f) t = t.rotate(180, [0, 0, 0], [1, 0, 0]); return t; }
export function toPlane(s: Replicad.Shape3D, plane?: Plane): Replicad.Shape3D { return plane === 'XZ' ? (s as any).rotate(90, [0, 0, 0], [1, 0, 0]) : plane === 'YZ' ? (s as any).rotate(120, [0, 0, 0], [1, 1, 1]) : s; }
/** Sketch plane offset: move a solid built in sketch space along the sketch normal (z) before orientation and plane mapping. */
export const offZ = (s: Replicad.Shape3D, off?: number): Replicad.Shape3D => (off ? ((s as any).translate(0, 0, off) as Replicad.Shape3D) : s);
const span = (depth: number, dir: Dir | undefined, d2 = 0): [number, number] => (dir === 'flip' ? [-depth, depth] : dir === 'sym' ? [-depth / 2, depth] : dir === 'asym' ? [-d2, depth + d2] : [0, depth]);
const bb = (s: Replicad.Shape3D) => s.boundingBox.bounds as [number[], number[]];
const touches = (a: Replicad.Shape3D, b: Replicad.Shape3D, t = 1e-6) => { const A = bb(a), B = bb(b); return [0, 1, 2].every((k) => A[0][k] <= B[1][k] + t && B[0][k] <= A[1][k] + t); };
const vol = (R: R, s: Replicad.Shape3D) => R.measureVolume(s);
/** Move a solid or a picked point into the part's own sketch frame (XZ / YZ parts), and back. The modifiers work along
 * world Z, so a part standing on XZ would have its "vertical" edges and "top" face picked on the wrong axis. */
const intoFrame = (s: Replicad.Shape3D, P: Plane): Replicad.Shape3D => (P === 'XZ' ? (s as any).rotate(-90, [0, 0, 0], [1, 0, 0]) : P === 'YZ' ? (s as any).rotate(-120, [0, 0, 0], [1, 1, 1]) : s);
const outOfFrame = (s: Replicad.Shape3D, P: Plane): Replicad.Shape3D => (P === 'XZ' ? (s as any).rotate(90, [0, 0, 0], [1, 0, 0]) : P === 'YZ' ? (s as any).rotate(120, [0, 0, 0], [1, 1, 1]) : s);
const ptIntoFrame = (p: number[], P: Plane): number[] => (P === 'XZ' ? [p[0], p[2], -p[1]] : P === 'YZ' ? [p[1], p[2], p[0]] : p);

/** Apply features in order. Returns the resulting solid bodies. */
export function buildBodies(R: R, feats: Spec[], seed?: Replicad.Shape3D[]): Replicad.Shape3D[] {
  measure = (s) => R.measureVolume(s); planeAt = (z) => (R as any).makePlane('XY', z); mkPlane = (n, o) => (R as any).makePlane(n, o); isValidSolid = (s) => { const a = new ((R as any).getOC().BRepCheck_Analyzer)((s as any).wrapped, true, false); return a.IsValid_2 ? a.IsValid_2() : a.IsValid(); };
  let bodies: Replicad.Shape3D[] = [...(seed ?? [])];
  // The sketch plane each body was built on, so a modifier works in that body's own frame. null means the body was
  // fused from shapes built on different planes, so it has no single frame.
  let bpl: (Plane | null)[] = bodies.map(() => 'XY' as Plane);
  feats.forEach((f, i) => {
    if (f.sup) return; // suppressed: not built, the bodies from the features before it stand
    if (f.kind === 'hole') {
      if (!bodies.length) throw new Error(`Feature ${i + 1}: Hole needs an existing solid.`);
      const c = f.sketch[0]; if (!c || c.t !== 'circle' || !(c.r > 0)) throw new Error('Hole: diameter must be greater than 0.');
      // The hole is built in the part's own sketch frame and then mapped onto its plane, so a part sketched on XZ or YZ
      // is drilled perpendicular to that plane instead of along world Z. XY keeps the old behaviour exactly.
      const HP = f.hplane ?? f.plane ?? 'XY';
      const toSk = (q: number[]): number[] => (HP === 'XZ' ? [q[0], q[2], -q[1]] : HP === 'YZ' ? [q[1], q[2], q[0]] : q);
      const toW = (sh: Replicad.Shape3D): Replicad.Shape3D => (HP === 'XY' ? sh : toPlane(offZ(sh, f.off ?? 0), HP));
      const zr = bodies.map((b) => { const a = toSk(bb(b)[0]), z = toSk(bb(b)[1]); return [Math.min(a[2], z[2]), Math.max(a[2], z[2])]; });
      const hi = Math.max(...zr.map((q) => q[1])), lo = Math.min(...zr.map((q) => q[0]));
      const h = f.depth > 0 ? f.depth : hi - lo + 2; const z0 = hi - h + (f.depth > 0 ? 0 : 1);
      // Built fresh for every copy: a shape handed to cut() is consumed, so each pattern position needs its own tools.
      const buildTools = (ox: number, oy: number): Replicad.Shape3D[] => {
      const tools: Replicad.Shape3D[] = [R.makeCylinder(c.r, h, [c.c.x + ox, c.c.y + oy, z0], [0, 0, 1])];
      const ht = f.htype ?? 'simple';
      if (ht === 'cbore') {
        const r2 = (f.hd2 ?? 0) / 2, dep = f.hdep2 ?? 0;
        if (!(r2 > c.r + 1e-9)) throw new Error('Counterbore: the head diameter must be larger than the hole diameter.');
        if (!(dep > 0)) throw new Error('Counterbore: the head depth must be greater than 0.');
        tools.push(R.makeCylinder(r2, dep, [c.c.x + ox, c.c.y + oy, hi - dep], [0, 0, 1]));
      } else if (ht === 'threaded') {
        const pitch = f.pitch ?? 0;
        if (!(pitch >= 0.2)) throw new Error('Threaded hole: the pitch must be 0.2 mm or more.');
        // Depth 0 means through all: the thread spans the part thickness exactly, so it cuts the same wall as a hole
        // typed at that depth. The plain cylinder keeps its 2 mm overrun so the hole itself cuts cleanly.
        const th = f.depth > 0 ? h : hi - lo, tz = f.depth > 0 ? z0 : lo;
        if (pitch > th / 2) throw new Error('Threaded hole: the pitch must be at most half the depth, so at least two turns fit.');
        const td = Math.min(pitch * 0.55, c.r * 0.35), halfW = pitch * 0.32;
        const helix = (R as any).makeHelix(pitch, th, c.r);
        const prof = (R as any).draw([c.r - td * 0.5, -halfW]).lineTo([c.r + td, 0]).lineTo([c.r - td * 0.5, halfW]).close();
        const w = prof.sketchOnPlane('XZ', 0).face().outerWire();
        const rawSweep = (R as any).genericSweep(w, helix, { transitionMode: 'right' }) as Replicad.Shape3D;
        const clip = (R as any).makeCylinder(c.r + td + 2, th) as Replicad.Shape3D;
        const sweep = rawSweep.intersect(clip).translate(c.c.x + ox, c.c.y + oy, tz) as Replicad.Shape3D;
        tools.push(sweep);
      } else if (ht === 'csink') {
        const r2 = (f.hd2 ?? 0) / 2, ang = f.hang ?? 90;
        if (!(r2 > c.r + 1e-9)) throw new Error('Countersink: the head diameter must be larger than the hole diameter.');
        if (!(ang > 10) || ang >= 180) throw new Error('Countersink: the angle must be between 10 and 180 degrees.');
        const ch = (r2 - c.r) / Math.tan((ang / 2) * Math.PI / 180);
        const prof: any = R.draw([0, 0]).lineTo([c.r, 0]).lineTo([r2, ch]).lineTo([0, ch]).close();
        tools.push((prof.sketchOnPlane('XZ').revolve([0, 0, 1]) as any).translate(c.c.x + ox, c.c.y + oy, hi - ch) as Replicad.Shape3D);
      } else if (ht !== 'simple') throw new Error('Hole: the type must be simple, counterbore or countersink.');
      return tools.map(toW);
      };
      // A hole pattern repeats the same cut at each position: a rectangular grid, or copies around the Z axis.
      const offs: [number, number][] = [];
      if (f.pat === 'circ') {
        const n = f.pcn ?? 4, ang = f.pang ?? 360;
        if (!Number.isInteger(n) || n < 2 || n > 50) throw new Error('Hole pattern: the circular count must be a whole number from 2 to 50.');
        if (!isFinite(ang) || ang <= 0 || ang > 360) throw new Error('Hole pattern: the total angle must be more than 0 and at most 360 degrees.');
        const step = ang >= 360 ? 360 / n : ang / (n - 1);
        for (let k = 0; k < n; k++) {
          const a = (k * step) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
          offs.push([c.c.x * ca - c.c.y * sa - c.c.x, c.c.x * sa + c.c.y * ca - c.c.y]);
        }
      } else {
        const pcx = f.pcn ?? 1, pcy = f.pcn2 ?? 1, psx = f.psp ?? 0, psy = f.psp2 ?? 0;
        if (!Number.isInteger(pcx) || pcx < 1 || pcx > 50 || !Number.isInteger(pcy) || pcy < 1 || pcy > 50) throw new Error('Hole pattern: the copies must be whole numbers from 1 to 50.');
        if (!isFinite(psx) || !isFinite(psy)) throw new Error('Hole pattern: the spacing must be a number.');
        if ((pcx > 1 || pcy > 1) && psx === 0 && psy === 0) throw new Error('Hole pattern: with more than one copy, at least one spacing must not be 0.');
        for (let ix = 0; ix < pcx; ix++) for (let iy = 0; iy < pcy; iy++) offs.push([ix * psx, iy * psy]);
      }
      const probe = toW(R.makeCylinder(c.r, h, [c.c.x, c.c.y, z0], [0, 0, 1]));
      const allTools: Replicad.Shape3D[] = [];
      for (const [ox, oy] of offs) allTools.push(...buildTools(ox, oy));
      const out: Replicad.Shape3D[] = []; const opl: (Plane | null)[] = []; let changed = false;
      bodies.forEach((b, k) => { if (!touches(b, probe)) { out.push(b); opl.push(bpl[k]); return; } let r = b; for (const t of allTools) r = r.cut(t); if (Math.abs(vol(R, b) - vol(R, r)) > 1e-6) changed = true; out.push(r); opl.push(bpl[k]); });
      if (!changed) throw new Error('Hole: the hole is not on the solid (check the X/Y position).');
      bodies = out; bpl = opl; return;
    }
    if (f.kind === 'import') {
      const im = f.shapes ?? [];
      if (!im.length) throw new Error(`Feature ${i + 1}: Import has no solid in that STEP file.`);
      bodies = bodies.concat(im); bpl = [...bpl, ...im.map(() => 'XY' as Plane)]; return;
    }
    if (f.kind === 'mirror') {
      if (!bodies.length) throw new Error(`Feature ${i + 1}: Mirror needs an existing solid.`);
      const mpl = f.plane ?? 'XY', moff = f.off ?? 0;
      if (!isFinite(moff) || Math.abs(moff) > 10000) throw new Error('Mirror: the plane offset must be a number between -10000 and 10000 mm.');
      const out: Replicad.Shape3D[] = []; const opl: (Plane | null)[] = [];
      bodies.forEach((b, k) => {
        const m = (b as any).clone().mirror(mpl) as Replicad.Shape3D;
        const moved = moff ? ((m as any).translate(...(mpl === 'XY' ? [0, 0, 2 * moff] : mpl === 'YZ' ? [2 * moff, 0, 0] : [0, -2 * moff, 0])) as Replicad.Shape3D) : m;
        if (f.keep !== false) { out.push(b); opl.push(bpl[k]); }
        out.push(moved); opl.push(bpl[k]);
      });
      bodies = out; bpl = opl; return;
    }
    if (f.kind === 'pattern') {
      if (!bodies.length) throw new Error(`Feature ${i + 1}: Pattern needs an existing solid.`);
      const pat = f.pat ?? 'rect';
      const whole = (v: number | undefined, d: number, lo: number, hi: number) => { const n = v ?? d; if (!Number.isInteger(n) || n < lo || n > hi) throw new Error(`Pattern: the counts must be whole numbers from ${lo} to ${hi}.`); return n; };
      const out: Replicad.Shape3D[] = []; const opl: (Plane | null)[] = [];
      if (pat === 'rect') {
        const nx = whole(f.pcn, 2, 1, 50), ny = whole(f.pcn2, 1, 1, 50), dx = f.psp ?? 0, dy = f.psp2 ?? 0;
        if (!isFinite(dx) || !isFinite(dy)) throw new Error('Pattern: the spacing must be a number.');
        if (nx === 1 && ny === 1) throw new Error('Pattern: at least one direction needs 2 copies or more.');
        if (nx * ny * bodies.length > 200) throw new Error('Pattern: that would make more than 200 solids.');
        bodies.forEach((b, k) => { for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) { out.push(ix === 0 && iy === 0 ? b : ((b as any).clone().translate(ix * dx, iy * dy, 0) as Replicad.Shape3D)); opl.push(bpl[k]); } });
        bodies = out; bpl = opl; return;
      }
      if (pat !== 'circ') throw new Error('Pattern: the type must be rectangular or circular.');
      const n = whole(f.pcn, 4, 2, 100), ang = f.pang ?? 360;
      if (!isFinite(ang) || ang === 0 || Math.abs(ang) > 360) throw new Error('Pattern: the total angle must be a number between -360 and 360, and not 0.');
      if (n * bodies.length > 200) throw new Error('Pattern: that would make more than 200 solids.');
      bodies.forEach((b, k0) => { for (let k = 0; k < n; k++) { out.push(k === 0 ? b : ((b as any).clone().rotate((k * ang) / n, [0, 0, 0], [0, 0, 1]) as Replicad.Shape3D)); opl.push(bpl[k0]); } });
      bodies = out; bpl = opl; return;
    }
    if (f.kind === 'combine') {
      if (bodies.length < 2) throw new Error(`Feature ${i + 1}: Combine needs at least two separate solids. Create a second New Solid first.`);
      const nb = bodies.length, ti = f.tgt ?? 1, wi = f.tool ?? 2;
      if (!Number.isInteger(ti) || !Number.isInteger(wi) || ti < 1 || wi < 1 || ti > nb || wi > nb) throw new Error(`Combine: the body numbers must be whole numbers from 1 to ${nb}.`);
      if (ti === wi) throw new Error('Combine: the target body and the tool body must be different bodies.');
      const cop = f.op ?? 'join';
      if (cop !== 'join' && cop !== 'cut' && cop !== 'intersect') throw new Error('Combine: the operation must be Join, Subtract or Intersect.');
      const t = bodies[ti - 1], w = bodies[wi - 1];
      if (cop === 'join' && !touches(t, w)) throw new Error('Combine: Join: the two bodies must touch or overlap.');
      let res: Replicad.Shape3D;
      try { res = cop === 'join' ? t.fuse(w) : cop === 'cut' ? t.cut(w) : t.intersect(w); }
      catch { throw new Error('Combine: the geometry kernel could not combine these two bodies.'); }
      if (!isValidSolid(res)) throw new Error('Combine: the kernel produced an invalid solid.');
      const vt = vol(R, t);
      if (cop === 'cut' && !(vol(R, res) < vt - 1e-6)) throw new Error('Combine: Subtract: the tool body does not overlap the target body, so nothing was removed.');
      if (cop === 'intersect' && !(vol(R, res) > 1e-6)) throw new Error('Combine: Intersect: the two bodies do not overlap, so the result is empty.');
      const out: Replicad.Shape3D[] = []; const opl: (Plane | null)[] = [];
      bodies.forEach((b, k) => { if (k === wi - 1) return; out.push(k === ti - 1 ? res : b); opl.push(bpl[k]); });
      bodies = out; bpl = opl; return;
    }
    if (f.kind === 'split') {
      if (!bodies.length) throw new Error(`Feature ${i + 1}: Split needs an existing solid.`);
      bodies = bodies.map((b) => splitBody(b, f.plane ?? 'XY', f.off ?? 0, f.side ?? 'low'));
      return;
    }
    if (f.kind === 'rib') {
      if (!bodies.length) throw new Error(`Feature ${i + 1}: Rib needs an existing solid.`);
      const ln = f.sketch.find((e) => e.t === 'line') as unknown as { a: { x: number; y: number }; b: { x: number; y: number } } | undefined;
      if (!ln) throw new Error('Rib: the sketch needs one straight line.');
      const w = f.rw ?? 0;
      if (typeof w !== 'number' || !isFinite(w) || !(w > 0)) throw new Error('Rib: the wall width must be greater than 0.');
      if (!(f.depth > 0)) throw new Error('Rib: the height must be greater than 0.');
      const dx = ln.b.x - ln.a.x, dy = ln.b.y - ln.a.y, L = Math.hypot(dx, dy);
      if (!(L > 1e-6)) throw new Error('Rib: the line has no length.');
      const nx = (-dy / L) * (w / 2), ny = (dx / L) * (w / 2);
      const raw = (R as any).draw([ln.a.x + nx, ln.a.y + ny]).lineTo([ln.b.x + nx, ln.b.y + ny]).lineTo([ln.b.x - nx, ln.b.y - ny]).lineTo([ln.a.x - nx, ln.a.y - ny]).close().sketchOnPlane('XY', 0).extrude(f.depth) as Replicad.Shape3D;
      const rs = toPlane(orientSolid(offZ(raw, f.off), f.orient), f.plane);
      let acc = rs; const rest: Replicad.Shape3D[] = []; const rpl: (Plane | null)[] = []; const jpl: (Plane | null)[] = [];
      bodies.forEach((b, k) => { if (touches(b, acc)) { acc = acc.fuse(b); jpl.push(bpl[k]); } else { rest.push(b); rpl.push(bpl[k]); } });
      if (!jpl.length) throw new Error('Rib: the wall must touch the part. Move the line so the wall reaches a solid.');
      const rp = f.plane ?? 'XY';
      bodies = [...rest, acc]; bpl = [...rpl, jpl.every((q) => q === rp) ? rp : null]; return;
    }
    if (f.kind === 'thread') {
      const c = f.sketch.find((e) => e.t === 'circle') as unknown as { c: { x: number; y: number }; r: number } | undefined;
      if (!c || !c.c) throw new Error('Thread: the finished sketch needs one circle. Its diameter is the thread diameter.');
      const r = c.r, len = f.depth, pitch = f.pitch ?? 0;
      if (!(r > 0)) throw new Error('Thread: the circle radius must be greater than 0.');
      if (!(len > 0) || !isFinite(len)) throw new Error('Thread: the length must be greater than 0.');
      if (!(pitch >= 0.2) || !isFinite(pitch)) throw new Error('Thread: the pitch must be 0.2 mm or more.');
      if (pitch > len / 2) throw new Error('Thread: the pitch must be at most half the length, so at least two turns fit.');
      if (len > 500) throw new Error('Thread: the length must be 500 mm or less.');
      const op = f.op ?? 'new';
      if (op === 'intersect') throw new Error('Thread: use New Solid, Join or Cut.');
      if (op === 'cut' && !bodies.length) throw new Error('Thread: Cut needs an existing solid to cut into.');
      const td = Math.min(pitch * 0.55, r * 0.35), halfW = pitch * 0.32;
      const helix = (R as any).makeHelix(pitch, len, r);
      const prof = (R as any).draw([r - td * 0.5, -halfW]).lineTo([r + td, 0]).lineTo([r - td * 0.5, halfW]).close();
      const w = prof.sketchOnPlane('XZ', 0).face().outerWire();
      const rawSweep = (R as any).genericSweep(w, helix, { transitionMode: 'right' }) as Replicad.Shape3D;
      const cyl = (R as any).makeCylinder(r, len) as Replicad.Shape3D;
      // the profile is swept past both ends of the helix; clip it back to the shaft length
      const sweep = rawSweep.intersect((R as any).makeCylinder(r + td + 2, len) as Replicad.Shape3D);
      const place = (sh: Replicad.Shape3D) => toPlane(orientSolid(offZ((sh as any).translate(c.c.x, c.c.y, 0) as Replicad.Shape3D, f.off), f.orient), f.plane);
      if (op === 'cut') {
        const threadedHole = cyl.cut(sweep);
        bodies = bodies.map((b) => b.cut(place(threadedHole)));
        return;
      }
      const placed = place(cyl.fuse(sweep));
      if (op === 'join' && bodies.length) {
        let acc = placed; const rest: Replicad.Shape3D[] = []; const rpl: (Plane | null)[] = []; const jpl: (Plane | null)[] = [];
        bodies.forEach((b, k) => { if (touches(b, acc)) { acc = acc.fuse(b); jpl.push(bpl[k]); } else { rest.push(b); rpl.push(bpl[k]); } });
        if (!jpl.length) throw new Error('Thread: Join needs the threaded shaft to touch the part.');
        const tp = f.plane ?? 'XY';
        bodies = [...rest, acc]; bpl = [...rpl, jpl.every((q) => q === tp) ? tp : null]; return;
      }
      bodies.push(placed); bpl.push(f.plane ?? 'XY'); return;
    }
    if (f.kind === 'direct') {
      if (!bodies.length) throw new Error(`Feature ${i + 1}: Direct needs an existing solid.`);
      const mv = f.mv;
      if (!Array.isArray(mv) || mv.length !== 3 || !mv.every((v) => typeof v === 'number' && isFinite(v))) throw new Error('Direct: the move must be three numbers (X, Y and Z in mm).');
      if (mv.every((v) => Math.abs(v) < 1e-9)) throw new Error('Direct: the move is 0, 0, 0, so nothing would change.');
      if (mv.some((v) => Math.abs(v) > 100000)) throw new Error('Direct: each move must be between -100000 and 100000 mm.');
      bodies = bodies.map((b) => (b as any).clone().translate(mv[0], mv[1], mv[2]) as Replicad.Shape3D);
      return;
    }
    if (f.kind === 'thicken') {
      if (!bodies.length) throw new Error(`Feature ${i + 1}: Thicken/Offset needs an existing solid.`);
      const d = f.depth;
      if (typeof d !== 'number' || !isFinite(d) || Math.abs(d) < 1e-6) throw new Error('Thicken/Offset: the distance must be a number other than 0.');
      if (Math.abs(d) > 10000) throw new Error('Thicken/Offset: the distance must be between -10000 and 10000 mm.');
      bodies = bodies.map((b, k) => {
        let o: Replicad.Shape3D | null = null;
        try { o = (R as any).makeOffset((b as any).clone(), d) as Replicad.Shape3D; } catch { o = null; }
        if (!o) throw new Error(`Thicken/Offset: body ${k + 1} cannot be offset by ${d} mm (the distance is larger than the body, or a face cannot be moved).`);
        if (!(vol(R, o) > 1e-6)) throw new Error(`Thicken/Offset: body ${k + 1} would disappear at ${d} mm, so nothing was changed.`);
        return o;
      });
      return;
    }
    if (f.kind === 'fillet' || f.kind === 'chamfer' || f.kind === 'shell' || f.kind === 'draft') {
      const nm = f.kind === 'fillet' ? 'Fillet' : f.kind === 'chamfer' ? 'Chamfer' : f.kind === 'shell' ? 'Shell' : 'Draft';
      if (!bodies.length) throw new Error(`Feature ${i + 1}: ${nm} needs an existing solid.`);
      if (f.kind !== 'draft' && !(f.depth > 0)) throw new Error(`${nm}: the size must be greater than 0.`);
      // Every body is modified in its own sketch frame, so a part whose solids were sketched on different planes works.
      // A body fused from shapes on different planes has no single frame: the shorthand edge sets and Draft are refused
      // on it, while edges and faces you pick in the 3D view still work (a pick matches the same edge in any frame).
      const shorthand = f.kind !== 'draft' && (f.edges ?? 'all') !== 'picked';
      bodies = bodies.map((b, k) => {
        const P = bpl[k] ?? null;
        if (P === null) {
          if (f.kind === 'draft' || shorthand) throw new Error(f.kind === 'draft'
            ? `${nm}: body ${k + 1} is fused from shapes sketched on different planes, so it has no single bottom face to keep as the neutral plane. Apply Draft before joining them.`
            : `${nm}: body ${k + 1} is fused from shapes sketched on different planes, so the "${f.edges ?? 'all'}" edge choice has no single meaning on it. Pick the edges in the 3D view instead.`);
          return modify(b, f, nm);
        }
        if (P === 'XY') return modify(b, f, nm);
        const fIn: Spec = { ...f, epick: (f.epick ?? []).map((q) => ptIntoFrame(q, P)), fpick: (f.fpick ?? []).map((q) => ptIntoFrame(q, P)) };
        return outOfFrame(modify(intoFrame(b, P), fIn, nm), P);
      });
      return;
    }
    if (f.kind === 'coil') { if ((f.op ?? 'new') !== 'new') throw new Error('Coil together with Join/Cut/Intersect is not supported yet.'); bodies.push(toPlane(orientSolid(offZ(coilSolid(R, f.sketch, f.pitch ?? 0, f.depth), f.off), f.orient), f.plane)); bpl.push(f.plane ?? 'XY'); return; }
    if (f.kind === 'revolve') {
      const ang = f.rang ?? 360;
      if (!isFinite(ang) || !(ang > 0) || ang > 360) throw new Error('Revolve: the angle must be more than 0 and at most 360 degrees.');
      if (f.thru) throw new Error('Through All works only with Extrude + Cut, and not with Asymmetric or To.');
      if (f.taper) throw new Error('Taper works only with Extrude.');
      let rax: RevolveAxis | undefined, prof = f.sketch;
      if (f.rax != null) {
        const ln = f.sketch[f.rax];
        if (!ln || ln.t !== 'line') throw new Error('Revolve: the picked axis is not a straight line in the sketch.');
        if (!(Math.hypot(ln.b.x - ln.a.x, ln.b.y - ln.a.y) > 1e-9)) throw new Error('Revolve: the picked axis line has no length.');
        rax = { ax: ln.a.x, ay: ln.a.y, bx: ln.b.x, by: ln.b.y };
        prof = f.sketch.filter((_, k) => k !== f.rax);
      }
      const s = toPlane(orientSolid(offZ(revolveSolid(R, prof, ang, rax), f.off), f.orient), f.plane);
      const op = f.op ?? 'new'; const n = `Feature ${i + 1}`;
      if (op === 'new') { bodies.push(s); bpl.push(f.plane ?? 'XY'); return; }
      { const r = combineInto(R, bodies, s, op, n, bpl, f.plane ?? 'XY'); bodies = r.shapes; bpl = r.planes; } return;
    }
    if (f.kind !== 'extrude' && f.kind !== 'sweep' && f.kind !== 'loft') throw new Error('Revolve together with Join/Cut/Intersect is not supported yet.');
    if (f.dir === 'asym' && !((f.depth2 ?? 0) >= 0)) throw new Error('Asymmetric: distance B must be 0 or more.');
    if (f.thru && !(f.kind === 'extrude' && (f.op ?? 'new') === 'cut' && f.dir !== 'asym' && f.dir !== 'to')) throw new Error('Through All works only with Extrude + Cut, and not with Asymmetric or To.');
    const taper = f.kind === 'extrude' && f.taper ? f.taper : 0;
    if (taper) {
      if (!isFinite(taper)) throw new Error('Taper: the angle must be a number.');
      if (taper < 0) throw new Error('Taper: only a positive angle is supported for now, where the end away from the sketch plane shrinks. A negative angle would need an outward offset, and the kernel rounds its corners.');
      if (taper < 0.01 || taper > 80) throw new Error('Taper: the angle must be between 0.01 and 80 degrees.');
      if (f.dir === 'sym' || f.dir === 'asym') throw new Error('Taper is not available with Symmetric or Asymmetric yet: use the normal direction or Flip.');
      if (f.thru) throw new Error('Taper is not available with Through All.');
    }
    let fdepth = f.depth;
    if (f.dir === 'to') {
      if (f.kind !== 'extrude') throw new Error('To works only with Extrude.');
      if (typeof f.to !== 'number' || !isFinite(f.to)) throw new Error('To: the plane position must be a number in mm.');
      const td = f.to - (f.off ?? 0);
      if (!(td > 0)) throw new Error('To: the plane must be above the sketch plane, so the value has to be larger than the sketch offset.');
      if (Math.abs(td) > 100000) throw new Error('To: that plane is too far from the sketch (limit 100000 mm).');
      fdepth = td;
    }
    if (f.thru) { if (!bodies.length) throw new Error(`Feature ${i + 1}: Cut needs an existing solid. Create a New Solid first.`); const M = Math.max(...bodies.flatMap((b) => bb(b).flat().map(Math.abs))); fdepth = 2 * (Math.sqrt(3) * M + Math.abs(f.off ?? 0) + 1); }
    const [z0, h] = span(fdepth, f.dir, f.depth2 ?? 0); const built = f.kind === 'sweep' ? sweepSolid(R, f.sketch, f.path ?? []) : f.kind === 'loft' ? loftSolid(R, f.sketch, f.s2 ?? [], f.depth) : taper ? extrudeTapered(R, f.sketch, h, z0, f.dir === 'flip', taper) : extrudeSolid(R, f.sketch, h, z0); const s = toPlane(orientSolid(offZ(built, f.off), f.orient), f.plane); const op = f.op ?? 'new'; const n = `Feature ${i + 1}`;
    if (op === 'new') { bodies.push(s); bpl.push(f.plane ?? 'XY'); return; }
    if (!bodies.length) throw new Error(`${n}: ${op === 'join' ? 'Join' : op === 'cut' ? 'Cut' : 'Intersect'} needs an existing solid. Create a New Solid first.`);
    { const r = combineInto(R, bodies, s, op, n, bpl, f.plane ?? 'XY'); bodies = r.shapes; bpl = r.planes; }
  });
  return bodies;
}

/** Join, Cut or Intersect one new solid with the bodies built so far. Shared by Extrude, Sweep, Loft and Revolve. */
function combineInto(R: R, bodies: Replicad.Shape3D[], s: Replicad.Shape3D, op: Op, n: string, bpl: (Plane | null)[], sPlane: Plane): { shapes: Replicad.Shape3D[]; planes: (Plane | null)[] } {
  if (!bodies.length) throw new Error(`${n}: ${op === 'join' ? 'Join' : op === 'cut' ? 'Cut' : 'Intersect'} needs an existing solid. Create a New Solid first.`);
  if (op === 'join') {
    let acc = s; const rest: Replicad.Shape3D[] = []; const rpl: (Plane | null)[] = []; const jpl: (Plane | null)[] = [];
    bodies.forEach((b, k) => { if (touches(b, acc)) { acc = acc.fuse(b); jpl.push(bpl[k]); } else { rest.push(b); rpl.push(bpl[k]); } });
    if (!jpl.length) throw new Error(`${n}: Join: the new shape must touch an existing solid.`);
    // the fused body keeps a single frame only if everything in it was sketched on the same plane
    const same = jpl.every((q) => q === sPlane);
    return { shapes: [...rest, acc], planes: [...rpl, same ? sPlane : null] };
  }
  const out: Replicad.Shape3D[] = []; const opl: (Plane | null)[] = []; let changed = false;
  bodies.forEach((b, k) => {
    if (!touches(b, s)) { if (op === 'cut') { out.push(b); opl.push(bpl[k]); } return; }
    const r = op === 'cut' ? b.cut(s) : b.intersect(s); const vb = vol(R, b), vr = vol(R, r);
    if (op === 'cut' ? Math.abs(vb - vr) > 1e-6 : vr > 1e-6) changed = true;
    if (vr > 1e-6) { out.push(r); opl.push(bpl[k]); }
  });
  if (!changed) throw new Error(`${n}: ${op === 'cut' ? 'Cut' : 'Intersect'}: the shape does not overlap any solid.${op === 'cut' ? ' The direction points away from the part: press the direction (flip) button and try again.' : ''}`);
  return { shapes: out, planes: opl };
}

let measure: (s: Replicad.Shape3D) => number = () => 0;
let planeAt: (z: number) => unknown = () => null;
let mkPlane: (name: string, off: number) => unknown = () => null;
let isValidSolid: (s: Replicad.Shape3D) => boolean = () => true;
const T = 1e-6;
/** The edges of a body that the picked world points sit on, so a picked edge can be handed to the kernel. Every edge
 * type is sampled along its length (a line, a circle, an arc, a spline), so a hole rim or a cylinder rim can be picked
 * as well as a straight edge. */
function edgesNear(b: Replicad.Shape3D, picks: number[][]): any[] {
  const near = (e: any, p: number[]) => {
    if (e.geomType === 'LINE') { // exact point-to-segment distance
      const a = e.startPoint, c = e.endPoint; const L2 = (c.x - a.x) ** 2 + (c.y - a.y) ** 2 + (c.z - a.z) ** 2;
      if (!(L2 > 1e-12)) return false;
      let t = ((p[0] - a.x) * (c.x - a.x) + (p[1] - a.y) * (c.y - a.y) + (p[2] - a.z) * (c.z - a.z)) / L2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(a.x + t * (c.x - a.x) - p[0], a.y + t * (c.y - a.y) - p[1], a.z + t * (c.z - a.z) - p[2]) < 0.4;
    }
    // Curves: sample the edge into a polyline and measure to the segments, not just to the sample points, so the
    // answer does not depend on where the click landed between samples.
    const pts: number[][] = [];
    for (let i = 0; i <= 32; i++) { try { const q: any = e.pointAt(i / 32); pts.push([q.x, q.y, q.z]); } catch { /* skip */ } }
    const seg = (a: number[], c: number[]) => { const L2 = (c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2 + (c[2] - a[2]) ** 2; if (!(L2 > 1e-12)) return Math.hypot(a[0] - p[0], a[1] - p[1], a[2] - p[2]); let t = ((p[0] - a[0]) * (c[0] - a[0]) + (p[1] - a[1]) * (c[1] - a[1]) + (p[2] - a[2]) * (c[2] - a[2])) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(a[0] + t * (c[0] - a[0]) - p[0], a[1] + t * (c[1] - a[1]) - p[1], a[2] + t * (c[2] - a[2]) - p[2]); };
    let best = 1e9;
    for (let i = 1; i < pts.length; i++) { const d = seg(pts[i - 1], pts[i]); if (d < best) best = d; }
    if (pts.length === 1) best = Math.hypot(pts[0][0] - p[0], pts[0][1] - p[1], pts[0][2] - p[2]);
    return best < 0.4;
  };
  return (b.edges as any[]).filter((e) => picks.some((p) => near(e, p)));
}
/** The flat faces of a body that the picked world points sit on (measured to the face plane). */
function facesNear(b: Replicad.Shape3D, picks: number[][]): any[] {
  const out = (b.faces as any[]).filter((f) => f.geomType === 'PLANE' && picks.some((p) => { try { const c = f.center, n = f.normalAt(); return Math.abs((p[0] - c.x) * n.x + (p[1] - c.y) * n.y + (p[2] - c.z) * n.z) < 0.4; } catch { return false; } }));
  if (!out.length) throw new Error('none of the picked points landed on a flat face of this shape');
  return out;
}
/** Fillet / chamfer / shell one body. Edge sets: all edges, vertical (Z) edges, the edges on the top or bottom face plane, or the edges picked in the 3D view. */
function modify(b: Replicad.Shape3D, f: Spec, nm: string): Replicad.Shape3D {
  if (f.kind === 'draft') return draftBody(b, f);
  const [lo, hi] = bb(b); const z = f.edges === 'bottom' ? lo[2] : hi[2]; const k = f.edges ?? 'all';
  const picks = f.epick ?? []; const fpicks = f.fpick ?? [];
  if (k === 'picked' && !(f.kind === 'shell' ? fpicks.length : picks.length)) throw new Error(f.kind === 'shell' ? `${nm}: no face was picked in the 3D view. Click the face that stays open first, or choose another Edges option.` : `${nm}: no edge was picked in the 3D view. Click the edges first, or choose another Edges option.`);
  const sel = k === 'picked' ? (fr: any) => fr.inList(edgesNear(b, picks)) : k === 'all' ? undefined : (e: any) => (k === 'vertical' ? e.inDirection('Z') : e.inPlane('XY', z));
  const v0 = measure(b);
  const out = (() => { try {
    if (f.kind === 'shell') return (b as any).shell(f.depth, k === 'picked' ? (fc: any) => fc.inList(facesNear(b, fpicks)) : (fc: any) => fc.inPlane('XY', k === 'bottom' ? lo[2] : hi[2])) as Replicad.Shape3D;
    return (f.kind === 'fillet' ? (b as any).fillet(f.depth, sel) : (b as any).chamfer(f.depth, sel)) as Replicad.Shape3D;
  } catch (e) { const em = String((e as Error)?.message ?? ''); if (/landed on a flat face/.test(em)) throw new Error(`${nm}: none of the picked points landed on a flat face of this shape. Pick the face again on the current model.`); if (/no edge was selected/.test(em)) throw new Error(`${nm}: none of the picked points landed on an edge of this shape. Pick the edges again on the current model.`); throw new Error(`${nm} failed: the size is too large for this shape, or the selected edges do not exist.`); } })();
  if (f.kind === 'shell' && !(measure(out) < v0)) throw new Error('Shell did not remove material, so it was rejected.');
  if (!isValidSolid(out)) throw new Error(`${nm} produced a geometry the kernel reports as invalid (OpenCascade BRepCheck), so it was rejected. Try a different size or edges, or apply it before other features.`);
  if (!(Math.abs(measure(out) - v0) > 1e-6)) throw new Error(`${nm} had no effect on this shape (the geometry kernel could not apply it here). Try different edges or size.`);
  return out;
}
/** Split a body with a work plane and keep one side: 'low' is the part on the smaller side of the axis (below an XY plane, before an YZ or XZ plane), 'high' the other one. */
function splitBody(b: Replicad.Shape3D, plane: Plane, off: number, side: 'low' | 'high'): Replicad.Shape3D {
  if (!isFinite(off) || Math.abs(off) > 10000) throw new Error('Split: the plane offset must be a number between -10000 and 10000 mm.');
  const v0 = measure(b);
  let r: any;
  try { r = (b as any).split(mkPlane(plane, off)); }
  catch { throw new Error('Split: the geometry kernel could not split this solid with that plane.'); }
  const ax = plane === 'XY' ? 2 : plane === 'YZ' ? 0 : 1;
  const parts = [r?.positive, r?.negative].filter((x: any) => x && typeof x.boundingBox === 'object');
  if (parts.length < 2) throw new Error('Split: the plane does not cut through this solid, so nothing was split. Move the offset inside the part.');
  const sgn = plane === 'XZ' ? -1 : 1; // the XZ plane's normal is -Y, like the sketch planes
  const key = (s: any) => sgn * (s.boundingBox.bounds as number[][])[1][ax];
  parts.sort((a: any, c: any) => key(a) - key(c));
  const out = (side === 'high' ? parts[1] : parts[0]) as Replicad.Shape3D;
  if (!(measure(out) > 1e-6)) throw new Error('Split: the kept side would be empty.');
  if (!(Math.abs(measure(out) - v0) > 1e-6)) throw new Error('Split: the plane does not cut through this solid, so nothing was split. Move the offset inside the part.');
  if (!isValidSolid(out)) throw new Error('Split produced a geometry the kernel reports as invalid (OpenCascade BRepCheck), so it was rejected.');
  return out;
}

/** Draft: every flat side face (a planar face whose normal is horizontal) tilts by the angle, measured from the bottom face of the body, which stays as it is. A positive angle tilts the walls inward toward the top, a negative one outward. Curved side faces are left alone. */
function draftBody(b: Replicad.Shape3D, f: Spec): Replicad.Shape3D {
  const ang = f.depth;
  if (!isFinite(ang) || Math.abs(ang) < 0.01) throw new Error('Draft: the angle must be at least 0.01 degrees (it can be negative).');
  if (Math.abs(ang) > 50) throw new Error('Draft: the geometry kernel fails above 50 degrees, so the angle must be between -50 and 50.');
  const [lo] = bb(b);
  const upright = (fc: any) => { try { if (fc.geomType !== 'PLANE') return false; const n = fc.normalAt(); return Math.abs(n.z) < 1e-6; } catch { return false; } };
  let side: any[];
  if (f.fpick && f.fpick.length) {
    // Only the faces picked in the 3D view are tilted.
    side = facesNear(b, f.fpick).filter(upright);
    if (!side.length) throw new Error('Draft: the face you picked is horizontal (parallel to the bottom face), so there is nothing to tilt. Pick a side face.');
  } else {
    side = ((b as any).faces as any[]).filter(upright);
    if (!side.length) throw new Error('Draft: this solid has no flat side faces standing up from its bottom face, so there is nothing to draft. Curved side faces are not drafted yet.');
  }
  const v0 = measure(b);
  let out: Replicad.Shape3D;
  try { out = (b as any).draft(ang, (() => ({ find: () => side })) as any, planeAt(lo[2])) as Replicad.Shape3D; }
  catch { throw new Error('Draft failed: the geometry kernel could not draft these faces. Nothing was changed; try a smaller angle or apply Draft before the other features.'); }
  if (!(Math.abs(measure(out) - v0) > 1e-6)) throw new Error('Draft had no effect on this shape, so it was rejected.');
  if (!isValidSolid(out)) throw new Error('Draft produced a geometry the kernel reports as invalid (OpenCascade BRepCheck), so it was rejected. Try a smaller angle, or apply it before other features.');
  return out;
}
void T;
