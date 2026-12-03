// Deleting a single dimension: the dimension goes, the constraint it held goes with it, and the shape is free.
import { dropDim, heldBy, sameDim, DimRec } from './dim-delete';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string) => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const eq = (a: unknown, b: unknown, m: string) => ok(a === b, `${m} got=${JSON.stringify(a)} want=${JSON.stringify(b)}`);

const A = { t: 'line' }, B = { t: 'line' }, C = { t: 'line' };
const dims: DimRec[] = [
  { e: A, w: 'len', v: 80 } as never,
  { e: A, e2: B, w: 'ang', v: 60 } as never,
  { e: B, e2: C, w: 'pp', v: 35, ea: 1, eb: 0 } as never,
  { e: C, w: 'dia', v: 25 } as never,
];
const cons = [
  { k: 'ang', l: A, m: B },
  { k: 'pdist', l: B, m: C, ea: 1, eb: 0 },
  { k: 'h', l: A },
  { k: 'len', l: C },
  { k: 'len', l: A },
];

eq(heldBy('len'), 'len', 'a length dimension holds a length constraint');
eq(heldBy('ang'), 'ang', 'an angle dimension holds an angle constraint');
eq(heldBy('pp'), 'pdist', 'a point to point dimension holds a distance constraint');
eq(heldBy('dia'), null, 'a diameter dimension holds no constraint of its own');
eq(heldBy('rad'), null, 'a radius dimension holds no constraint of its own');

ok(sameDim(dims[1], { e: A, e2: B, w: 'ang' }), 'an angle dimension is found by its two shapes');
ok(sameDim(dims[1], { e: B, e2: A, w: 'ang' }), 'an angle dimension is found whichever shape was clicked first');
ok(!sameDim(dims[1], { e: A, e2: C, w: 'ang' }), 'a different pair is a different dimension');
ok(!sameDim(dims[0], { e: A, w: 'ang' }), 'a different kind is a different dimension');
ok(sameDim(dims[2], { e: C, e2: B, w: 'pp', ea: 0, eb: 1 }), 'a distance between the same two ends is the same dimension');
ok(!sameDim(dims[2], { e: B, e2: C, w: 'pp', ea: 0, eb: 0 }), 'a distance between different ends is a different dimension');

{ const r = dropDim(dims, cons, { e: A, w: 'len' });
  eq(r.removed, true, 'deleting a length dimension removes it');
  eq(r.dims.length, 3, 'one dimension is gone');
  eq(r.cons.some((c) => c.k === 'len' && c.l === A), false, 'the length constraint that came from it is gone too');
  eq(r.cons.some((c) => c.k === 'len' && c.l === C), true, 'another shape keeps its own length constraint');
  eq(r.cons.length, 4, 'nothing else is removed');
  eq(r.kind, 'len', 'the removed kind is reported'); }

{ const r = dropDim(dims, cons, { e: B, e2: A, w: 'ang' });
  eq(r.removed, true, 'deleting an angle dimension by the other shape order works');
  eq(r.cons.some((c) => c.k === 'ang'), false, 'the angle constraint goes with it');
  eq(r.cons.some((c) => c.k === 'h'), true, 'an unrelated constraint stays'); }

{ const r = dropDim(dims, cons, { e: C, e2: B, w: 'pp', ea: 0, eb: 1 });
  eq(r.removed, true, 'deleting a point to point distance works with the ends swapped');
  eq(r.cons.some((c) => c.k === 'pdist'), false, 'the distance constraint goes with it'); }

{ const r = dropDim(dims, cons, { e: C, w: 'dia' });
  eq(r.removed, true, 'deleting a diameter dimension removes it');
  eq(r.cons.length, cons.length, 'a diameter dimension leaves every constraint alone'); }

{ const r = dropDim(dims, cons, { e: A, w: 'rad' });
  eq(r.removed, false, 'deleting a dimension that is not there removes nothing');
  eq(r.dims, dims, 'and the dimension list is handed back untouched');
  eq(r.cons, cons, 'and so is the constraint list'); }

{ const r = dropDim([], [], { e: A, w: 'len' });
  eq(r.removed, false, 'an empty sketch has nothing to delete'); }

console.log(log.join('\n'));
if (fails) { console.error(`${fails} dim-delete test(s) FAILED`); process.exit(1); }
console.log('dim-delete tests passed');
