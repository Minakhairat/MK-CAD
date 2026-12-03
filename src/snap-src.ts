// Packing a sketch into the flat index form that saves, undo snapshots and feature history use, and reading it back.
// Entities are referenced by their position in the entity list, so a snapshot is plain JSON. This lives here rather
// than in main.ts so the round trip can be tested: a dimension that loses its second line, or a constraint that
// loses which ends it joins, would be a silent wrong result.
import { Entity, P, SketchPat, SketchSrc } from './geometry';
import { isPt, PointE } from './sketch-ops';
import type { Con } from './solver-core';
export type DimLike = { e: Entity; w: string; pos: P; x?: string; v?: number; ref?: true; e2?: Entity; ea?: number; eb?: number };
export type LivePat = { k: 'prect' | 'pcirc'; src: Entity[]; cp: (Entity | undefined)[][]; tf: number[][] };
export type ParamLike = { name: string; expr: string };
export type SketchState = { sketch: Entity[]; cons: Con[]; dims: DimLike[]; pats: LivePat[]; params: ParamLike[] };
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const ends = (a?: number, b?: number) => ({ ...(a !== undefined ? { ea: a } : {}), ...(b !== undefined ? { eb: b } : {}) });

/** The sketch as a flat snapshot, or null when there is nothing worth saving. */
export function packSrc(st: SketchState, refreshPats: () => void): SketchSrc | null {
  if (!st.sketch.some((e) => e.t === 'line' || e.t === 'arc' || isPt(e) || e.cn) && !st.cons.length && !st.dims.length && !st.pats.length && !st.params.length) return null;
  refreshPats();
  const ix = (o: unknown) => st.sketch.indexOf(o as Entity);
  return {
    ents: clone(st.sketch),
    cons: st.cons.filter((c) => ix(c.l) >= 0 && (!c.m || ix(c.m) >= 0) && (!c.n || ix(c.n) >= 0)).map((c) => ({ k: c.k, l: ix(c.l), ...(c.m ? { m: ix(c.m) } : {}), ...(c.n ? { n: ix(c.n) } : {}), ...(c.v !== undefined ? { v: c.v } : {}), ...ends(c.ea, c.eb) })),
    dims: st.dims.filter((d) => ix(d.e) >= 0 && (!d.e2 || ix(d.e2) >= 0)).map((d) => ({ e: ix(d.e), w: d.w, pos: { ...d.pos }, ...(d.x ? { x: d.x } : {}), ...(d.v !== undefined ? { v: d.v } : {}), ...(d.ref ? { ref: true as const } : {}), ...(d.e2 ? { e2: ix(d.e2) } : {}), ...ends(d.ea, d.eb) })),
    ...(st.params.length ? { prm: st.params.map((q) => ({ ...q })) } : {}),
    ...(st.pats.length ? { pats: st.pats.map((p) => ({ k: p.k, src: p.src.map(ix), cp: p.cp.map((g) => g.map((c) => (c ? ix(c) : -1))), tf: p.tf.map((r) => [...r]) })) } : {}),
  };
}

/** Read a snapshot back into live sketch objects. A coincident point constraint also reports the point it pinned. */
export function unpackSrc(s: SketchSrc, pcoinLast: { set: (c: Con, v: { pt: P; end: P }) => unknown }): SketchState {
  const sketch = clone(s.ents);
  const pats: LivePat[] = (s.pats ?? []).map((p) => ({ k: p.k, src: p.src.map((i) => sketch[i]), cp: p.cp.map((g) => g.map((i) => (i >= 0 ? sketch[i] : undefined))), tf: p.tf.map((r) => [...r]) })).filter((p) => p.src.every(Boolean));
  const dims: DimLike[] = s.dims.map((d) => ({ e: sketch[d.e], w: d.w, pos: d.pos, ...(d.x ? { x: d.x } : {}), ...(d.v !== undefined ? { v: d.v } : {}), ...(d.ref ? { ref: true as const } : {}), ...(d.e2 !== undefined ? { e2: sketch[d.e2] } : {}), ...ends(d.ea, d.eb) }));
  const params = (s.prm ?? []).map((q) => ({ ...q }));
  const cons: Con[] = s.cons.map((c) => ({ k: c.k as Con['k'], l: sketch[c.l] as unknown as Con['l'], ...(c.m !== undefined ? { m: sketch[c.m] as unknown as Con['l'] } : {}), ...(c.n !== undefined ? { n: sketch[c.n] as unknown as Con['l'] } : {}), ...(c.v !== undefined ? { v: c.v } : {}), ...ends(c.ea, c.eb) }));
  for (const c of cons) { if ((c.k as string) !== 'pcoin') continue; const pe = c.l as unknown as PointE, ln = c.m as unknown as { a: P; b: P }; if (!pe?.p || !ln?.a) continue; const q = (c.v ?? 0) ? ln.b : ln.a; pcoinLast.set(c, { pt: { ...pe.p }, end: { x: q.x, y: q.y } }); }
  return { sketch, cons, dims, pats, params };
}
