// A drawn fillet stores the two relations that keep it joined to the lines it trimmed.
import { filletJoins, changedArcRadii } from './fillet-join';
import { filletCorner } from './geometry';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string, extra = '') => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fails++; };
const eq = (a: unknown, b: unknown, m: string) => ok(JSON.stringify(a) === JSON.stringify(b), m, `got=${JSON.stringify(a)} want=${JSON.stringify(b)}`);

// The case Mina draws: a 60 x 40 rectangle, R6 at the bottom-right corner (60, 0).
const bottom = { a: { x: 0, y: 0 }, b: { x: 60, y: 0 } };
const right = { a: { x: 60, y: 0 }, b: { x: 60, y: 40 } };
const f = filletCorner({ x: 60, y: 0 }, { x: 0, y: 0 }, { x: 60, y: 40 }, 6);
eq(f.t1, { x: 54, y: 0 }, 'the fillet cuts the bottom line at 54 mm');
eq([+f.t2.x.toFixed(6), +f.t2.y.toFixed(6)], [60, 6], 'the fillet cuts the right line at 6 mm up');
// After the trim the lines end at the tangent points, and the arc runs between them.
const bottomCut = { a: { x: 0, y: 0 }, b: { x: 54, y: 0 } };
const rightCut = { a: { x: 60, y: 6 }, b: { x: 60, y: 40 } };
const v = filletJoins(f.arc, [bottomCut, rightCut]);
eq(v, [1, 2], 'the arc start joins the bottom line end, the arc end joins the right line start');
eq(v[0], 1, 'bottom line: arc end 0 on line end 1');
eq(v[1], 2, 'right line: arc end 1 on line end 0');
ok((v[0]! >> 1 & 1) === 0 && (v[0]! & 1) === 1, 'the relation decodes to arc.a on bottom.b');
ok((v[1]! >> 1 & 1) === 1 && (v[1]! & 1) === 0, 'the relation decodes to arc.b on right.a');

// A line that does not touch the arc gets no relation, so nothing false is stored.
const far = { a: { x: 200, y: 200 }, b: { x: 260, y: 200 } };
eq(filletJoins(f.arc, [bottomCut, far]), [1, null], 'a line that does not meet the arc gets no relation');
// Rounding: a point within a micron still counts, a millimetre away does not.
eq(filletJoins({ a: { x: 54.0000004, y: 0 }, b: { x: 60, y: 6 } }, [bottomCut]), [1], 'a sub-micron gap still joins');
eq(filletJoins({ a: { x: 54.001, y: 0 }, b: { x: 60, y: 6 } }, [bottomCut]), [null], 'a millimetre gap does not join');
// The other corner of the same rectangle: the join must follow the arc, not the first line it finds.
const top = { a: { x: 0, y: 40 }, b: { x: 60, y: 40 } };
const g = filletCorner({ x: 60, y: 40 }, { x: 0, y: 40 }, { x: 60, y: 0 }, 6);
eq(filletJoins(g.arc, [{ a: { x: 0, y: 40 }, b: { x: 54, y: 40 } }, { a: { x: 60, y: 0 }, b: { x: 60, y: 34 } }]), [1, 3], 'the top-right corner joins the same way (the arc end lands on that line end)');

// A change that keeps the radius is fine; one that would alter it must be caught, not applied quietly.
const arcR6 = { t: 'arc', a: { x: 54, y: 0 }, b: { x: 60, y: 6 }, m: { x: 58.242641, y: 1.757359 } };
const movedEnd = { t: 'arc', a: { x: 64, y: 0 }, b: { x: 60, y: 6 }, m: { x: 58.242641, y: 1.757359 } };
const sameArc = { t: 'arc', a: { x: 54, y: 0 }, b: { x: 60, y: 6 }, m: { x: 58.242641, y: 1.757359 } };
eq(changedArcRadii([arcR6], [sameArc]).length, 0, 'an unchanged arc is not reported');
const ch = changedArcRadii([arcR6], [movedEnd]);
eq(ch.length, 1, 'moving one end without the mid point changes the radius and is reported');
ok(Math.abs(ch[0].was - 6) < 1e-3, 'the radius it was drawn with is reported', `was=${ch[0].was}`);
ok(Math.abs(ch[0].now - 6) > 1e-3, 'and the radius it would become', `now=${ch[0].now}`);
eq(changedArcRadii([arcR6], [movedEnd], [movedEnd]).length, 0, 'an arc the user is dimensioning on purpose is left alone');
eq(changedArcRadii([{ t: 'line', a: { x: 0, y: 0 }, b: { x: 1, y: 0 } }], [{ t: 'line', a: { x: 0, y: 0 }, b: { x: 2, y: 0 } }]).length, 0, 'lines are not arcs');

console.log(log.join('\n'));
if (fails) { console.error(`${fails} fillet-join test(s) FAILED`); process.exit(1); }
console.log('fillet-join tests passed');
