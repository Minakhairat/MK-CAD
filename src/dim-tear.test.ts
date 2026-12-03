// A dimension that would tear a profile is refused, and the sketch stays as it was.
import { joints, tornBy, endsOf } from './dim-tear';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string, extra = '') => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fails++; };
const eq = (a: unknown, b: unknown, m: string) => ok(a === b, m, `got=${JSON.stringify(a)} want=${JSON.stringify(b)}`);
const L = (x1: number, y1: number, x2: number, y2: number) => ({ t: 'line', a: { x: x1, y: y1 }, b: { x: x2, y: y2 } });

// Four lines that meet at their corners: the closed rectangle from the friction log.
const rect = [L(0, 0, 54, 0), L(54, 0, 54, 40), L(54, 40, 0, 40), L(0, 40, 0, 0)];
eq(joints(rect), 4, 'a rectangle of four lines has four joints, one per corner');
eq(endsOf(L(0, 0, 1, 1)).length, 2, 'a line has two ends');
eq(endsOf({ t: 'circle', c: { x: 0, y: 0 }, r: 3 }).length, 0, 'a circle has no ends that can meet anything');
eq(endsOf({ t: 'arc', a: { x: 0, y: 0 }, b: { x: 1, y: 0 }, m: { x: 0.5, y: 1 } }).length, 2, 'an arc has two ends');

// The defect: the bottom line goes 54 -> 64 and the corner leaves the arc behind.
const torn = [L(0, 0, 64, 0), L(54, 0, 54, 40), L(54, 40, 0, 40), L(0, 40, 0, 0)];
eq(joints(torn), 3, 'stretching one line drops a joint');
ok(tornBy(rect, torn) !== null, 'a change that opens the profile is refused');
ok(/Nothing changed/.test(tornBy(rect, torn) as string), 'the refusal says nothing changed');
ok(/2 points|1 point/.test(tornBy(rect, torn) as string), 'the refusal says how many meeting points come apart');

// A change that keeps every joint is allowed, even when it moves the whole loop.
const moved = rect.map((e) => ({ ...e, a: { x: e.a.x + 10, y: e.a.y }, b: { x: e.b.x + 10, y: e.b.y } }));
eq(tornBy(rect, moved), null, 'moving the whole profile keeps every joint and is allowed');
eq(tornBy(rect, rect), null, 'an unchanged sketch is never refused');

// Nothing to tear: an open sketch with one line.
const one = [L(0, 0, 20, 0)];
eq(tornBy(one, [L(0, 0, 30, 0)]), null, 'a lone line has no joint to lose');

// The snapshot form the app hands in: { ents: [...] }.
ok(tornBy({ ents: rect, dims: [] }, torn) !== null, 'the sketch snapshot is accepted as the before state');
eq(tornBy({ dims: [] }, torn), null, 'a snapshot with no shapes cannot be judged and is not refused');

// Tolerance: a joint that moves less than a micron still counts as meeting.
const tiny = [L(0, 0, 54, 0), L(54 + 1e-9, 0, 54, 40), L(54, 40, 0, 40), L(0, 40, 0, 0)];
eq(tornBy(rect, tiny), null, 'a joint that moves by a nanometre is not a tear');

console.log(log.join('\n'));
if (fails) { console.error(`${fails} dim-tear test(s) FAILED`); process.exit(1); }
console.log('dim-tear tests passed');
