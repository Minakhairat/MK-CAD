// Shared triangle-mesh numbers: count, bounding box, closed-or-not, mesh volume and area. Used by every importer
// (STL, OBJ) so two formats never report the same mesh with different numbers.
export type StlStats = { tris: number; min: [number, number, number]; max: [number, number, number]; vol: number | null; area: number; closed: boolean; openEdges: number; ascii: boolean; note: string };
export type StlMesh = { positions: Float32Array; stats: StlStats };

export const MAX_TRIS = 400000;
/** Round a coordinate to a key, so two triangles that share a corner by the numbers are treated as sharing it. 1e-4 mm. */
export const key = (x: number) => Math.round(x * 1e4);

/** The numbers the app reports for any triangle soup: count, bounding box, closed-or-not, mesh volume and area. */
export function meshStatsOf(positions: Float32Array, ascii: boolean): StlStats {
  const count = positions.length / 9;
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
  return { tris: count, min, max, vol: closed ? Math.abs(vol) : null, area, closed, openEdges, ascii, note };
}
