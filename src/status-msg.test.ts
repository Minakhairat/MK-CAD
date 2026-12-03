// A command click says what it did: the tool that was picked, or the dialog that was cancelled.
import { toolMessage, modCancelText, dialogOpenText, labelOf } from './status-msg';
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

console.log(log.join('\n'));
if (fails) { console.error(`${fails} status-msg test(s) FAILED`); process.exit(1); }
console.log('status-msg tests passed');
