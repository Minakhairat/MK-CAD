// STL import: read a binary or ASCII STL into triangles, with the numbers the app reports (count, bounding box,
// closed-or-not, mesh volume and area). An STL is a triangle mesh, not a B-rep solid: nothing here pretends it is a
// kernel body. The volume is the closed-mesh volume and is only reported when every edge is shared by two triangles.
import { key, MAX_TRIS, meshStatsOf, type StlStats, type StlMesh } from './mesh-core';
export type { StlStats, StlMesh } from './mesh-core';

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
  return { positions, stats: meshStatsOf(positions, ascii) };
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
