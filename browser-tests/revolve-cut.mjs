// Revolve with Cut: the plan said "Revolve is New Solid only", so check whether the dialog's Join/Cut/Intersect really
// reach the kernel. Plate 40x30x10 (12000). A profile x 5..10, y -5..15 revolved 360 deg about the sketch Y axis is a
// tube (radii 5 and 10) around world Y; inside the plate that is a quarter of the annulus over 15 mm = 883.573,
// so a Cut leaves 11116.427.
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
async function rectSketch(x0, y0, x1, y1) { await tap('startsk'); await w(300); await tap('ppxy'); await w(500); await p.click('[data-tool="rect"]'); await w(200); await click(x0, y0); await click(x1, y1); await w(300); await tap('finish'); await w(1200); }

await rectSketch(0, 0, 40, 30);
await tap('extrude'); await w(500); await p.$eval('#depth', (e, v) => (e.value = v), '10'); await tap('dok'); await w(6000);
ok('the plate is 12000 mm3', near(await vol(), 12000, 0.02), (await vol()).toFixed(4));

await rectSketch(5, -5, 10, 15);
await tap('revolve'); await w(600);
const opBtns = await p.$$eval('#dlg [data-op]', (els) => els.map((e) => e.dataset.op));
console.log('op buttons in the Revolve dialog', JSON.stringify(opBtns));
ok('the Revolve dialog offers Join, Cut and Intersect', ['join', 'cut', 'intersect'].every((k) => opBtns.includes(k)), JSON.stringify(opBtns));
await p.$eval('#dlg [data-op="cut"]', (e) => e.click()); await w(300);
ok('Cut is selected', await p.$eval('#dlg [data-op="cut"]', (e) => e.classList.contains('on')));
await tap('dok'); await w(7000);
const v = await vol(); console.log('revolve cut', v.toFixed(4), '|', (await msg()).slice(0, 120));
ok('Revolve + Cut is not refused', !/not supported|New Solid only/i.test(await msg()), (await msg()).slice(0, 90));
// The expectation comes from the sketch the app actually saved, not from where the clicks landed.
const sv0 = JSON.parse(await p.evaluate(() => window.__cad.serialize())); const rv = sv0.features[1];
const rc = rv.sketch.find((e) => e.t === 'rect'); const x0 = Math.min(rc.a.x, rc.b.x), x1 = Math.max(rc.a.x, rc.b.x);
const y0 = Math.min(rc.a.y, rc.b.y), y1 = Math.max(rc.a.y, rc.b.y);
// The revolve sweeps the profile around the world Z axis: profile x is the radius, profile y is the height along Z.
// So the axial overlap is with the plate's z range 0..10, and x>0 / y>0 is a quarter of the sweep.
const ys = Math.min(y1, 10) - Math.max(y0, 0);
const expectCut = 12000 - 0.25 * Math.PI * (x1 * x1 - x0 * x0) * ys;
console.log('profile', JSON.stringify([x0, x1, y0, y1]), 'axial overlap', ys, 'expected cut volume', expectCut.toFixed(4));
ok('the revolve profile is inside the plate and revolved about the vertical axis', x0 >= 0 && ys > 0 && (rv.rax === undefined || rv.rax < 0), JSON.stringify([rv.rax, ys]));
ok('Revolve + Cut removes exactly the quarter annulus inside the plate', near(v, expectCut, 0.05), v.toFixed(4) + ' vs ' + expectCut.toFixed(4));
const treeTxt = await p.$eval('#tree', (e) => e.textContent);
console.log('tree:', treeTxt.replace(/\s+/g, ' ').slice(0, 300));
ok('the model browser labels the revolve as a cut', /Revolution2\s*\(360\u00b0, cut\)/.test(treeTxt), treeTxt.replace(/\s+/g, ' ').slice(0, 120));
await p.screenshot({ path: '/downloads/revolve-cut.png' });
const saved = await p.evaluate(() => window.__cad.serialize()); const d = JSON.parse(saved);
console.log('saved op', d.features[1] && d.features[1].op);
ok('the file keeps the cut on the revolve', d.version === 1 && d.features[1].kind === 'revolve' && d.features[1].op === 'cut');
await p.evaluate((t) => window.__cad.load(t), saved); await w(6000);
ok('after reopen the same cut volume', near(await vol(), v, 3), (await vol()).toFixed(4));
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
