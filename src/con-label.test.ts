// Every constraint kind the solver accepts must have a glyph. A missing one used to draw "undefined" on the sketch.
import { conLabel, CON_LABELS } from './con-label';
import { LINE_KINDS } from './solver-core';
const log: string[] = []; let fails = 0;
const ok = (c: boolean, m: string, extra = '') => { log.push(`${c ? 'PASS' : 'FAIL'} ${m}${extra ? ' ' + extra : ''}`); if (!c) fails++; };

// Two kinds are drawn by their own code path instead of the glyph map: a length has no marker, and a
// coincident point gets a circle. Everything else must come from the map.
const OWN_PATH = ['len', 'coin'];
for (const k of OWN_PATH) ok((LINE_KINDS as string[]).includes(k), `${k} is a real constraint kind, so listing it as drawn elsewhere cannot go stale`);
for (const k of LINE_KINDS) ok(OWN_PATH.includes(k) || conLabel(k).length > 0, `line constraint ${k} has a glyph or its own drawing path`, `got=${JSON.stringify(conLabel(k))}`);
ok(conLabel('ang') === '\u2220', 'an angle constraint draws the angle sign', conLabel('ang'));
ok(conLabel('nope') === '', 'an unknown kind draws nothing instead of the word undefined', JSON.stringify(conLabel('nope')));
ok(!Object.values(CON_LABELS).some((v) => v === undefined || (v as unknown) === undefined), 'no glyph in the map is undefined');
ok(Object.values(CON_LABELS).every((v) => typeof v === 'string' && v.length > 0), 'every glyph in the map is a visible character');

console.log(log.join('\n'));
if (fails) { console.error(`${fails} con-label test(s) FAILED`); process.exit(1); }
console.log('con-label tests passed');
