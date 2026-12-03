// The point-to-point distance helpers: which end was picked, the distance, the label point and the label text.
import { nearestEnd, endPoint, ppDist, ppAnchor, ppText, pickEnd } from './dim-pts';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string, extra = '') => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fails++; };
const near = (a: number, b: number, m: string, tol = 1e-9) => ok(Math.abs(a - b) <= tol, m, `got=${a} want=${b}`);
const P = (x: number, y: number) => ({ x, y });
const l = { a: P(0, 0), b: P(10, 0) };

ok(nearestEnd(l, P(0.4, 0.3)) === 0, 'a pick near the a end chooses a');
ok(nearestEnd(l, P(9.6, 0.3)) === 1, 'a pick near the b end chooses b');
ok(nearestEnd(l, P(5, 0)) === 0, 'a pick exactly halfway goes to a, so the choice never wobbles');
near(endPoint(l, 0).x, 0, 'end 0 is the a end');
near(endPoint(l, 1).x, 10, 'end 1 is the b end');

near(ppDist(P(0, 0), P(3, 4)), 5, 'the distance between two points');
near(ppDist(P(2, 2), P(2, 2)), 0, 'the distance from a point to itself is zero');
const m1 = ppAnchor(P(0, 0), P(10, 4));
near(m1.x, 5, 'the label sits halfway (x)'); near(m1.y, 2, 'the label sits halfway (y)');

ok(ppText(12.5) === '12.5', 'the label reads the distance', ppText(12.5));
ok(ppText(12.0004) === '12', 'trailing zeros are dropped', ppText(12.0004));
ok(ppText(12.5, true) === '(12.5)', 'a reference distance reads in parentheses', ppText(12.5, true));

// Picking a point: the nearest line end wins, and a pick far from every end picks nothing.
{ const a = { a: P(0, 0), b: P(10, 0) }, b = { a: P(10, 20), b: P(30, 20) };
  const h = pickEnd(P(10.2, 0.1), [a, b], 1);
  ok(!!h && h.i === 0 && h.e === 1, 'the nearest line end is picked', JSON.stringify(h));
  const h2 = pickEnd(P(10.2, 19.9), [a, b], 1);
  ok(!!h2 && h2.i === 1 && h2.e === 0, 'the second line end is picked when it is nearer', JSON.stringify(h2));
  ok(pickEnd(P(5, 10), [a, b], 1) === null, 'a pick away from every end picks nothing'); }

console.log(log.join('\n'));
if (fails) { console.error(`${fails} dim-pts test(s) FAILED`); process.exit(1); }
console.log('dim-pts tests passed');
