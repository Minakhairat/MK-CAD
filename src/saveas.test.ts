// Save As name rules.
import { fileNameFrom } from './saveas';
const log: string[] = []; let fails = 0;
const eq = (a: unknown, b: unknown, m: string) => { const ok = a === b; log.push(`${ok ? 'PASS' : 'FAIL'} ${m} got=${JSON.stringify(a)} want=${JSON.stringify(b)}`); if (!ok) fails++; };
eq(fileNameFrom('bracket'), 'bracket.cadlite.json', 'plain name gets the ending');
eq(fileNameFrom('  bracket v2 '), 'bracket v2.cadlite.json', 'spaces kept inside, trimmed outside');
eq(fileNameFrom('bracket.cadlite.json'), 'bracket.cadlite.json', 'the ending is not doubled');
eq(fileNameFrom('bracket.json'), 'bracket.cadlite.json', 'a plain .json becomes .cadlite.json');
eq(fileNameFrom('a/b\\c:d'), 'a_b_c_d.cadlite.json', 'path characters are replaced');
eq(fileNameFrom('../secret'), '_secret.cadlite.json', 'leading dots and slashes cannot escape a folder');
eq(fileNameFrom(''), null, 'empty name is refused');
eq(fileNameFrom('   '), null, 'blank name is refused');
eq(fileNameFrom('///'), null, 'only separators is refused');
eq(fileNameFrom(null), null, 'cancel gives null');
eq(fileNameFrom('x'.repeat(200)), 'x'.repeat(80) + '.cadlite.json', 'long names are cut to 80 characters');
console.log(log.join('\n')); console.log(fails ? `FAIL: ${fails}` : 'saveas tests passed'); process.exit(fails ? 1 : 0);
