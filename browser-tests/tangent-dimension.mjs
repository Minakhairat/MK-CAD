import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(250); };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const ents = async () => p.evaluate(() => { const d = JSON.parse(window.__cad.serialize()); return d.sketch && d.sketch.length ? d.sketch : (d.features.length ? d.features[0].sketch : []); });
const geom = async () => { const e = await ents(); const line = e.find((q) => q.t === 'line'), cir = e.find((q) => q.t === 'circle'); if (!line || !cir) return null; const d = Math.abs((line.b.x - line.a.x) * (line.a.y - cir.c.y) - (line.a.x - cir.c.x) * (line.b.y - line.a.y)) / Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y); return { d, r: cir.r, cx: cir.c.x, cy: cir.c.y }; };
const near = (a, v, t = 0.002) => Math.abs(a - v) <= t;

await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="line"]'); await click(0, 0); await click(40, 0); await w(300);
await p.click('[data-tool="circle"]'); await click(20, 10); await click(25, 10); await w(300); await p.keyboard.press('Escape'); await w(400);
let g0 = await geom(); console.log('before', JSON.stringify(g0));
ok('a 5 mm circle 10 mm above the line is not tangent yet', near(g0.r, 5) && near(g0.d, 10));

await p.click('[data-tool="ctan"]'); await w(200);
await click(25, 10); await click(20, 0); await w(1800);
let g1 = await geom(); console.log('after tangent', JSON.stringify(g1));
ok('Tangent makes the circle touch the line', near(g1.d, g1.r, 0.002));
ok('the circle moved instead of the line', near(g1.r, 6.4294, 0.002) && near(g1.cy, 6.4294, 0.002));
ok('the status bar says the constraint was applied', /Constraint applied/.test(await txt('msg')));

// A typed diameter must keep the tangency: the circle moves, it does not lose the tangent.
await p.click('[data-tool="dim"]'); await w(200); await click(25, 6.43); await w(500);
await p.$eval('#dimin', (e) => { e.focus(); e.select(); }); await w(150);
await p.keyboard.type('8'); await w(150); await p.keyboard.press('Enter'); await w(2500);
let g2 = await geom(); console.log('after Ø8', JSON.stringify(g2));
ok('the typed diameter is the one that was set', /Ø8 mm/.test(await txt('msg')));
ok('the radius becomes 4 mm', near(g2.r, 4, 0.002));
ok('the circle moves so it is still tangent (centre y = 4, distance = 4)', near(g2.cy, 4, 0.002) && near(g2.d, 4, 0.002));
await p.screenshot({ path: '/downloads/tangent-dimension.png' });

// And the same holds after saving and reopening the sketch.
const saved = await p.evaluate(() => window.__cad.serialize());
const d = JSON.parse(saved);
ok('the file keeps version 1 with the dimension and the constraint', d.version === 1 && JSON.stringify(d).includes('tanlc'));
await p.evaluate((t) => window.__cad.load(t), saved); await w(1500);
let g3 = await geom(); console.log('after reopen', JSON.stringify(g3));
ok('after reopening the circle is still Ø8 and still tangent', near(g3.r, 4, 0.002) && near(g3.d, 4, 0.002));
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
