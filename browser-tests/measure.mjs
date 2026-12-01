// Inspect > Measure: two clicks on the part give the distance and the X, Y, Z differences. Clicking near a
// corner snaps to that corner, so the numbers are the model's, not a pixel guess.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const meas = () => p.evaluate(() => window.__cad.measure());
const near = (a, c, t = 1e-3) => Math.abs(a - c) <= t;

await p.evaluate(() => window.__cad.load(JSON.stringify({ version: 1, features: [{ kind: 'extrude', depth: 10, sketch: [{ t: 'rect', a: { x: 0, y: 0 }, b: { x: 40, y: 30 } }] }] })));
await w(4500);
await p.click('#nav button[data-view="all"]'); await w(600);

// The Inspect tab must offer Measure instead of the "not built yet" note.
await p.click('#tabs button[data-tab="inspect"]');
await w(400);
const shown = await p.evaluate(() => { const b = document.getElementById('measure'); if (!b) return null; const r = b.getBoundingClientRect(); return { disabled: b.disabled, w: r.width, h: r.height, pane: b.closest('.tabpane')?.id, shown: b.closest('.tabpane')?.classList.contains('show') }; });
ok('Measure is a live button on the Inspect tab', !!shown && !shown.disabled && shown.w > 10 && shown.h > 10, JSON.stringify(shown));

// Two corners of the top face: 40 mm apart in X and 30 in Y, so 50 mm exactly.
const at = (pt) => p.evaluate((q) => window.__cad.screenOf(q), pt);
await p.click('#measure'); await w(250);
ok('Measure asks for the first point', /^Measure: click the first point/.test(await msg()));
let a = await at([0, 0, 10]); let c = await at([40, 30, 10]);
await p.mouse.click(a[0], a[1]); await w(400);
ok('the first point is taken and reported', /^Measure: first point at 0\.000, 0\.000, 10\.000/.test(await msg()), await msg());
await p.mouse.click(c[0], c[1]); await w(500);
let m = await meas(); let t = await msg();
ok('corner to corner is 50.000 mm', near(m.last.d, 50), 'd=' + m.last.d.toFixed(6));
ok('the X difference is 40.000 mm', near(m.last.dx, 40), 'dx=' + m.last.dx.toFixed(6));
ok('the Y difference is 30.000 mm', near(m.last.dy, 30), 'dy=' + m.last.dy.toFixed(6));
ok('the Z difference is 0.000 mm', near(m.last.dz, 0), 'dz=' + m.last.dz.toFixed(6));
ok('both ends snapped to corners', m.last.snapped[0] === true && m.last.snapped[1] === true, JSON.stringify(m.last.snapped));
ok('the status line carries the number', /^Measure: 50\.000 mm apart\./.test(t), t);
ok('Measure finished and cleared its pick state', m.on === false);

// A second measurement along one edge: 40 mm.
await p.click('#measure'); await w(200);
a = await at([0, 0, 10]); c = await at([40, 0, 10]);
await p.mouse.click(a[0], a[1]); await w(300);
await p.mouse.click(c[0], c[1]); await w(400);
m = await meas();
ok('edge along X is 40.000 mm', near(m.last.d, 40) && near(m.last.dy, 0), 'd=' + m.last.d.toFixed(6) + ' dy=' + m.last.dy.toFixed(6));

// A click on empty space refuses and keeps Measure waiting for a point.
await p.click('#measure'); await w(200);
const box = await p.$eval('#v3', (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top }; });
await p.mouse.click(box.x + 6, box.y + 6); await w(400);
m = await meas();
ok('a click on empty space refuses with a reason', /no part under that click/.test(await msg()), await msg());
ok('the refusal does not record a point', m.pts.length === 0 && m.on === true, JSON.stringify({ pts: m.pts.length, on: m.on }));

await p.screenshot({ path: '/downloads/measure.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
