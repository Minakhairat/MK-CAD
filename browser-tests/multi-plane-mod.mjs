// A part with two solids sketched on different planes (XZ plate + XY plate). Fillet "vertical" used to be refused for
// the whole part ("not verified on parts that have XZ or YZ features"); now each body is rounded in its own frame.
// The expectation is computed from the two rects the app actually saved, so it does not depend on where clicks landed.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const near = (a, c, t = 0.05) => Math.abs(a - c) <= t;
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };
const tap = async (id) => p.$eval('#' + id, (e) => e.click());
const setv = async (id, v) => p.$eval('#' + id, (e, val) => (e.value = val), v);
async function rectSketch(plane, x0, y0, x1, y1, depth) {
  await tap('startsk'); await w(300); await tap(plane === 'XZ' ? 'ppxz' : 'ppxy'); await w(500);
  await p.click('[data-tool="rect"]'); await w(200); await click(x0, y0); await click(x1, y1); await w(300);
  await tap('finish'); await w(1200); await tap('extrude'); await w(500); await setv('depth', String(depth)); await tap('dok'); await w(6000);
}
const cornerA = (r) => r * r * (1 - Math.PI / 4);

await rectSketch('XZ', 0, 0, 40, 30, 10);
ok('the XZ plate is 12000 mm3', near(await vol(), 12000, 0.02), (await vol()).toFixed(4));
await rectSketch('XY', 0, 0, 20, 20, 5);
const v2 = await vol(); console.log('two bodies', v2.toFixed(4));
const d0 = JSON.parse(await p.evaluate(() => window.__cad.serialize()));
const sizes = d0.features.filter((f) => f.kind === 'extrude').map((f) => { const r = f.sketch.find((e) => e.t === 'rect'); return { plane: f.plane ?? 'XY', a: Math.abs((r.b.x - r.a.x) * (r.b.y - r.a.y)), d: f.depth }; });
console.log('bodies', JSON.stringify(sizes));
const base = sizes.reduce((s, q) => s + q.a * q.d, 0);
ok('two bodies on two planes, volume = sum of both', near(v2, base, 0.05), v2.toFixed(4) + ' vs ' + base.toFixed(4));
ok('the second solid is on XY and the first on XZ', sizes.length === 2 && sizes[0].plane === 'XZ' && sizes[1].plane === 'XY', JSON.stringify(sizes.map((q) => q.plane)));

await tap('fil'); await w(800); await setv('msize', '3'); await setv('medges', 'vertical'); await tap('mok'); await w(8000);
const v3 = await vol(); const m = await msg();
console.log('fillet vertical on both bodies', v3.toFixed(4), '|', m.slice(0, 110));
ok('Fillet is not refused on a part with two sketch planes', !/Refused|not verified/i.test(m), m.slice(0, 90));
const expect = sizes.reduce((s, q) => s + q.a * q.d - 4 * cornerA(3) * q.d, 0);
ok('each body loses its own 4 corner rounds (' + expect.toFixed(3) + ')', near(v3, expect, 0.05), v3.toFixed(4));
const treeTxt = await p.$eval('#tree', (e) => e.textContent); console.log('tree:', treeTxt.replace(/\s+/g, ' ').slice(0, 200));
ok('the tree shows the Fillet', /Fillet\d+/.test(treeTxt));
await p.screenshot({ path: '/downloads/multi-plane-mod.png' });
const saved = await p.evaluate(() => window.__cad.serialize());
await p.evaluate((t) => window.__cad.load(t), saved); await w(7000);
ok('after reopen the same volume', near(await vol(), v3, 0.5), (await vol()).toFixed(4));
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
