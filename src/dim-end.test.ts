// A length dimension drives the free end of a line, never the end joined to a fillet arc.
import { dimMovingEnd } from './dim-end';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string, extra = '') => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fails++; };
const eq = (a: unknown, b: unknown, m: string) => ok(a === b, m, `got=${JSON.stringify(a)} want=${JSON.stringify(b)}`);

eq(dimMovingEnd(false, false), 'b', 'a plain line keeps today behaviour: the b end moves');
eq(dimMovingEnd(false, true), 'a', 'when the b end is joined to an arc, the a end moves instead');
eq(dimMovingEnd(true, false), 'b', 'when the a end is joined, the b end moves');
eq(dimMovingEnd(true, true), null, 'a line joined at both ends cannot change length without breaking an arc');
ok(dimMovingEnd(false, true) !== dimMovingEnd(true, false), 'the two one-end cases drive opposite ends');

console.log(log.join('\n'));
if (fails) { console.error(`${fails} dim-end test(s) FAILED`); process.exit(1); }
console.log('dim-end tests passed');
