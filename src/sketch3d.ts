import * as THREE from 'three';
import { Entity, outline } from './geometry';

export type PlaneId = 'XY' | 'XZ' | 'YZ';
export type OrientV = { r?: 0 | 1 | 2 | 3; f?: boolean };

/** Rotation that takes sketch-local axes (x right, y up, z = sketch normal) to world axes, as the kernel maps them. */
export function planeQuat(plane: PlaneId, orient: OrientV | undefined): THREE.Quaternion {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ((orient?.r ?? 0) * Math.PI) / 2);
  if (orient?.f) q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI));
  const qp = plane === 'XZ' ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2) : plane === 'YZ' ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2) : new THREE.Quaternion();
  return qp.clone().multiply(q);
}

export const sketchMat = new THREE.LineBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true });
export const pickMat = new THREE.LineBasicMaterial({ color: 0xff6a00, depthTest: false, transparent: true });

/** A sketch's 2D entities as 3D line segments on its plane, using the same mapping as the kernel. */
export function sketchGroup(ents: Entity[], plane: PlaneId, orient: OrientV | undefined, off: number | undefined, mat: THREE.LineBasicMaterial = sketchMat): THREE.Object3D | null {
  const seg: number[] = [];
  for (const e of ents) {
    if ((e as { t: string }).t === 'point') continue;
    const o = outline(e); if (o.length < 2) continue;
    const open = e.t === 'line' || e.t === 'arc';
    for (let i = 0; i < (open ? o.length - 1 : o.length); i++) { const a = o[i], b = o[(i + 1) % o.length]; seg.push(a.x, a.y, 0, b.x, b.y, 0); }
  }
  if (!seg.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seg), 3));
  const o3 = new THREE.LineSegments(g, mat);
  o3.userData.sk = true; o3.renderOrder = mat === sketchMat ? 3 : 4;
  const qt = planeQuat(plane, orient);
  o3.quaternion.copy(qt);
  o3.position.copy(new THREE.Vector3(0, 0, off ?? 0).applyQuaternion(qt));
  return o3;
}

type Tri = { z: number; shade: number; face: boolean; p: [number, number, number, number, number, number] };
export type RefStats = { tris: number; faceTris: number; edges: number; drawn: boolean };
const MAX_TRIS = 60000;
const edgeCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
let layer: HTMLCanvasElement | null = null; let layerKey = ''; let lastStats: RefStats = { tris: 0, faceTris: 0, edges: 0, drawn: false };
export const refStats = () => ({ ...lastStats });

/**
 * Paints the existing solid behind a sketch, seen along the sketch normal: shaded, dimmed, with the faces lying in the
 * sketch plane tinted. It is paint only: nothing here is a sketch entity, a snap target or a pick target.
 * `to` maps sketch-plane coordinates to canvas pixels. The shaded layer is cached until the view or the part changes.
 */
export function drawSolidRef(ctx: CanvasRenderingContext2D, geos: THREE.BufferGeometry[], plane: PlaneId, orient: OrientV | undefined, off: number, to: (p: { x: number; y: number }) => { x: number; y: number }, w: number, h: number, dpr: number): void {
  if (!geos.length) { lastStats = { tris: 0, faceTris: 0, edges: 0, drawn: false }; return; }
  const qi = planeQuat(plane, orient).invert();
  const o0 = to({ x: 0, y: 0 }), o1 = to({ x: 1, y: 0 });
  const key = [w, h, o0.x.toFixed(2), o0.y.toFixed(2), o1.x.toFixed(3), plane, orient?.r ?? 0, orient?.f ? 1 : 0, off, geos.map((g) => g.uuid + ':' + ((g.getAttribute('position') as THREE.BufferAttribute | undefined)?.count ?? 0)).join(',')].join('|');
  if (!layer) layer = document.createElement('canvas');
  if (key !== layerKey || layer.width !== w || layer.height !== h) {
    layer.width = w; layer.height = h; layerKey = key; lastStats = { tris: 0, faceTris: 0, edges: 0, drawn: false };
    const c = layer.getContext('2d')!; c.clearRect(0, 0, w, h);
    const tris: Tri[] = []; const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; const n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    let total = 0;
    for (const g of geos) { const pos = g.getAttribute('position') as THREE.BufferAttribute | undefined; if (pos) total += g.index ? g.index.count / 3 : pos.count / 3; }
    let edgeCount = 0;
    if (total <= MAX_TRIS) {
      for (const g of geos) {
        const pos = g.getAttribute('position') as THREE.BufferAttribute | undefined; if (!pos) continue; const idx = g.index; const nt = idx ? idx.count / 3 : pos.count / 3;
        for (let t = 0; t < nt; t++) {
          for (let k = 0; k < 3; k++) { const i = idx ? idx.getX(t * 3 + k) : t * 3 + k; v[k].set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyQuaternion(qi); }
          e1.subVectors(v[1], v[0]); e2.subVectors(v[2], v[0]); n.crossVectors(e1, e2); const len = n.length(); if (len < 1e-12) continue; n.divideScalar(len);
          if (n.z <= 1e-6) continue; // facing away from the viewer, or edge-on
          const face = n.z > 0.9999 && Math.abs(v[0].z - off) < 1e-4 && Math.abs(v[1].z - off) < 1e-4 && Math.abs(v[2].z - off) < 1e-4;
          const a = to(v[0]), b = to(v[1]), d = to(v[2]);
          tris.push({ z: (v[0].z + v[1].z + v[2].z) / 3, shade: n.z, face, p: [a.x, a.y, b.x, b.y, d.x, d.y] });
        }
      }
      tris.sort((a, b) => a.z - b.z);
      for (const t of tris) {
        const s = 0.55 + 0.4 * t.shade; const base = t.face ? [150, 190, 235] : [150, 160, 175];
        c.fillStyle = `rgb(${Math.round(base[0] * s)},${Math.round(base[1] * s)},${Math.round(base[2] * s)})`; c.strokeStyle = c.fillStyle; c.lineWidth = 0.6;
        c.beginPath(); c.moveTo(t.p[0], t.p[1]); c.lineTo(t.p[2], t.p[3]); c.lineTo(t.p[4], t.p[5]); c.closePath(); c.fill(); c.stroke();
      }
      lastStats.tris = tris.length; lastStats.faceTris = tris.filter((t) => t.face).length;
    }
    c.lineWidth = 1 * dpr; c.strokeStyle = 'rgba(70,85,105,0.75)'; c.beginPath();
    for (const g of geos) {
      let eg = edgeCache.get(g); if (!eg) { eg = new THREE.EdgesGeometry(g, 25); edgeCache.set(g, eg); }
      const pp = eg.getAttribute('position') as THREE.BufferAttribute; if (!pp || pp.count > 200000) continue;
      for (let i = 0; i + 1 < pp.count; i += 2) {
        v[0].set(pp.getX(i), pp.getY(i), pp.getZ(i)).applyQuaternion(qi); v[1].set(pp.getX(i + 1), pp.getY(i + 1), pp.getZ(i + 1)).applyQuaternion(qi);
        const a = to(v[0]), b = to(v[1]); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); edgeCount++;
      }
    }
    c.stroke(); lastStats.edges = edgeCount;
  }
  lastStats.drawn = true;
  ctx.save(); ctx.globalAlpha = 0.8; ctx.drawImage(layer, 0, 0); ctx.font = `${12 * dpr}px sans-serif`; ctx.fillStyle = '#34506f'; ctx.textAlign = 'right'; ctx.fillText(lastStats.faceTris ? 'Part shown dimmed behind the sketch. Blue: the face you sketch on.' : 'Part shown dimmed behind the sketch. The sketch plane is not on a face.', w - 10 * dpr, 20 * dpr); ctx.restore();
}

const faceMemo = new Map<string, boolean>();
/** True when none of the given solids has an outward flat face lying in the sketch plane, looking along the sketch normal. Used to say a face-sketch lost its face. */
export function faceGone(geos: THREE.BufferGeometry[], plane: PlaneId, orient: OrientV | undefined, off: number): boolean {
  const key = [plane, orient?.r ?? 0, orient?.f ? 1 : 0, off, geos.map((g) => g.uuid + ':' + ((g.getAttribute('position') as THREE.BufferAttribute | undefined)?.count ?? 0)).join(',')].join('|');
  const m = faceMemo.get(key); if (m !== undefined) return m;
  const qi = planeQuat(plane, orient).invert(); const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  let found = false;
  for (const g of geos) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute | undefined; if (!pos) continue; const idx = g.index; const nt = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < nt && !found; t++) {
      for (let k = 0; k < 3; k++) { const i = idx ? idx.getX(t * 3 + k) : t * 3 + k; v[k].set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyQuaternion(qi); }
      if (Math.abs(v[0].z - off) > 1e-4 || Math.abs(v[1].z - off) > 1e-4 || Math.abs(v[2].z - off) > 1e-4) continue;
      a.subVectors(v[1], v[0]); b.subVectors(v[2], v[0]); n.crossVectors(a, b); if (n.z > 1e-9) found = true; // only a face looking toward the sketch viewer counts
    }
    if (found) break;
  }
  if (faceMemo.size > 500) faceMemo.clear(); faceMemo.set(key, !found); return !found;
}

/** Point in polygon (even-odd). */
function inside(poly: { x: number; y: number }[], x: number, y: number): boolean {
  let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c;
}
function polyArea(poly: { x: number; y: number }[]): number { let s = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += (poly[j].x + poly[i].x) * (poly[j].y - poly[i].y); return Math.abs(s / 2); }
/** The innermost finished profile shape that contains the sketch-plane point, or the nearest outline within tol mm. -1 when none. */
export function profileAt(shapes: Entity[], x: number, y: number, tol: number): number {
  let best = -1, ba = Infinity;
  shapes.forEach((e, i) => {
    if ((e as { t: string }).t === 'point' || (e as { cn?: boolean }).cn) return;
    const o = outline(e); if (o.length < 3) return;
    let hit = inside(o, x, y);
    if (!hit) for (let k = 0; k < o.length; k++) { const a = o[k], b = o[(k + 1) % o.length]; const dx = b.x - a.x, dy = b.y - a.y; const l2 = dx * dx + dy * dy; const t = l2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0; if (Math.hypot(a.x + t * dx - x, a.y + t * dy - y) <= tol) { hit = true; break; } }
    if (hit) { const ar = polyArea(o); if (ar < ba) { ba = ar; best = i; } }
  });
  return best;
}

/** Which finished profile shapes are picked for the next Extrude. Reset whenever the pending sketch is a different array. */
let pickFor: Entity[] | null = null; let picked = new Set<number>();
export const pickedOf = (pending: Entity[] | null): number[] => (pending && pending === pickFor ? [...picked].sort((a, b) => a - b) : []);
export function togglePick(pending: Entity[], i: number): void { if (pickFor !== pending) { pickFor = pending; picked = new Set(); } if (i < 0) picked.clear(); else if (!picked.delete(i)) picked.add(i); }
export const clearPick = () => { pickFor = null; picked = new Set(); };

/** World ray to sketch-plane coordinates. */
export function rayToSketch(ray: THREE.Ray, plane: PlaneId, orient: OrientV | undefined, off: number): { x: number; y: number } | null {
  const qt = planeQuat(plane, orient); const n = new THREE.Vector3(0, 0, 1).applyQuaternion(qt); const o = new THREE.Vector3(0, 0, off).applyQuaternion(qt);
  const hit = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, o), new THREE.Vector3()); if (!hit) return null;
  const l = hit.applyQuaternion(qt.clone().invert()); return { x: l.x, y: l.y };
}

export type PickCtx = {
  getPending: () => Entity[] | null; setPending: (e: Entity[] | null) => void; getSrc: () => unknown; setSrc: (s: null | unknown) => void;
  getEditing: () => number | null; msg: (t: string) => void; after: () => void;
};
/**
 * Extrude of only the picked profile shapes: the picked shapes become the pending sketch for the duration of `run`.
 * When run consumed them, the unpicked shapes stay as the pending sketch (they are not thrown away); on failure everything is restored.
 */
/** Which shared sketch (skId) a pending sketch array belongs to. */
export const shareOf = new WeakMap<Entity[], string>();
export const newSkId = () => 'sk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export async function runWithPick(c: PickCtx, run: () => Promise<void>): Promise<void> {
  const full = c.getPending(); const ix = c.getEditing() === null ? pickedOf(full) : [];
  if (!full || !ix.length || ix.length >= full.length) { await run(); if (!c.getPending()) clearPick(); return; }
  const use = ix.map((i) => full[i]); const rest = full.filter((_, i) => !ix.includes(i)); const src = c.getSrc();
  const sid = shareOf.get(full) ?? newSkId(); shareOf.set(use, sid); c.setPending(use); c.setSrc(null);
  try { await run(); } finally {
    if (c.getPending() === null) { shareOf.set(rest, sid); c.setPending(rest); c.setSrc(null); clearPick(); c.after(); c.msg(`${document.getElementById('msg')?.textContent ?? ''} ${rest.length} unpicked shape${rest.length === 1 ? '' : 's'} of the sketch stay as the unfinished sketch, ready to extrude.`); }
    else { c.setPending(full); c.setSrc(src); }
  }
}

export type PickDeps = { el: HTMLElement; camera: THREE.Camera; can: () => boolean; pending: () => Entity[] | null; at: () => { plane: PlaneId; orient: OrientV | undefined; off: number }; redraw: () => void; msg: (t: string) => void };
/** Click a finished profile shape in the 3D view to pick it for Extrude. Click it again to unpick; click empty space to clear. */
export function installProfilePick(d: PickDeps): void {
  let down: { x: number; y: number } | null = null;
  d.el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  d.el.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || !d.can()) return;
    const pend = d.pending(); if (!pend) return; const r = d.el.getBoundingClientRect();
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), d.camera);
    const a = d.at(); const pt = rayToSketch(rc.ray, a.plane, a.orient, a.off); if (!pt) return;
    const tol = Math.max(0.3, d.camera.position.length() * 0.012);
    const i = profileAt(pend, pt.x, pt.y, tol); const had = pickedOf(pend).length;
    if (i < 0) { if (!had) return; togglePick(pend, -1); d.msg('Profile pick cleared: Extrude will use the whole sketch.'); }
    else { togglePick(pend, i); const n = pickedOf(pend).length; d.msg(n ? `${n} of ${pend.length} sketch shape${pend.length === 1 ? '' : 's'} picked (orange). Extrude uses only the picked shapes; the others stay as the unfinished sketch. Click a picked shape again to unpick it.` : 'Profile pick cleared: Extrude will use the whole sketch.'); }
    d.redraw();
  });
}

/** A saved Work Plane drawn as a translucent amber square at its own offset. */
export function wpMesh(p: PlaneId, off: number, half = 30): THREE.Group {
  const g = new THREE.Group(); g.userData.wp = true;
  const geo = new THREE.PlaneGeometry(half * 2, half * 2);
  g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xe8a33a, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xb8862b, transparent: true, opacity: 0.85 })));
  if (p === 'YZ') { g.rotation.y = Math.PI / 2; g.position.x = off; }
  else if (p === 'XZ') { g.rotation.x = Math.PI / 2; g.position.y = -off; }
  else g.position.z = off;
  return g;
}
