// A Hole on a part sketched on the XZ plane: it must drill perpendicular to XZ (through the 10 mm thickness), not
// along world Z, and the part must not be refused. Exact numbers: plate 40x30x10 = 12000, Ø10 x 5 hole = 11607.301.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const near = (a, c, t = 0.02) => Math.abs(a - c) <= t;
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };

await p.click('#startsk'); await w(300); await p.click('#ppxz'); await w(500);
await p.click('[data-tool="rect"]'); await w(200); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(1200);
await p.$eval('#extrude', (e) => e.click()); await w(500); await p.$eval('#depth', (e, v) => (e.value = v), '10'); await p.$eval('#dok', (e) => e.click()); await w(6000);
ok('the plate on XZ is 12000 mm3', near(await vol(), 12000), (await vol()).toFixed(4));
await p.$eval('#hol', (e) => e.click()); await w(800);
await p.$eval('#hx', (e, v) => (e.value = v), '20'); await p.$eval('#hy', (e, v) => (e.value = v), '15');
await p.$eval('#hd', (e, v) => (e.value = v), '10'); await p.$eval('#msize', (e, v) => (e.value = v), '5');
await p.$eval('#mok', (e) => e.click()); await w(6000);
const v = await vol(); const m = await msg();
console.log('after hole', v.toFixed(4), '| msg', m.slice(0, 140));
ok('the hole is not refused on an XZ part', !/not verified on parts that have XZ or YZ/.test(m), m.slice(0, 90));
ok('the Ø10 x 5 hole removes the exact cylinder (11607.301)', near(v, 11607.301), v.toFixed(4));
await p.screenshot({ path: '/downloads/hole-xz.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
