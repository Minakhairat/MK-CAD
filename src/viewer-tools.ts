// 3D view commands that live outside main.ts: the Inspect > Measure tool and the Navigate buttons
// (Orbit / Pan / Zoom drag modes and Look At). They only read the scene and move the camera; they never
// touch the model, so nothing here can change a saved part.
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type ViewerDeps = {
  v3: HTMLCanvasElement;
  camera3: THREE.PerspectiveCamera;
  controls: OrbitControls;
  group: THREE.Group;
  renderer: THREE.WebGLRenderer;
  msg: (t: string) => void;
  hasPart: () => boolean;
  isModel: () => boolean;
};

export type Measure = { a: number[]; b: number[]; d: number; dx: number; dy: number; dz: number; snapped: [boolean, boolean] };

export function installViewerTools(d: ViewerDeps) {
  const { v3, camera3, controls, group, msg } = d;
  const byId = (id: string) => document.getElementById(id);
  // One pointerdown record for every pick in this module (a drag must not count as a click).
  let down: { x: number; y: number } | null = null;
  v3.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  const isClick = (e: PointerEvent) => !!down && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 5;
  const rayAt = (e: PointerEvent) => {
    const r = v3.getBoundingClientRect(); const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera3);
    group.updateMatrixWorld(true);
    return { rc, hit: rc.intersectObjects(group.children.filter((o) => (o as THREE.Mesh).isMesh), false)[0] };
  };

  // ---------- Inspect: Measure ----------
  // Two clicks give the distance and the X, Y and Z differences. A click near a corner snaps to that corner
  // (a mesh vertex), so a corner-to-corner distance is the model's number, not a pixel guess.
  let measOn = false; let measPts: number[][] = []; let lastMeasure: Measure | null = null;
  const fmt3 = (p: number[]) => p.map((v) => v.toFixed(3)).join(', ');
  /** The mesh vertex nearest the click within 8 screen pixels, else the exact point under the mouse. */
  const snapToVertex = (hit: THREE.Intersection | null, px: number, py: number): { p: number[]; snapped: boolean } => {
    const r = v3.getBoundingClientRect(); const v = new THREE.Vector3(); let best: number[] | null = null; let bd = 8;
    group.updateMatrixWorld(true);
    for (const o of group.children) {
      const m = o as THREE.Mesh; if (!m.isMesh) continue;
      const pos = (m.geometry as THREE.BufferGeometry).getAttribute('position'); if (!pos || pos.count > 200000) continue;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos as THREE.BufferAttribute, i).applyMatrix4(m.matrixWorld);
        const q = v.clone().project(camera3);
        const sx = r.left + ((q.x + 1) / 2) * r.width, sy = r.top + ((1 - q.y) / 2) * r.height;
        const dd = Math.hypot(sx - px, sy - py); if (dd < bd) { bd = dd; best = [v.x, v.y, v.z]; }
      }
    }
    if (best) return { p: best, snapped: true };
    return hit ? { p: [hit.point.x, hit.point.y, hit.point.z], snapped: false } : { p: [], snapped: false };
  };
  const measureBtn = byId('measure');
  if (measureBtn) measureBtn.onclick = () => {
    if (!d.isModel()) { msg('Measure works in the 3D model view. Finish the sketch first.'); return; }
    if (!d.hasPart()) { msg('Measure: there is no part yet. Make a feature first.'); return; }
    measOn = true; measPts = []; msg('Measure: click the first point on the part. It snaps to a corner when you click near one.');
  };
  v3.addEventListener('pointerup', (e) => {
    if (!measOn || !isClick(e)) return;
    const { hit } = rayAt(e);
    // A click exactly on a corner or an edge line can graze past every triangle, so try the corner snap too.
    const s = snapToVertex(hit && hit.face ? hit : null, e.clientX, e.clientY);
    if (!s.p.length) { msg('Measure: no part under that click. Click a point on the part.'); return; }
    measPts.push(s.p);
    if (measPts.length === 1) { msg(`Measure: first point at ${fmt3(s.p)}${s.snapped ? ' (corner)' : ''}. Click the second point.`); return; }
    const a = measPts[0], b = measPts[1];
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const dd = Math.hypot(dx, dy, dz);
    lastMeasure = { a, b, d: dd, dx, dy, dz, snapped: [true, s.snapped] }; measOn = false; measPts = [];
    msg(`Measure: ${dd.toFixed(3)} mm apart. From ${fmt3(a)} to ${fmt3(b)} mm. X ${dx.toFixed(3)}, Y ${dy.toFixed(3)}, Z ${dz.toFixed(3)} mm.${s.snapped ? ' The second point snapped to a corner.' : ''}`);
  });

  // ---------- Inspect: Section View ----------
  // A horizontal cut at a Z you type, so you can see inside the part. It is a display-only clipping plane:
  // the model, the numbers and the exported files never change.
  let secOn = false;
  const secPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0); // keeps what is below Z
  const secZ = () => { const el = byId('secz') as HTMLInputElement | null; const v = el ? parseFloat(el.value) : NaN; return Number.isFinite(v) ? v : 0; };
  const secMeshes = () => group.children.filter((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh[];
  const secApply = () => {
    d.renderer.localClippingEnabled = secOn;
    secPlane.constant = secZ();
    for (const m of secMeshes()) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        const mm = mat as THREE.Material & { clippingPlanes?: THREE.Plane[] | null };
        const want = secOn ? [secPlane] : null;
        if (mm.clippingPlanes !== want) { mm.clippingPlanes = want; mm.needsUpdate = true; }
      }
    }
  };
  const sectionBtn = byId('section');
  if (sectionBtn) sectionBtn.onclick = () => {
    if (!d.hasPart()) { msg('Section View: there is no part yet. Make a feature first.'); return; }
    secOn = !secOn; secApply();
    sectionBtn.classList.toggle('on', secOn);
    msg(secOn ? `Section View on: the view is cut at Z = ${secZ().toFixed(2)} mm and everything above it is hidden. Only the display changes; the model and the exported files are untouched.` : 'Section View off: the whole part is shown again.');
  };
  const secInput = byId('secz') as HTMLInputElement | null;
  if (secInput) secInput.onchange = () => { secApply(); if (secOn) msg(`Section View: cut moved to Z = ${secZ().toFixed(2)} mm.`); };

  // ---------- Navigate: Orbit / Pan / Zoom drag modes, and Look At ----------
  type NavMode = 'orbit' | 'pan' | 'zoom';
  let navMode: NavMode = 'orbit';
  const NAVB: [string, NavMode][] = [['borbit', 'orbit'], ['bpan', 'pan'], ['bzoom', 'zoom']];
  /** Orbit, pan and dolly already work with the mouse; these buttons choose what a LEFT drag does in the 3D view. */
  const setNav = (m: NavMode, say = true) => {
    navMode = m;
    controls.mouseButtons = { LEFT: m === 'pan' ? THREE.MOUSE.PAN : m === 'zoom' ? THREE.MOUSE.DOLLY : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    for (const [id, mm] of NAVB) { const b = byId(id); if (b) b.classList.toggle('on', mm === m); }
    if (say) msg(m === 'pan' ? 'Pan: drag with the left mouse button to slide the view. The wheel still zooms.' : m === 'zoom' ? 'Zoom: drag up or down with the left mouse button. The wheel still zooms.' : 'Orbit: drag with the left mouse button to turn the part. The wheel still zooms.');
  };
  for (const [id, m] of NAVB) { const b = byId(id); if (b) b.onclick = () => setNav(m); }
  setNav('orbit', false);
  let lookPick = false;
  const lookBtn = byId('blookat');
  if (lookBtn) lookBtn.onclick = () => {
    if (!d.isModel()) { msg('Look At works in the 3D model view. Finish the sketch first.'); return; }
    if (!d.hasPart()) { msg('Look At: there is no part yet. Make a feature first.'); return; }
    lookPick = true; msg('Look At: click a face of the part to look straight at it.');
  };
  v3.addEventListener('pointerup', (e) => {
    if (!lookPick || !isClick(e)) return;
    const { rc, hit } = rayAt(e);
    if (!hit || !hit.face) { msg('Look At: no part under that click. Click a face of the part.'); return; }
    const mesh = hit.object as THREE.Mesh;
    const n = hit.face.normal.clone().transformDirection(mesh.matrixWorld).normalize();
    if (rc.ray.direction.dot(n) > 0) n.negate(); // the face you can see points at you
    const dist = camera3.position.distanceTo(controls.target) || 100;
    // The camera up vector is +Z, so a face whose normal runs along Z would put the camera on the up axis: tilt it a hair.
    if (Math.abs(n.z) > 0.9999) n.set(n.x, n.y + 0.0001, n.z).normalize();
    controls.target.copy(hit.point); camera3.position.copy(hit.point).addScaledVector(n, dist);
    camera3.near = dist / 100; camera3.far = dist * 10; camera3.updateProjectionMatrix(); controls.update(); lookPick = false;
    msg(`Look At: the view is now square to the face (normal ${n.x.toFixed(3)}, ${n.y.toFixed(3)}, ${n.z.toFixed(3)}) from ${dist.toFixed(2)} mm away.`);
  });

  return {
    setNav,
    /** Called every frame by the render loop: keeps the cut applied to meshes rebuilt after a model change. */
    tick: () => { if (secOn) secApply(); },
    section: () => ({ on: secOn, z: secZ(), meshes: secMeshes().length, applied: secMeshes().filter((m) => { const mats = Array.isArray(m.material) ? m.material : [m.material]; return mats.every((x) => { const cp = (x as { clippingPlanes?: THREE.Plane[] | null }).clippingPlanes; return secOn ? (Array.isArray(cp) && cp.length === 1 && cp[0] === secPlane) : !cp || cp.length === 0; }); }).length, local: d.renderer.localClippingEnabled }),
    cam3: () => ({ p: camera3.position.toArray(), t: controls.target.toArray(), d: camera3.position.distanceTo(controls.target), up: camera3.up.toArray(), nav: navMode, left: controls.mouseButtons.LEFT, look: lookPick }),
    measure: () => ({ on: measOn, pts: measPts, last: lastMeasure }),
  };
}
