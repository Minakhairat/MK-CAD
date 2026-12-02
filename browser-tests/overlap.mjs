// Two closed shapes drawn in one sketch: overlapping shapes fuse into their union, a shape fully inside another is a hole.
// Before the fix a corner of one lying inside the other made it a hole, so the shapes cut each other (1875 and 1500
// instead of 3875 and 3500 on the 5 mm plate below).
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
const load = async () => { await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200); };
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await load();
const msg = () => p.$eval('#msg', (e) => e.textContent);
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const near = (a, c, t = 0.02) => Math.abs(a - c) <= t;
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };
const finish = async () => { await p.$eval('#finish', (e) => e.click()); await w(900); };
const extrude = async (d) => { await p.$eval('#extrude', (e) => e.click()); await w(400); await p.$eval('#depth', (e, v) => (e.value = v), String(d)); await p.$eval('#dok', (e) => e.click()); await w(5000); };
const rectAt = async (x0, y0, x1, y1) => { await p.click('[data-tool="rect"]'); await w(150); await click(x0, y0); await click(x1, y1); await w(250); };

// Two squares that overlap by 5 x 5 mm, on a 5 mm plate: the union is 775 mm2, so 3875 mm3.
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await rectAt(0, 0, 20, 20);
await rectAt(15, 15, 35, 35);
await finish(); await extrude(5);
const v1 = await vol();
console.log('overlapping squares', v1.toFixed(4), '| msg', (await msg()).slice(0, 120));
ok('two overlapping squares fuse into their union (3875 mm3)', near(v1, 3875), v1.toFixed(4));

// A square fully inside another is still a hole: 400 - 100 = 300 mm2, so 1500 mm3.
await p.evaluate(() => localStorage.clear()); await load();
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await rectAt(0, 0, 20, 20);
await rectAt(5, 5, 15, 15);
await finish(); await extrude(5);
const v2 = await vol();
console.log('square inside a square', v2.toFixed(4));
ok('a square fully inside another is a hole (1500 mm3)', near(v2, 1500), v2.toFixed(4));

await p.screenshot({ path: '/downloads/overlap.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
