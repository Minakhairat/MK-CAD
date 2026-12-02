// Tangent default: a tangent circle keeps its radius and slides onto the line or circle, with no typed radius.
// Unticking "Tangent keeps the circle radius" must give the older resize behaviour back. Numbers checked against the kernel.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const sc = async (wx, wy) => p.evaluate(([wx, wy]) => { const sk = document.getElementById('sk'); const r = sk.getBoundingClientRect(); const c = window.__cad.cam(); const d = devicePixelRatio; return [r.left + ((wx - c.x) * c.s + sk.width / 2) / d, r.top + (-(wy - c.y) * c.s + sk.height / 2) / d]; }, [wx, wy]);
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(220); };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const sk = async () => p.evaluate(() => window.__cad.sketchNow());
const fresh = async () => { await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(900); };
const near = (a, v, t = 1e-6) => Math.abs(a - v) <= t;
const distPtLine = (q, l) => Math.abs((l.b.x - l.a.x) * (l.a.y - q.y) - (l.a.x - q.x) * (l.b.y - l.a.y)) / Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);

// The box is there, on by default, and says what it does.
const box = await p.$('#tkeep');
ok('the "Tangent keeps the circle radius" box is in the sketch panel', !!box);
ok('the box is ticked by default', (await p.$eval('#tkeep', (e) => e.checked)) === true);

await p.click('#startsk'); await p.click('#ppxy'); await w(300);

// A) line case: circle r5 at (20,10), line along y = 0. Nothing is pinned.
await p.click('[data-tool="line"]'); await click(0, 0); await click(40, 0); await w(220); await p.keyboard.press('Escape'); await w(200);
await p.click('[data-tool="circle"]'); await w(180); await click(20, 10); await click(25, 10); await w(220); await p.keyboard.press('Escape'); await w(200);
let s = await sk();
let L0 = s.filter((e) => e.t === 'line')[0], C0 = s.filter((e) => e.t === 'circle')[0];
console.log('A before', JSON.stringify({ circle: { c: C0.c, r: C0.r }, gap: +distPtLine(C0.c, L0).toFixed(4) }));
ok('A: circle r 5 centred at (20, 10), 10 mm from the line, nothing pinned', near(C0.r, 5) && near(distPtLine(C0.c, L0), 10, 1e-6) && !s.some((e) => e.t === 'circle' && e.r !== 5) );
await p.click('[data-tool="ctan"]'); await w(180); await click(25, 10); await click(10, 0); await w(2500);
s = await sk();
let L1 = s.filter((e) => e.t === 'line')[0], C1 = s.filter((e) => e.t === 'circle')[0];
const gapA = distPtLine(C1.c, L1);
console.log('A after', JSON.stringify({ circle: { c: C1.c, r: C1.r }, gap: +gapA.toFixed(6) }), '| msg', (await txt('msg')).slice(0, 120));
ok('A: the Tangent is applied', /Constraint applied/.test(await txt('msg')));
ok('A: the 5 mm radius is kept (not resized)', near(C1.r, 5, 1e-6));
ok('A: the circle slid onto the line, centre (20, 5)', near(C1.c.x, 20, 1e-4) && near(C1.c.y, 5, 1e-4));
ok('A: distance from centre to line equals the radius', near(gapA, C1.r, 1e-4));
ok('A: the line did not move', near(L1.a.x, 0, 1e-6) && near(L1.a.y, 0, 1e-6) && near(L1.b.x, 40, 1e-6) && near(L1.b.y, 0, 1e-6));
ok('A: the message states the kept radius', /kept its radius \(r = 5 mm\)/.test(await txt('msg')));
await p.screenshot({ path: '/downloads/tangent-keep-line.png' });

// B) circle case: two circles, the first keeps its radius and moves to r1 + r2
await fresh();
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="circle"]'); await w(180); await click(0, 0); await click(5, 0); await w(220); await p.keyboard.press('Escape'); await w(150);
await p.click('[data-tool="circle"]'); await w(180); await click(20, 0); await click(30, 0); await w(220); await p.keyboard.press('Escape'); await w(200);
s = await sk();
console.log('B before', JSON.stringify(s.filter((e) => e.t === 'circle').map((e) => ({ c: e.c, r: e.r }))));
await p.click('[data-tool="ctan"]'); await w(180); await click(5, 0); await click(30, 0); await w(2500);
s = await sk();
const cs = s.filter((e) => e.t === 'circle');
const A2 = cs[0], B2 = cs[1];
const dAB = Math.hypot(A2.c.x - B2.c.x, A2.c.y - B2.c.y);
console.log('B after', JSON.stringify({ A: { c: A2.c, r: A2.r }, B: { c: B2.c, r: B2.r }, d: +dAB.toFixed(4) }), '| msg', (await txt('msg')).slice(0, 120));
ok('B: the Tangent is applied', /Constraint applied/.test(await txt('msg')));
ok('B: the first circle kept r 5', near(A2.r, 5, 1e-6));
ok('B: the second circle kept r 10', near(B2.r, 10, 1e-6));
ok('B: the centres are 15 mm apart (5 + 10)', near(dAB, 15, 1e-4));
ok('B: the first circle moved to (5, 0)', near(A2.c.x, 5, 1e-4) && near(A2.c.y, 0, 1e-4));
await p.screenshot({ path: '/downloads/tangent-keep-circles.png' });

// C) the older behaviour is still reachable: untick the box, and the same line case resizes the circle
await fresh();
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('#tkeep'); await w(150);
ok('C: unticking the box works', (await p.$eval('#tkeep', (e) => e.checked)) === false);
await p.click('[data-tool="line"]'); await click(0, 0); await click(40, 0); await w(220); await p.keyboard.press('Escape'); await w(200);
await p.click('[data-tool="circle"]'); await w(180); await click(20, 10); await click(25, 10); await w(220); await p.keyboard.press('Escape'); await w(200);
await p.click('[data-tool="ctan"]'); await w(180); await click(25, 10); await click(10, 0); await w(2500);
s = await sk();
const C3 = s.filter((e) => e.t === 'circle')[0], L3 = s.filter((e) => e.t === 'line')[0];
console.log('C after', JSON.stringify({ circle: { c: C3.c, r: C3.r } }), '| msg', (await txt('msg')).slice(0, 120));
ok('C: with the box unticked the circle resizes (radius 6.4294, the old behaviour)', near(C3.r, 6.4294, 1e-3));
ok('C: the resized circle is still tangent', near(distPtLine(C3.c, L3), C3.r, 1e-4));
ok('C: the message reports the changed radius', /radius changed from 5 to 6\.4294 mm/.test(await txt('msg')));
await p.screenshot({ path: '/downloads/tangent-resize-fallback.png' });

await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
