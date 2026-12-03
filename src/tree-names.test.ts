// Long names in the model browser end with an ellipsis and keep the full name on the row.
import { TREE_NAME_CSS, titleOf } from './tree-names';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string, extra = '') => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fails++; };
const eq = (a: unknown, b: unknown, m: string) => ok(a === b, m, `got=${JSON.stringify(a)} want=${JSON.stringify(b)}`);

ok(/text-overflow:ellipsis/.test(TREE_NAME_CSS), 'the name ends with an ellipsis');
ok(/overflow:hidden/.test(TREE_NAME_CSS), 'the name is clipped rather than pushed over the pane edge');
ok(/min-width:0/.test(TREE_NAME_CSS), 'the name may shrink inside the flex row');
ok(/white-space:nowrap/.test(TREE_NAME_CSS), 'the name never wraps or breaks inside a word');
ok(/\.node>\.nm/.test(TREE_NAME_CSS), 'the rule targets only the name span, not the icon or the row');

eq(titleOf('Fillet4 (4 mm, 2 picked edges of the part)'), 'Fillet4 (4 mm, 2 picked edges of the part)', 'the whole name is the title');
eq(titleOf('  Rib3   6 mm wide  wall, 20 mm high '), 'Rib3 6 mm wide wall, 20 mm high', 'runs of whitespace collapse in the title');
eq(titleOf('   '), null, 'a blank name has no title');
eq(titleOf(''), null, 'an empty name has no title');

console.log(log.join('\n'));
if (fails) { console.error(`${fails} tree-names test(s) FAILED`); process.exit(1); }
console.log('tree-names tests passed');
