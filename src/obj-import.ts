// OBJ import: read a Wavefront OBJ (v and f lines) into triangles. An OBJ is a triangle mesh, not a B-rep solid, and
// the file itself carries no unit, so the numbers are read as millimetres and the app says so. Faces with more than
// three corners are split into a fan; vt/vn/o/g/s/usemtl/mtllib/l/p lines are ignored.
import { MAX_TRIS, meshStatsOf, type StlMesh } from './mesh-core';

export function parseObj(text: string): StlMesh {
  if (!text || !text.trim()) throw new Error('OBJ: the file is empty. Nothing was imported.');
  const V: number[] = []; const pos: number[] = [];
  let tris = 0, faces = 0, polys = 0;
  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    const sp = line.split(/\s+/);
    if (sp[0] === 'v') {
      const x = Number(sp[1]), y = Number(sp[2]), z = Number(sp[3]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) throw new Error('OBJ: a vertex line has a number that cannot be read. Nothing was imported.');
      V.push(x, y, z);
      continue;
    }
    if (sp[0] !== 'f') continue;
    const idx: number[] = [];
    for (let i = 1; i < sp.length; i++) {
      const n = Number(sp[i].split('/')[0]);
      if (!Number.isInteger(n) || n === 0) throw new Error('OBJ: a face line has an index that cannot be read. Nothing was imported.');
      const vi = n > 0 ? n - 1 : V.length / 3 + n; // a negative index counts back from the vertices read so far
      if (vi < 0 || vi * 3 + 2 >= V.length) throw new Error('OBJ: a face refers to a vertex the file does not have. Nothing was imported.');
      idx.push(vi);
    }
    if (idx.length < 3) throw new Error('OBJ: a face has fewer than 3 corners. Nothing was imported.');
    if (idx.length > 3) polys++;
    for (let k = 1; k + 1 < idx.length; k++) {
      for (const vi of [idx[0], idx[k], idx[k + 1]]) pos.push(V[vi * 3], V[vi * 3 + 1], V[vi * 3 + 2]);
      tris++;
      if (tris > MAX_TRIS) throw new Error(`OBJ: more than ${MAX_TRIS} triangles. Nothing was imported.`);
    }
    faces++;
  }
  if (!V.length) throw new Error('OBJ: no vertex lines found. This does not look like an OBJ file, and nothing was imported.');
  if (!faces) throw new Error(`OBJ: the file has ${V.length / 3} vertices but no face lines, so there is no surface to show. Nothing was imported.`);
  const positions = new Float32Array(pos);
  void polys;
  return { positions, stats: meshStatsOf(positions, false) };
}
