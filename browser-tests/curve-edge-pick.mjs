// Picking a curved edge (a cylinder rim) for Fillet/Chamfer. It used to be impossible: only straight edges were matched,
// and clicking a rim said "none of the picked points landed on an edge", which was false.
// Cylinder r10 h20 = 6283.1853. Fillet r2 on the top rim removes one quarter-round ring:
// A = f^2 - pi f^2/4, r_c = (f^2 (a - f/2) - (pi f^2/4)(a - f + 4f/(3 pi))) / A, V = 2 pi r_c A = 51.526 -> 6231.659.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const near = (a, c, t = 3) => Math.abs(a - c) <= t;
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };
const tap = async (id) => p.$eval('#' + id, (e) => e.click());
const rimFil = (a, f) => { const A = f * f - Math.PI * f * f / 4; const rc = (f * f * (a - f / 2) - (Math.PI * f * f / 4) * (a - f + 4 * f / (3 * Math.PI))) / A; return 2 * Math.PI * rc * A; };

await tap('startsk'); await w(300); await tap('ppxy'); await w(500);
await p.click('[data-tool="circle"]'); await w(200); await click(0, 0); await click(10, 0); await w(300);
await tap('finish'); await w(1200); await tap('extrude'); await w(500); await p.$eval('#depth', (e, v) => (e.value = v), '20'); await tap('dok'); await w(6000);
const v0 = await vol(); console.log('cylinder', v0.toFixed(4));
ok('the cylinder is pi*100*20 = 6283.185', near(v0, Math.PI * 100 * 20, 0.02), v0.toFixed(4));

await tap('fil'); await w(800);
const rim = await p.evaluate(() => window.__cad.screenOf([10, 0, 20]));
await p.mouse.click(rim[0], rim[1]); await w(700);
const picked = await p.evaluate(() => window.__cad.edgePick());
console.log('picked edges after clicking the rim', picked.length, JSON.stringify(picked[0] || null));
ok('clicking the top rim picks a curved edge', picked.length === 1);
await p.$eval('#msize', (e, v) => (e.value = v), '2'); await tap('mok'); await w(7000);
const v1 = await vol(); const m = await msg();
console.log('fillet on the rim', v1.toFixed(4), '|', m.slice(0, 110));
ok('Fillet is not refused on a curved edge', !/none of the picked points|landed on an edge/.test(m), m.slice(0, 90));
const expect = Math.PI * 100 * 20 - rimFil(10, 2);
ok('fillet r2 on the rim removes the quarter-round ring (' + expect.toFixed(3) + ')', near(v1, expect, 0.05), v1.toFixed(4));
ok('the model browser says one picked edge', /1 picked edge/.test(await p.$eval('#tree', (e) => e.textContent)));
await p.screenshot({ path: '/downloads/curve-edge-pick.png' });
const saved = await p.evaluate(() => window.__cad.serialize()); const d = JSON.parse(saved);
ok('the file keeps the picked rim', d.version === 1 && d.features[1].edges === 'picked' && d.features[1].epick.length === 1);
await p.evaluate((t) => window.__cad.load(t), saved); await w(6000);
ok('after reopen the same rim is filleted', near(await vol(), v1, 3), (await vol()).toFixed(4));
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
