// Sketch Tangent: the ribbon must offer exactly one Tangent in the constraint panel (no dead duplicate),
// and the working one must really move the circle onto the line so distance(centre, line) == radius.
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
const near = (a, v, t = 1e-6) => Math.abs(a - v) <= t;
const distPtLine = (q, l) => Math.abs((l.b.x - l.a.x) * (l.a.y - q.y) - (l.a.x - q.x) * (l.b.y - l.a.y)) / Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y);

// The constraint panel must not carry a dead Tangent next to the working one.
const dead = await p.evaluate(() => [...document.querySelectorAll('button[disabled]')].filter((x) => /^Tangent/.test(x.title || '')).length);
const live = await p.evaluate(() => document.querySelectorAll('[data-tool="ctan"]').length);
ok('no disabled Tangent button is left in the ribbon', dead === 0);
ok('exactly one working Tangent button is in the ribbon', live === 1);

await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="line"]'); await click(0, 0); await click(40, 0); await w(220); await p.keyboard.press('Escape'); await w(200);
await p.click('[data-tool="circle"]'); await w(180); await click(20, 10); await click(25, 10); await w(220); await p.keyboard.press('Escape'); await w(200);
let s = await sk();
const L0 = s.filter((e) => e.t === 'line')[0], C0 = s.filter((e) => e.t === 'circle')[0];
console.log('before', JSON.stringify({ line: [L0.a, L0.b], circle: C0 && { c: C0.c, r: C0.r } }));
ok('a line along y = 0 and a circle r 5 centred at (20, 10) are drawn', !!L0 && !!C0 && near(C0.r, 5) && near(C0.c.y, 10));
ok('the circle starts 10 mm from the line, not tangent', near(distPtLine(C0.c, L0), 10, 1e-6));

// Pin the radius first, so the tangency has to move the circle onto the line instead of resizing it.
await p.click('[data-tool="crad"]'); await w(180); await click(25, 10); await w(400);
await p.click('[data-tool="ctan"]'); await w(180); await click(25, 10); await click(10, 0); await w(2500);
s = await sk();
const L1 = s.filter((e) => e.t === 'line')[0], C1 = s.filter((e) => e.t === 'circle')[0];
const gap = distPtLine(C1.c, L1);
console.log('after', JSON.stringify({ circle: { c: C1.c, r: C1.r }, gap: +gap.toFixed(6) }), '| msg', (await txt('msg')).slice(0, 90));
ok('the Tangent is applied', /Constraint applied/.test(await txt('msg')));
ok('the circle is now tangent: distance from its centre to the line equals its radius', near(gap, C1.r, 1e-4));
ok('with the radius pinned, the 5 mm radius is kept', near(C1.r, 5, 1e-6));
ok('the circle moved onto the line and the line stayed put', near(L1.a.y, 0, 1e-6) && near(L1.b.y, 0, 1e-6) && near(C1.c.y, 5, 1e-4));

await p.screenshot({ path: '/downloads/tangent-constraint.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
