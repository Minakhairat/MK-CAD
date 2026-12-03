import { boxTop } from './dim-box';
let bad = 0;
const ok = (c: boolean, m: string) => { if (c) console.log('PASS ' + m); else { bad++; console.error('FAIL ' + m); } };
ok(boxTop(100, 370, 844) === 100, 'a box that fits stays where the click put it');
ok(boxTop(578, 370, 844) === 468, 'a box hanging off the bottom is slid up until it fits (578 -> 468)');
ok(boxTop(0, 370, 844) === 6, 'a box above the top edge is pulled down to the margin');
ok(boxTop(-40, 200, 800) === 6, 'a negative top is clamped to the margin');
ok(boxTop(500, 200, 600) === 394, 'a short window clamps to the bottom margin');
ok(boxTop(10, 2000, 800) === 6, 'a box taller than the window sits at the top margin, not off-screen');
if (bad) { console.error(bad + ' dim-box assertion(s) failed'); process.exit(1); }
console.log('dim-box tests passed');
