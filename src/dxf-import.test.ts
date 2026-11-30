import { parseDxf } from './dxf-import';
const ok = (c: boolean, n: string) => { if (!c) { console.error('FAIL', n); process.exit(1); } console.log('ok', n); };
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const f = (hdr: string, body: string[]) => `0\nSECTION\n2\nHEADER\n${hdr}0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${body.join('')}0\nENDSEC\n0\nEOF\n`;
const d = f('9\n$INSUNITS\n70\n4\n', ['0\nLINE\n8\n0\n10\n0\n20\n0\n11\n10\n21\n5\n', '0\nCIRCLE\n10\n3\n20\n4\n40\n2\n', '0\nARC\n10\n0\n20\n0\n40\n10\n50\n0\n51\n90\n', '0\nLWPOLYLINE\n90\n3\n70\n1\n10\n0\n20\n0\n10\n4\n20\n0\n10\n4\n20\n3\n', '0\nSPLINE\n8\n0\n', '0\nTEXT\n1\nhi\n']);
const r = parseDxf(d);
ok(r.shapes.length === 6, 'line + circle + arc + 3 polyline segments = 6 shapes');
const ln = r.shapes[0]; ok(ln.t === 'line' && near(ln.b.x, 10) && near(ln.b.y, 5), 'line end point');
const ar = r.shapes[2]; ok(ar.t === 'arc' && near(ar.a.x, 10) && near(ar.b.y, 10) && near(ar.m.x, 10 * Math.cos(Math.PI / 4)), 'arc start, end and middle (CCW 0 to 90)');
ok(r.skipped.SPLINE === 1 && r.skipped.TEXT === 1, 'unsupported entities counted, not dropped silently');
const inch = parseDxf(f('9\n$INSUNITS\n70\n1\n', ['0\nLINE\n10\n0\n20\n0\n11\n1\n21\n0\n']));
ok(near((inch.shapes[0] as any).b.x, 25.4), 'inches converted to mm');
const wrap = parseDxf(f('', ['0\nARC\n10\n0\n20\n0\n40\n1\n50\n270\n51\n90\n'])); const w = wrap.shapes[0] as any; ok(near(w.m.x, 1) && near(w.m.y, 0), 'arc across 0 degrees: middle at angle 360');
for (const bad of ['hello', 'AutoCAD Binary DXF\r\n', '0\nSECTION\n2\nHEADER\n0\nENDSEC\n']) { let t = false; try { parseDxf(bad); } catch { t = true; } ok(t, 'refused: ' + bad.slice(0, 12).replace(/\n/g, ' ')); }
let t2 = false; try { parseDxf(f('', ['0\nLWPOLYLINE\n90\n2\n70\n0\n10\n0\n20\n0\n42\n0.5\n10\n1\n20\n0\n'])); } catch { t2 = true; } ok(!t2 && parseDxf(f('', ['0\nLWPOLYLINE\n90\n2\n70\n0\n10\n0\n20\n0\n42\n0.5\n10\n1\n20\n0\n'])).skipped['LWPOLYLINE with arc segments'] === 1, 'polyline with bulge skipped and reported');
console.log('dxf-import tests passed');
