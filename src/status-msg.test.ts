// A command click says what it did: the tool that was picked, or the dialog that was cancelled.
import { toolMessage, modCancelText, dialogOpenText, labelOf, saveOk, saveSketchNotPacked, saveText, keptSketchNote, pendingSketchLabel, newDocText, dimDeleteAsk, dimDeleteNone, dimDeleteDone } from './status-msg';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string, extra = '') => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fails++; };
const eq = (a: unknown, b: unknown, m: string) => ok(a === b, m, `got=${JSON.stringify(a)} want=${JSON.stringify(b)}`);

const line = toolMessage('Line', 'Line: click points; each click continues the chain; Esc ends');
const circle = toolMessage('Circle', null);
const dim = toolMessage('Dimension', 'Dimension: click a line, circle, arc or rectangle edge, then type the value');
eq(line, 'Line: click points; each click continues the chain; Esc ends.', 'a tool with a tooltip that names it says the tooltip');
eq(circle, 'Circle tool selected.', 'a tool with no tooltip still says which tool is on');
eq(dim, 'Dimension: click a line, circle, arc or rectangle edge, then type the value.', 'the dimension tool says what to click');
ok(line !== circle && circle !== dim && line !== dim, 'three tools in a row give three different messages');
eq(toolMessage('Trim', 'Remove the part of a line between two crossings'), 'Trim tool selected. Remove the part of a line between two crossings.', 'a tooltip that does not name the tool gets the name in front');
eq(toolMessage('  ', null), 'Tool selected.', 'a button with no label still says something');
eq(toolMessage('Circle', '  '), 'Circle tool selected.', 'a blank tooltip is ignored');

eq(modCancelText('fillet', null, ''), 'Fillet cancelled. Nothing was added. The model is unchanged.', 'cancelling a new feature says nothing was added and the model is unchanged');
eq(modCancelText('fillet', 3, 'Fillet'), 'Fillet edit cancelled. Fillet4 is unchanged: nothing in the model was touched.', 'cancelling an edit names the feature and says it is unchanged');
eq(modCancelText('hole', 0, 'Hole'), 'Hole edit cancelled. Hole1 is unchanged: nothing in the model was touched.', 'the first feature is named Hole1, not Hole0');
eq(modCancelText(null, null, ''), 'Feature cancelled. Nothing was added. The model is unchanged.', 'a dialog with no kind still speaks');
ok(/unchanged/.test(modCancelText('shell', 2, 'Shell')), 'every cancel message says the model is unchanged');

eq(dialogOpenText('Fillet'), 'Fillet dialog open. Set the values and press OK, or Cancel to leave the model as it is.', 'opening a dialog says the model is untouched until OK');
eq(dialogOpenText(' Hole '), 'Hole dialog open. Set the values and press OK, or Cancel to leave the model as it is.', 'the dialog title is used as it is shown');
eq(dialogOpenText(''), 'Feature dialog open. Set the values and press OK, or Cancel to leave the model as it is.', 'a dialog with no title still speaks');
ok(dialogOpenText('Rib') !== dialogOpenText('Fillet'), 'two dialogs in a row give two different messages');

const dimBtn = [{ tag: 'svg', nodeType: 1, text: '4.0' }, { tag: '', nodeType: 3, text: 'Dimension' }];
eq(labelOf(dimBtn), 'Dimension', 'the glyph text inside the icon never reaches the tool name');
eq(labelOf([{ tag: 'svg', nodeType: 1, text: 'R' }, { tag: 'SPAN', nodeType: 1, text: 'Radius' }]), 'Radius', 'a label in a span is still the name');
eq(labelOf([{ tag: '', nodeType: 3, text: ' Line ' }, { tag: '', nodeType: 3, text: 'chain' }]), 'Line chain', 'the button\'s own text nodes are joined and trimmed');
eq(labelOf([{ tag: 'svg', nodeType: 1, text: '4.0' }]), '', 'a button with only an icon has no name');
eq(toolMessage(labelOf(dimBtn), 'Dimension: click a line, circle, arc or rectangle edge, then type the value'), 'Dimension: click a line, circle, arc or rectangle edge, then type the value.', 'the dimension message names the tool, not the glyph');

// Save must never claim more than it stored.
const full = saveText({ sketchMode: false, shapes: 0, src: null, detail: 0 });
eq(full, saveOk(), 'a model save says the file was saved');
eq(saveText({ sketchMode: true, shapes: 3, src: { ents: [] }, detail: 2 }), saveOk(), 'a sketch that packed with its dimensions is a clean save');
eq(saveText({ sketchMode: true, shapes: 3, src: null, detail: 0 }), saveOk(), 'a sketch with no dimensions or constraints has nothing to lose, so the save is clean');
eq(saveText({ sketchMode: true, shapes: 3, src: null, detail: 2 }), saveSketchNotPacked(), 'a sketch whose dimensions could not be packed gets the honest message, not a clean save');
eq(saveText({ sketchMode: false, shapes: 0, src: null, detail: 2 }), saveOk(), 'a part save is a clean save whatever is left over');
ok(!/^Saved part\.cadlite\.json\.$/.test(saveSketchNotPacked()), 'the not-packed message never reads as a plain success');
ok(/dimensions/.test(saveSketchNotPacked()) && /constraints/.test(saveSketchNotPacked()), 'the not-packed message names what is missing');
ok(/not in the file/.test(saveSketchNotPacked()), 'the not-packed message says the dimensions are not in the file');
ok(/Keep this page open/.test(saveSketchNotPacked()), 'the not-packed message says where the dimensions still are');

// A kept unfinished sketch is visible after a reload.
ok(keptSketchNote().startsWith(' '), 'the note appends cleanly to the Opened line');
ok(/unfinished sketch/i.test(keptSketchNote()) && /Start 2D Sketch/.test(keptSketchNote()), 'the note says a sketch is waiting and how to continue it');
eq(pendingSketchLabel(true), 'Unfinished sketch (kept from last time)', 'the tree says the sketch was kept from the last session');
eq(pendingSketchLabel(false), 'Sketch (not used yet)', 'a sketch drawn in this session keeps the plain label');
ok(!/not used yet/.test(pendingSketchLabel(true)), 'a kept sketch is never labelled as if it were brand new');
ok(/New part/.test(newDocText()) && /Open a saved file/.test(newDocText()), 'New Part says the old model is gone and how to get it back');

// Deleting one dimension speaks for itself.
ok(/Double-click/.test(dimDeleteAsk()) && /Delete/.test(dimDeleteAsk()), 'the delete button says what to do first when nothing is open');
ok(/no dimension here/.test(dimDeleteNone()), 'deleting with nothing to delete says so plainly');
ok(/deleted/.test(dimDeleteDone('Angle')) && /Undo/.test(dimDeleteDone('Angle')), 'a deleted dimension says it went and that undo brings it back');
ok(dimDeleteDone('Angle').startsWith('Angle '), 'the message names the kind that was deleted');
ok(dimDeleteDone('Length') !== dimDeleteDone('Angle'), 'two kinds give two different messages');

console.log(log.join('\n'));
if (fails) { console.error(`${fails} status-msg test(s) FAILED`); process.exit(1); }
console.log('status-msg tests passed');
