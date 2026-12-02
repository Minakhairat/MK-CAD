// The Physical properties card: what is measured, how, and what is not applicable. Pure data in, HTML text out, so the rules are testable.
export type Vec = { x: number; y: number; z: number };
export type Box = { min: [number, number, number]; max: [number, number, number] };
export type Phys = {
  bodies: number;
  /** True when the part is an imported triangle mesh (STL/OBJ). It has no exact solid, so no volume, area, mass or center of gravity. */
  mesh?: boolean;
  vol?: number; area?: number; cg?: Vec | null;
  /** True when volume, area and center of gravity were measured on the exact kernel solid. */
  exact?: boolean;
  /** Bodies the kernel could not measure. Totals leave them out, so the card says so. */
  failed?: number;
  bbox?: Box | null;
};
export type Material = [name: string, densityGcm3: number, source: string];
/** Index 0 of the material list is a placeholder, not a material: no mass is computed for it. */
export const NO_MATERIAL = 0;

const f = (x: number, k = 3) => (Math.abs(x) >= 1e5 ? x.toExponential(4) : x.toFixed(k));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

/** Mass in kg from a volume in mm3 and a density in g/cm3. Null for the placeholder material. */
export function massKg(volMm3: number, mats: Material[], idx: number): number | null {
  if (idx === NO_MATERIAL || !mats[idx]) return null;
  return (volMm3 / 1000) * mats[idx][1] / 1000;
}

export function physView(p: Phys, mats: Material[], idx: number): string {
  const matLabel = (m: Material, i: number) => (i === NO_MATERIAL ? 'No material set (mass is not computed)' : `${m[0]} (${m[1]} g/cm\u00B3)`);
  const parts: string[] = [];
  parts.push(`<label>Material <select id="physmat" style="width:100%;margin-top:2px">${mats.map((m, i) => `<option value="${i}"${i === idx ? ' selected' : ''}>${esc(matLabel(m, i))}</option>`).join('')}</select></label>`);
  if (!p.bodies) return parts.join('') + '<div>No solid in the part yet. Extrude or revolve a sketch first.</div>';
  parts.push(`<div>Bodies: <b>${p.bodies}</b></div>`);
  if (p.mesh) {
    parts.push('<div>Volume, surface area, mass and center of gravity: <b>not applicable</b>. This part is an imported triangle mesh (STL or OBJ), not a solid, so these numbers would not be measurements of a solid.</div>');
  } else {
    const vol = p.vol ?? 0; const m = massKg(vol, mats, idx);
    parts.push(m === null
      ? '<div>Mass: <b>not set</b>. Pick a material above. No default density is assumed.</div>'
      : `<div>Mass: <b>${f(m, 5)} kg</b> (${f(m * 1000, 2)} g, ${f(m * 2.20462262, 5)} lb), from ${esc(mats[idx][0])} at ${mats[idx][1]} g/cm\u00B3</div>`);
    parts.push(`<div>Volume: <b>${f(vol, 2)} mm\u00B3</b></div><div>Surface area: <b>${f(p.area ?? 0, 2)} mm\u00B2</b></div>`);
    if (p.cg) parts.push(`<div>Center of gravity (model axes, mm): X <b>${f(p.cg.x)}</b>  Y <b>${f(p.cg.y)}</b>  Z <b>${f(p.cg.z)}</b></div>`);
    if (p.failed) parts.push(`<div style="color:#a33"><b>${p.failed} of ${p.bodies} bodies could not be measured and are left out of these totals.</b></div>`);
    parts.push(`<div style="color:#44586d;font-size:11px;line-height:1.35">${p.exact ? 'Volume, area and center of gravity: measured by the geometry kernel on the exact solid.' : 'Approximate: volume, area and center of gravity were measured on the display mesh (a triangle approximation) with no error bound. Curved faces are estimates.'} Bodies that overlap are counted separately.</div>`);
    if (m !== null) parts.push(`<div style="color:#667;font-size:11px">Density: ${esc(mats[idx][2])}. One reference value; real alloys, tempers and moisture differ, so check your own material data.</div>`);
  }
  if (p.bbox) {
    const { min, max } = p.bbox; const s = [0, 1, 2].map((i) => max[i] - min[i]);
    parts.push(`<div>Bounding box (model axes, mm): size <b>${f(s[0])} \u00D7 ${f(s[1])} \u00D7 ${f(s[2])}</b><br>min (${min.map((v) => f(v)).join(', ')}) &nbsp; max (${max.map((v) => f(v)).join(', ')})</div>`);
    parts.push(`<div style="color:#44586d;font-size:11px">${p.mesh ? 'Bounding box of the mesh vertices.' : p.exact ? 'Bounding box from the exact solid.' : 'Bounding box of the display mesh.'}</div>`);
  }
  return parts.join('');
}

/** Bounding box of triangle positions (flat x,y,z array chunks). Null for no points. */
export function boxOfPositions(chunks: ArrayLike<number>[]): Box | null {
  const min: [number, number, number] = [Infinity, Infinity, Infinity]; const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let n = 0;
  for (const a of chunks) for (let i = 0; i + 2 < a.length; i += 3) { n++; for (let k = 0; k < 3; k++) { const v = a[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; } }
  return n ? { min, max } : null;
}
