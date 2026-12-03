// Dialogs fit the window: the body scrolls, the buttons stay reachable.
import { readFileSync } from 'node:fs';
import { bodyMaxHeight, dialogIdsInHtml, installDialogFit } from './dialog-fit';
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

console.log(log.join('\n'));
if (fails) { console.error(`${fails} dialog-fit test(s) FAILED`); process.exit(1); }
console.log('dialog-fit tests passed');
