// The snapshot round trip: a dimension keeps its second line and a constraint keeps which ends it joins, so undo and
// save/reload cannot quietly turn a driven sketch into a different one.
import { packSrc, unpackSrc, SketchState } from './snap-src';
import type { Entity } from './geometry';
import type { Con } from './solver-core';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string, extra = '') => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fails++; };
const P = (x: number, y: number) => ({ x, y });
const line = (ax: number, ay: number, bx: number, by: number) => ({ t: 'line', a: P(ax, ay), b: P(bx, by) }) as unknown as Entity;
const noRefresh = () => {};

// Nothing worth saving is null, so an empty sketch does not overwrite a real snapshot.
{ const st: SketchState = { sketch: [], cons: [], dims: [], pats: [], params: [] };
  ok(packSrc(st, noRefresh) === null, 'an empty sketch packs to null'); }

// Two lines, an angle dimension holding the second line, and a point-to-point distance holding both ends.
{ const l1 = line(0, 0, 10, 0), l2 = line(0, 0, 0, 10);
  const dims = [{ e: l1, w: 'ang', pos: P(4, 4), v: 60, e2: l2 }];
  const cons = [{ k: 'pdist' as Con['k'], l: l1 as never, m: l2 as never, v: 25, ea: 1, eb: 0 }];
  const st: SketchState = { sketch: [l1, l2], cons, dims, pats: [], params: [{ name: 'w', expr: '10' }] };
  const src = packSrc(st, noRefresh)!;
  ok(src.dims[0].e === 0 && src.dims[0].e2 === 1, 'the angle dimension keeps both lines as indices', JSON.stringify(src.dims[0]));
  ok(src.cons[0].ea === 1 && src.cons[0].eb === 0, 'the point to point constraint keeps its chosen ends', JSON.stringify(src.cons[0]));
  ok(!!src.prm && src.prm[0].name === 'w', 'a parameter travels with the snapshot');
  const back = unpackSrc(src, new Map());
  ok(back.dims[0].e === back.sketch[0] && back.dims[0].e2 === back.sketch[1], 'reading back points the dimension at the real second line');
  ok(back.cons[0].l === back.sketch[0] && back.cons[0].m === back.sketch[1], 'reading back points the constraint at the real lines');
  ok(back.cons[0].ea === 1 && back.cons[0].eb === 0, 'reading back keeps the chosen ends');
  ok(back.dims[0].v === 60 && back.dims[0].w === 'ang', 'the value and the kind survive');
  ok(back.sketch[0] !== l1, 'reading back gives fresh objects, so later edits do not write through to the snapshot'); }

// A dimension whose second line was deleted is dropped instead of pointing at nothing.
{ const l1 = line(0, 0, 10, 0), l2 = line(0, 0, 0, 10);
  const st: SketchState = { sketch: [l1], cons: [], dims: [{ e: l1, w: 'ang', pos: P(1, 1), e2: l2 }], pats: [], params: [] };
  const src = packSrc(st, noRefresh)!;
  ok(src.dims.length === 0, 'a dimension whose second line is gone is dropped'); }

// A constraint whose second line was deleted is dropped.
{ const l1 = line(0, 0, 10, 0), l2 = line(0, 0, 0, 10);
  const st: SketchState = { sketch: [l1], cons: [{ k: 'ang' as Con['k'], l: l1 as never, m: l2 as never, v: 45 }], dims: [], pats: [], params: [] };
  ok(packSrc(st, noRefresh)!.cons.length === 0, 'a constraint whose second line is gone is dropped'); }

// The snapshot is a copy: editing the sketch afterwards does not change it.
{ const l1 = line(0, 0, 10, 0);
  const st: SketchState = { sketch: [l1], cons: [], dims: [], pats: [], params: [] };
  const src = packSrc(st, noRefresh)!;
  (l1 as unknown as { b: { x: number } }).b.x = 99;
  ok((src.ents[0] as unknown as { b: { x: number } }).b.x === 10, 'the snapshot does not follow later edits'); }

// A coincident point constraint reports the point it pinned, so the app can keep tracking it.
{ const pe = { t: 'point', p: P(3, 4) } as unknown as Entity, l = line(0, 0, 10, 0);
  const src = { ents: [pe, l], cons: [{ k: 'pcoin', l: 0, m: 1, v: 0 }], dims: [] } as never;
  const map = new Map<Con, { pt: { x: number; y: number }; end: { x: number; y: number } }>();
  unpackSrc(src, map);
  const hit = [...map.values()][0];
  ok(!!hit && hit.pt.x === 3 && hit.pt.y === 4, 'a pinned point is reported with its coordinates', JSON.stringify(hit));
  ok(!!hit && hit.end.x === 0 && hit.end.y === 0, 'the pinned end is reported too', JSON.stringify(hit && hit.end)); }

console.log(log.join('\n'));
if (fails) { console.error(`${fails} snap-src test(s) FAILED`); process.exit(1); }
console.log('snap-src tests passed');
