// Dialogs fit the window: the body scrolls, the buttons stay reachable.
import { readFileSync } from 'node:fs';
import { bodyMaxHeight, dialogIdsInHtml, installDialogFit, shrinkHeights } from './dialog-fit';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string, extra = '') => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fails++; };
const eq = (a: unknown, b: unknown, m: string) => ok(a === b, m, `got=${JSON.stringify(a)} want=${JSON.stringify(b)}`);

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ids = dialogIdsInHtml(html);
// Every floating dialog the app has today: the shared feature dialog, the Move dialog, the work
// axis dialog, the work plane dialog and the older small dialog.
for (const want of ['mdlg', 'xdlg', 'wadlg', 'pp', 'dlg']) ok(ids.includes(want), `the markup's ${want} dialog is found`, `[${ids.join(',')}]`);
ok(ids.length >= 5, 'every dialog in the markup is covered', `found ${ids.length}`);
ok(!ids.includes('ribbon') && !ids.includes('browser') && !ids.includes('props'), 'panes with no title of their own are left alone');

// The body may take the room under the dialog's own top, less the title, the button row and a margin.
eq(bodyMaxHeight(800, 180, 24, 36), 548, 'desktop 1280 x 800, Hole dialog: body gets 548 px');
eq(bodyMaxHeight(844, 235, 24, 36), 537, 'phone 390 x 844: body gets 537 px');
eq(bodyMaxHeight(800, 12, 24, 36), 716, 'a dialog at the top of the window may use more of it');
eq(bodyMaxHeight(300, 250, 24, 36), 80, 'a short window still leaves a usable body instead of a negative height');
ok(bodyMaxHeight(800, 180, 24, 36) < 800 - 180, 'the body is always shorter than the window below the dialog');

// The numbers above are the real geometry the Hole dialog had before the fix: 648 px tall at y = 180
// with the buttons at y = 797..821 in an 800 px window. With a 548 px body the buttons land at 771..795.
const buttonsBottom = 180 + 24 + bodyMaxHeight(800, 180, 24, 36) + 36;
ok(buttonsBottom <= 800, 'the button row ends inside the window', `bottom=${buttonsBottom}`);

ok(typeof installDialogFit === 'function', 'installDialogFit is exported');

// A dialog nested inside another div is still found, and an inner title does not make its parent a dialog.
const nested = '<div id="outer"><div id="inner"><h5>t</h5><div class="in">x</div><div class="ok"><button>OK</button></div></div></div>';
eq(JSON.stringify(dialogIdsInHtml(nested)), '["inner"]', 'only the element that holds the title is a dialog');
const noFooter = '<div id="pp2"><h5>t</h5><div class="in"><button>Cancel</button></div></div>';
eq(JSON.stringify(dialogIdsInHtml(noFooter)), '["pp2"]', 'a dialog whose buttons live in its body is still fitted');


// A dialog can hold several sections between its title and its buttons (Extrude has one per heading).
// The room is shared out by cutting the tallest section first, so short rows stay whole.
eq(JSON.stringify(shrinkHeights([19, 32, 199], 276)), '[null,null,null]', 'sections that fit are left alone');
const extrude = shrinkHeights([19, 32, 19, 199, 19, 52, 0, 19], 276);
ok(extrude[3] === 116, 'the tallest section gives up the overflow', `got=${extrude[3]}`);
ok(extrude.filter((c) => c !== null).length === 1, 'the other sections keep their height');
const before = [19, 32, 19, 199, 19, 52, 0, 19];
eq(extrude.reduce<number>((a, c, i) => a + (c === null ? before[i] : c), 0), 276, 'the sections together take exactly the room');
const two = shrinkHeights([300, 300], 200);
ok(two[0] === 60 && two[1] === 140, 'two tall sections share the cut, tallest first', `got=${JSON.stringify(two)}`);
const floored = shrinkHeights([100], 50, 60);
ok(floored[0] === 60, 'a section is never cut below the floor', `got=${JSON.stringify(floored)}`);
eq(JSON.stringify(shrinkHeights([], 100)), '[]', 'a dialog with no sections needs no caps');


// The number keypad covers the bottom of a phone screen, so the dialog has to end above it.
eq(bodyMaxHeight(844, 235, 60, 0, 12, 201), 336, 'phone with the keypad open: the body ends above the keypad');
eq(bodyMaxHeight(844, 235, 60, 0), 537, 'without the keypad the body may use the whole screen below the title');
ok(bodyMaxHeight(844, 235, 60, 0, 12, 201) < bodyMaxHeight(844, 235, 60, 0), 'the keypad always takes room away, never adds it');
eq(bodyMaxHeight(844, 235, 60, 0, 12, 0), 537, 'a reserved height of zero changes nothing');
eq(bodyMaxHeight(300, 250, 24, 36, 12, 400), 80, 'a keypad taller than the screen still leaves a usable body');

console.log(log.join('\n'));
if (fails) { console.error(`${fails} dialog-fit test(s) FAILED`); process.exit(1); }
console.log('dialog-fit tests passed');
