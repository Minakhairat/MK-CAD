/// <reference types="vite/client" />
import * as THREE from 'three';
import * as R from 'replicad';
import { buildBodies, Spec } from './kernel-core';

let ready: Promise<void> | null = null;
/** Load the OpenCascade WebAssembly kernel on first use (about 7 MB compressed). */
export function loadKernel(): Promise<void> {
  if (!ready) ready = (async () => {
    const init = (await import('replicad-opencascadejs')).default as (o?: object) => Promise<unknown>;
    const wasm = (await import('replicad-opencascadejs/wasm?url')).default as string;
    R.setOC((await init({ locateFile: () => wasm })) as never);
  })().catch((e) => { ready = null; throw e; });
  return ready;
}
export type Body = { shape: R.Shape3D; geo: THREE.BufferGeometry };
export async function computeBodies(feats: Spec[]): Promise<Body[]> {
  await loadKernel();
  return buildBodies(R, feats).map((shape) => {
    const m = shape.mesh({ tolerance: 0.02, angularTolerance: 0.15 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.vertices, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(m.normals, 3));
    g.setIndex(m.triangles);
    const ng = g.toNonIndexed(); g.dispose(); // per-triangle lighting
    const geo = ng; geo.computeVertexNormals();
    return { shape, geo };
  });
}
export async function importStepText(text: string): Promise<R.Shape3D[]> {
  await loadKernel();
  const s = (await R.importSTEP(new Blob([text], { type: 'model/step' }))) as any;
  const solids = Array.isArray(s?.solids) && s.solids.length ? s.solids : s?.shapeType === 'SOLID' ? [s] : [];
  return solids as R.Shape3D[];
}
/** Exact mass properties from OpenCascade itself, not from the display mesh. */
export function exactProps(bodies: Body[]): { vol: number; area: number; cg: { x: number; y: number; z: number } | null; bbox: { min: [number, number, number]; max: [number, number, number] } | null; failed: number } {
  let vol = 0, area = 0, failed = 0; const cg = { x: 0, y: 0, z: 0 };
  const min: [number, number, number] = [Infinity, Infinity, Infinity]; const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]; let boxed = false;
  for (const b of bodies) {
    try {
      const vp = R.measureShapeVolumeProperties(b.shape);
      const v = vp.volume; const c = vp.centerOfMass;
      vol += v; cg.x += c[0] * v; cg.y += c[1] * v; cg.z += c[2] * v;
      try { area += R.measureShapeSurfaceProperties(b.shape).area; } catch { failed++; /* area is partial: counted */ }
    } catch { failed++; /* one body failed to measure: left out and counted, so the card can say so */ }
    try { const bd = b.shape.boundingBox.bounds as number[][]; for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], bd[0][i]); max[i] = Math.max(max[i], bd[1][i]); } boxed = true; } catch { /* no box for this body */ }
  }
  return { vol, area, cg: vol > 1e-12 ? { x: cg.x / vol, y: cg.y / vol, z: cg.z / vol } : null, bbox: boxed ? { min, max } : null, failed };
}
export async function stepOf(bodies: Body[]): Promise<Blob> {
  const s = bodies.length === 1 ? bodies[0].shape : R.makeCompound(bodies.map((b) => b.shape));
  return s.blobSTEP();
}
