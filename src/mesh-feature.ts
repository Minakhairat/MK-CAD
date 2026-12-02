// A mesh body in the model: the imported triangles, the sentence the app reports about them, and the saved bytes.
// Shared by every mesh importer (STL, OBJ); the parsers themselves live in stl-import.ts and obj-import.ts.
import * as THREE from 'three';
import type { Feature } from './geometry';
import { b64ToBytes, bytesToB64, parseStl, parseStlB64, type StlMesh } from './stl-import';
import { parseObj } from './obj-import';

export type MeshFmt = 'stl' | 'obj';
/** An imported STL feature: a triangle mesh body, not a kernel solid. */
export type MeshFeature = { feature: Feature; summary: string };
export const MESH_MIX_REFUSAL = 'An imported mesh (STL or OBJ) is a triangle mesh, not a solid the kernel can combine, so it cannot sit in the same part as Extrude, Revolve, Join/Cut or any modifier yet. Nothing was changed: open the mesh in an empty part, or open the STEP file instead.';
export const STEP_MESH_REFUSAL = 'Cannot export STEP: an imported mesh (STL or OBJ) is a triangle mesh, and a STEP file here is built from kernel solids. The mesh would be missing from the file, so nothing was exported. Export STL or OBJ to keep the mesh, or open the original STEP.';
export const isMeshImport = (f: { kind: Feature['kind']; stlb?: string }) => f.kind === 'import' && !!f.stlb;

/** The triangles of a saved mesh body, whichever format it came from. */
export function meshOfSaved(stlb: string, fmt?: MeshFmt): StlMesh {
  if (fmt === 'obj') return parseObj(new TextDecoder().decode(b64ToBytes(stlb)));
  return parseStlB64(stlb);
}
/** The display geometry of a saved mesh body. Bytes that cannot be read draw nothing, and the tree says so. */
export function meshGeometry(stlb: string, fmt?: MeshFmt): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  try { const m = meshOfSaved(stlb, fmt); g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3)); g.computeVertexNormals(); } catch { /* unreadable saved mesh: nothing to draw */ }
  return g;
}
/** Build the feature for any imported triangle mesh, plus the sentence the app reports (count, box, volume or why there is none). */
export function buildMeshFeature(m: StlMesh, name: string, stored: string, fmt: MeshFmt): MeshFeature {
  const st = m.stats; const r3 = (v: number) => +v.toFixed(3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3)); g.computeVertexNormals();
  const feature: Feature = { kind: 'import', depth: 0, sketch: [], geo: g, stlb: stored, iname: name, mfmt: fmt, mesh: { tris: st.tris, vol: st.vol, closed: st.closed, min: st.min, max: st.max } };
  const size = st.min.map((v, i) => r3(st.max[i] - v)).join(' x ');
  const label = fmt === 'obj' ? 'OBJ' : st.ascii ? 'ASCII STL' : 'binary STL';
  const unit = fmt === 'obj' ? ' An OBJ file carries no unit of its own, so these numbers are read as millimetres.' : '';
  const summary = `Imported ${name}: ${st.tris} triangles (${label}), bounding box ${size} mm, from (${st.min.map(r3).join(', ')}) to (${st.max.map(r3).join(', ')}). ` + (st.vol === null ? st.note : `Mesh volume ${st.vol.toFixed(1)} mm3, measured from the closed triangle mesh, not from the kernel.`) + unit + ` An ${fmt === 'obj' ? 'OBJ' : 'STL'} is a triangle mesh, not a solid: Fillet, Chamfer, Hole, Shell, Draft and Combine do not apply to it, and it cannot share a part with those yet.`;
  return { feature, summary };
}
/** Build the feature for an imported STL file, plus the sentence the app reports. */
export function meshFeature(buf: ArrayBuffer, name: string): MeshFeature {
  return buildMeshFeature(parseStl(buf), name, bytesToB64(buf), 'stl');
}
/** Import a mesh file by its name: STL (binary or ASCII) or OBJ. Throws with the plain reason when the file is not one. */
export async function importMeshFile(f: { name: string; arrayBuffer(): Promise<ArrayBuffer>; text(): Promise<string> }): Promise<MeshFeature> {
  if (/\.obj$/i.test(f.name)) {
    let t: string; try { t = await f.text(); } catch { throw new Error('Import: that file could not be read. Nothing changed.'); }
    return buildMeshFeature(parseObj(t), f.name, bytesToB64(new TextEncoder().encode(t).buffer as ArrayBuffer), 'obj');
  }
  let buf: ArrayBuffer; try { buf = await f.arrayBuffer(); } catch { throw new Error('Import: that file could not be read. Nothing changed.'); }
  return meshFeature(buf, f.name);
}
