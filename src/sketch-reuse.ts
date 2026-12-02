import * as THREE from 'three';
import { Entity, Feature, outline } from './geometry';
import { PlaneId, OrientV, rayToSketch, shareOf, newSkId } from './sketch3d';

/** A feature that was made from a sketch other features also use carries the same optional skId. */
export function tagShare(fs: Feature[], ed: number | null, pend: Entity[] | null, old: Feature | null): void {
  const f = fs[ed !== null ? ed : fs.length - 1]; if (!f) return;
  const id = (pend && shareOf.get(pend)) || old?.skId; if (id) f.skId = id;
}
export const cleanSk = <T extends { skId?: unknown }>(g: T): T => { if (typeof g.skId !== 'string' || !/^[\w-]{1,40}$/.test(g.skId)) delete g.skId; return g; };
/** Adds skId to the saved features (same order as `fs`). Files with no shared sketch come out unchanged. */
export function withSkIds(json: string, fs: Feature[]): string {
  if (!fs.some((f) => f.skId)) return json;
  const d = JSON.parse(json); (d.features as { skId?: string }[]).forEach((o, i) => { if (fs[i]?.skId) o.skId = fs[i].skId; }); return JSON.stringify(d);
}
const firstOf = (fs: Feature[], i: number) => (fs[i].skId ? fs.findIndex((x) => x.skId === fs[i].skId) : i);
export const sketchLabel = (fs: Feature[], i: number): string => { const j = firstOf(fs, i); return j < i ? `Sketch${i + 1}  (same sketch as Sketch${j + 1})` : `Sketch${i + 1}`; };
/** For the first feature of a shared sketch: the line listing every feature that uses it. */
export function sharedNote(fs: Feature[], i: number, name: (f: Feature) => string): string | null {
  const f = fs[i]; if (!f.skId || firstOf(fs, i) !== i) return null;
  const u = fs.map((x, k) => (x.skId === f.skId ? `${name(x)}${k + 1}` : '')).filter(Boolean); return u.length > 1 ? `Shared by ${u.join(', ')}` : null;
}
const dist = (shapes: Entity[], x: number, y: number): number => {
  let best = Infinity;
  for (const e of shapes) {
    if ((e as { t: string }).t === 'point' || (e as { cn?: boolean }).cn) continue;
    const o = outline(e); const closed = o.length > 2;
    for (let k = 0; k < o.length - (closed ? 0 : 1); k++) { const a = o[k], b = o[(k + 1) % o.length]; const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy; const t = l2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0; best = Math.min(best, Math.hypot(a.x + t * dx - x, a.y + t * dy - y)); }
  }
  return best;
};
export type ReuseDeps = { el: HTMLElement; camera: THREE.Camera; can: () => boolean; features: () => Feature[]; open: (ents: Entity[], f: Feature) => void; msg: (t: string) => void; name: (f: Feature) => string };
/** Click the yellow curves of an already used sketch in the 3D view: that sketch comes back as the unfinished sketch so more of it can be picked and extruded. */
export function installSketchReuse(d: ReuseDeps): void {
  let down: { x: number; y: number } | null = null;
  d.el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  d.el.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || !d.can()) return;
    const fs = d.features(); const r = d.el.getBoundingClientRect();
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), d.camera);
    const tol = Math.max(0.3, d.camera.position.length() * 0.012); let hit = -1, bd = tol;
    fs.forEach((f, i) => { if (f.sup || !f.sketch?.length || f.kind === 'import') return; const p = rayToSketch(rc.ray, (f.plane ?? 'XY') as PlaneId, f.orient as OrientV | undefined, f.off ?? 0); if (!p) return; const v = dist(f.sketch, p.x, p.y); if (v <= bd) { bd = v; hit = i; } });
    if (hit < 0) return;
    const h = fs[hit]; const same = (x: Feature) => (h.skId ? x.skId === h.skId : x === h) && (x.plane ?? 'XY') === (h.plane ?? 'XY') && (x.off ?? 0) === (h.off ?? 0) && JSON.stringify(x.orient ?? {}) === JSON.stringify(h.orient ?? {});
    const group = fs.filter(same); const id = h.skId ?? newSkId(); group.forEach((x) => { x.skId = id; });
    const ents = JSON.parse(JSON.stringify(group.flatMap((x) => x.sketch))) as Entity[]; shareOf.set(ents, id);
    d.open(ents, h);
    d.msg(`${d.name(h)}${hit + 1}'s sketch is open again (${ents.length} shape${ents.length === 1 ? '' : 's'}, shared by ${group.length} feature${group.length === 1 ? '' : 's'}). Click shapes to pick them (orange), then Extrude: the new feature is made from this same sketch.`);
  });
}
