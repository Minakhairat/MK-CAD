// A typed dimension writes the number into the shape. These are the cases the sketch file used to own;
// they moved out with the code, so they are checked here now.
import { applyDim } from './dim-apply';
import type { Entity } from './geometry';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string, extra = '') => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fails++; };
const near = (a: number, b: number, m: string, tol = 1e-9) => ok(Math.abs(a - b) <= tol, m, `got=${a} want=${b}`);
const P = (x: number, y: number) => ({ x, y });

// A plain line takes a length by moving its b end.
{ const l = { t: 'line', a: P(0, 0), b: P(10, 0) } as unknown as Entity; const sketch = [l];
  applyDim(l, 'len', 25, { cons: [], sketch });
  const ln = l as unknown as { a: { x: number; y: number }; b: { x: number; y: number } };
  near(ln.b.x, 25, 'a plain line takes the typed length at its b end'); near(ln.a.x, 0, 'the a end stays put'); }

// A circle takes a diameter.
{ const c = { t: 'circle', c: P(0, 0), r: 5 } as unknown as Entity;
  applyDim(c, 'dia', 20, { cons: [], sketch: [c] });
  near((c as unknown as { r: number }).r, 10, 'a diameter of 20 gives a radius of 10'); }

// A rectangle takes a width and a height.
{ const r = { t: 'rect', a: P(0, 0), b: P(10, 5) } as unknown as Entity;
  applyDim(r, 'w', 30, { cons: [], sketch: [r] });
  near((r as unknown as { b: { x: number } }).b.x, 30, 'a rectangle takes the typed width');
  applyDim(r, 'h', 12, { cons: [], sketch: [r] });
  near((r as unknown as { b: { y: number } }).b.y, 12, 'a rectangle takes the typed height'); }

// A line whose b end is joined to a fillet arc moves its a end instead, so the arc keeps its radius.
{ const l = { t: 'line', a: P(0, 0), b: P(10, 0) } as unknown as Entity;
  const arc = { t: 'arc', a: P(10, 0), b: P(12, 2), m: P(12, 0) } as unknown as Entity;
  const cons = [{ k: 'aend', l: arc, m: l, v: 1 }];
  applyDim(l, 'len', 4, { cons, sketch: [l, arc] });
  const ln = l as unknown as { a: { x: number }; b: { x: number } };
  near(ln.b.x, 10, 'the joined end stays where the arc is'); near(ln.a.x, 6, 'the free end moves instead'); }

// Both ends joined to arcs: refuse, and leave the model exactly as it was.
{ const l = { t: 'line', a: P(0, 0), b: P(10, 0) } as unknown as Entity;
  const a1 = { t: 'arc', a: P(0, 0), b: P(-2, 2), m: P(-2, 0) } as unknown as Entity;
  const a2 = { t: 'arc', a: P(10, 0), b: P(12, 2), m: P(12, 0) } as unknown as Entity;
  const cons = [{ k: 'aend', l: a1, m: l, v: 0 }, { k: 'aend', l: a2, m: l, v: 1 }];
  const before = JSON.stringify(l);
  let threw = '';
  try { applyDim(l, 'len', 4, { cons, sketch: [l, a1, a2] }); } catch (e) { threw = (e as Error).message; }
  ok(threw.includes('Nothing changed'), 'a line joined at both ends refuses and says nothing changed', threw.slice(0, 60));
  ok(JSON.stringify(l) === before, 'the refused dimension left the line untouched'); }

// A zero or negative value is refused before anything moves.
{ const l = { t: 'line', a: P(0, 0), b: P(10, 0) } as unknown as Entity;
  let threw = false; try { applyDim(l, 'len', 0, { cons: [], sketch: [l] }); } catch { threw = true; }
  ok(threw, 'a dimension of 0 is refused'); }

console.log(log.join('\n'));
if (fails) { console.error(`${fails} dim-apply test(s) FAILED`); process.exit(1); }
console.log('dim-apply tests passed');
