// STL import: read a binary or ASCII STL into triangles, with the numbers the app reports (count, bounding box,
// closed-or-not, mesh volume and area). An STL is a triangle mesh, not a B-rep solid: nothing here pretends it is a
// kernel body. The volume is the closed-mesh volume and is only reported when every edge is shared by two triangles.
export type StlStats = { tris: number; min: [number, number, number]; max: [number, number, number]; vol: number | null; area: number; closed: boolean; openEdges: number; ascii: boolean; note: string };
export type StlMesh = { positions: Float32Array; stats: StlStats };

const MAX_TRIS = 400000;
/** Round a coordinate to a key, so two triangles that share a corner by the numbers are treated as sharing it. 1e-4 mm. */
const key = (x: number) => Math.round(x * 1e4);

/** Read an STL file. Throws with a plain message when the file is empty, unreadable or too large; nothing is half-read. */
export function parseStl(buf: ArrayBuffer): StlMesh {
  const u8 = new Uint8Array(buf);
  if (!u8.length) throw new Error('STL: the file is empty. Nothing was imported.');
  const dv = new DataView(buf);
  let ascii = false; let count = 0; let positions: Float32Array;
  const binCount = u8.length >= 84 ? dv.getUint32(80, true) : 0;
  // A binary STL is 84 bytes of header plus 50 bytes per triangle. Some binary files start with the word "solid",
  // so the size is the test, not the first bytes.
  const isBinary = u8.length >= 84 && binCount > 0 && 84 + binCount * 50 === u8.length;
  if (isBinary) {
    if (binCount > MAX_TRIS) throw new Error(`STL: ${binCount} triangles is more than the ${MAX_TRIS} this build reads. Nothing was imported.`);
    count = binCount; positions = new Float32Array(count * 9);
    for (let i = 0; i < count; i++) {
      const base = 84 + i * 50 + 12;
      for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) positions[i * 9 + v * 3 + k] = dv.getFloat32(base + v * 12 + k * 4, true);
    }
  } else {
    ascii = true;
    let text = '';
    try { text = new TextDecoder('utf-8', { fatal: false }).decode(u8); } catch { throw new Error('STL: the file could not be read as text or as a binary STL. Nothing was imported.'); }
    if (!/facet|vertex/i.test(text)) throw new Error('STL: no triangles found (no "facet" or "vertex" lines). This does not look like an STL file, and nothing was imported.');
    const verts: number[] = [];
    const re = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) { const x = Number(m[1]), y = Number(m[2]), z = Number(m[3]); if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) throw new Error('STL: a vertex line has a number that cannot be read. Nothing was imported.'); verts.push(x, y, z); if (verts.length / 9 > MAX_TRIS) throw new Error(`STL: more than ${MAX_TRIS} triangles. Nothing was imported.`); }
    if (verts.length < 9 || verts.length % 9 !== 0) throw new Error('STL: the triangles are incomplete (the vertex count is not a whole number of triangles). Nothing was imported.');
    count = verts.length / 9; positions = new Float32Array(verts);
  }
  if (!count) throw new Error('STL: the file has no triangles. Nothing was imported.');
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let vol = 0, area = 0;
  const edges = new Map<string, number>();
  const addEdge = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
    const ka = `${key(ax)},${key(ay)},${key(az)}`, kb = `${key(bx)},${key(by)},${key(bz)}`;
    const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    edges.set(k, (edges.get(k) || 0) + 1);
  };
  for (let i = 0; i < count; i++) {
    const o = i * 9;
    const ax = positions[o], ay = positions[o + 1], az = positions[o + 2];
    const bx = positions[o + 3], by = positions[o + 4], bz = positions[o + 5];
    const cx = positions[o + 6], cy = positions[o + 7], cz = positions[o + 8];
    for (const [x, y, z] of [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] as [number, number, number][]) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) throw new Error('STL: a triangle has a coordinate that cannot be read. Nothing was imported.');
      if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z;
    }
    // Signed volume of the tetrahedron from the origin, summed over the closed surface (divergence theorem).
    vol += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    area += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    addEdge(ax, ay, az, bx, by, bz); addEdge(bx, by, bz, cx, cy, cz); addEdge(cx, cy, cz, ax, ay, az);
  }
  let openEdges = 0;
  for (const n of edges.values()) if (n !== 2) openEdges++;
  const closed = openEdges === 0;
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const note = closed
    ? `Closed mesh: every edge is shared by two triangles, so the volume ${Math.abs(vol).toFixed(1)} mm³ is the volume the mesh encloses.`
    : `Open mesh: ${openEdges} edge${openEdges === 1 ? '' : 's'} are not shared by exactly two triangles, so no volume is reported. Bounding box ${size.map((v) => +v.toFixed(3)).join(' x ')} mm.`;
  return { positions, stats: { tris: count, min, max, vol: closed ? Math.abs(vol) : null, area, closed, openEdges, ascii, note } };
}

/** Base64 of the file bytes, so an imported mesh can be stored in the saved file and rebuilt on open. */
export function bytesToB64(buf: ArrayBuffer): string {
  const u8 = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64ToBytes(b64: string): ArrayBuffer {
  const s = atob(b64); const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8.buffer;
}
/** Parse a saved STL body back into triangles. Throws when the saved text is not a readable STL. */
export function parseStlB64(b64: string): StlMesh { return parseStl(b64ToBytes(b64)); }

import * as THREE from 'three';
import type { Feature } from './geometry';
/** An imported STL feature: a triangle mesh body, not a kernel solid. */
export type MeshFeature = { feature: Feature; summary: string };
export const MESH_MIX_REFUSAL = 'An imported STL is a triangle mesh, not a solid the kernel can combine, so it cannot sit in the same part as Extrude, Revolve, Join/Cut or any modifier yet. Nothing was changed: open the STL in an empty part, or open the STEP file instead.';
export const STEP_MESH_REFUSAL = 'Cannot export STEP: an imported STL is a triangle mesh, and a STEP file here is built from kernel solids. The mesh would be missing from the file, so nothing was exported. Export STL or OBJ to keep the mesh, or open the original STEP.';
export const isMeshImport = (f: { kind: Feature['kind']; stlb?: string }) => f.kind === 'import' && !!f.stlb;
/** The display geometry of a saved mesh body. Bytes that cannot be read draw nothing, and the tree says so. */
export function meshGeometry(stlb: string): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  try { const m = parseStlB64(stlb); g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3)); g.computeVertexNormals(); } catch { /* unreadable saved mesh: nothing to draw */ }
  return g;
}
/** Build the feature for an imported STL file, plus the sentence the app reports (count, box, volume or why there is none). */
export function meshFeature(buf: ArrayBuffer, name: string): MeshFeature {
  const m = parseStl(buf); const st = m.stats; const r3 = (v: number) => +v.toFixed(3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3)); g.computeVertexNormals();
  const feature: Feature = { kind: 'import', depth: 0, sketch: [], geo: g, stlb: bytesToB64(buf), iname: name, mesh: { tris: st.tris, vol: st.vol, closed: st.closed, min: st.min, max: st.max } };
  const size = st.min.map((v, i) => r3(st.max[i] - v)).join(' x ');
  const summary = `Imported ${name}: ${st.tris} triangles (${st.ascii ? 'ASCII' : 'binary'} STL), bounding box ${size} mm, from (${st.min.map(r3).join(', ')}) to (${st.max.map(r3).join(', ')}). ` + (st.vol === null ? st.note : `Mesh volume ${st.vol.toFixed(1)} mm3, measured from the closed triangle mesh, not from the kernel.`) + ' An STL is a triangle mesh, not a solid: Fillet, Chamfer, Hole, Shell, Draft and Combine do not apply to it, and it cannot share a part with those yet.';
  return { feature, summary };
}
