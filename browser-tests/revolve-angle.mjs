// Revolve with an angle and with a boolean: a 90 degree revolve is a quarter of the full solid, and a
// Revolve + Cut really cuts instead of being silently turned into a New Solid.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };
const finish = async () => { await p.$eval('#finish', (e) => e.click()); await w(900); };
const show = async (id) => p.$eval('#' + id, (e) => getComputedStyle(e).display);
// The exact kernel volume, not the display mesh: the mesh is a few mm3 off on curved faces.
const vsum = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const near = (a, c, t = 0.01) => Math.abs(a - c) <= t;

// 1. A quarter revolve through the dialog.
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await w(150); await click(5, 0); await click(10, 20); await w(300); await finish();
await p.$eval('#revolve', (e) => e.click()); await w(500);
ok('the Revolve dialog shows an Angle field', (await show('rangrow')) !== 'none');
ok('the Angle defaults to 360', await p.$eval('#rang', (e) => e.value === '360'));
ok('the direction row is hidden for Revolve', (await show('dirrow')) === 'none');
await p.$eval('#rang', (e, v) => (e.value = v), '90');
await p.$eval('#dok', (e) => e.click()); await w(4500);
let v = await vsum(); const full = Math.PI * (100 - 25) * 20;
console.log('quarter revolve volume', v, 'full', full);
ok('a 90 degree revolve is a quarter of the full tube', near(v, full / 4, 0.01), v.toFixed(4) + ' vs ' + (full / 4).toFixed(4));
const tree = await p.$eval('#tree', (e) => e.textContent);
ok('the tree names the angle', /90°/.test(tree), tree.slice(0, 120));
const dj = JSON.parse(await p.evaluate(() => window.__cad.serialize()));
ok('the file keeps the angle and the version 1 format', dj.version === 1 && dj.features[0].kind === 'revolve' && dj.features[0].rang === 90);
await p.evaluate((t) => window.__cad.load(t), JSON.stringify(dj)); await w(4000);
ok('reopening the file gives the same quarter volume', near(await vsum(), full / 4, 0.5), (await vsum()).toFixed(4));

// 2. An angle outside 1..360 is refused and nothing changes.
await p.evaluate(() => window.__cad.load(JSON.stringify({ version: 1, features: [] })));
await w(800);
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await w(150); await click(5, 0); await click(10, 20); await w(300); await finish();
await p.$eval('#revolve', (e) => e.click()); await w(400);
await p.$eval('#rang', (e, v) => (e.value = v), '400');
await p.$eval('#dok', (e) => e.click()); await w(1500);
ok('an angle over 360 is refused with a reason', /angle must be more than 0 and at most 360/.test(await msg()), await msg());
ok('the refusal adds no feature', JSON.parse(await p.evaluate(() => window.__cad.serialize())).features.length === 0);

// 3. Revolve + Cut must really cut: a quarter cylinder out of a plate.
await p.evaluate(() => window.__cad.load(JSON.stringify({ version: 1, features: [] })));
await w(800);
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await w(150); await click(0, 0); await click(40, 30); await w(300); await finish();
await p.$eval('#extrude', (e) => e.click()); await w(400);
await p.$eval('#depth', (e, v) => (e.value = v), '10');
await p.$eval('#dok', (e) => e.click()); await w(4500);
ok('the plate is 12000 mm3', near(await vsum(), 12000, 0.01), (await vsum()).toFixed(4));
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await w(150); await click(0, -20); await click(5, 20); await w(300); await finish();
await p.$eval('#revolve', (e) => e.click()); await w(400);
await p.$eval('[data-op="cut"]', (e) => e.click()); await w(200);
await p.$eval('#rang', (e, v) => (e.value = v), '90');
await p.$eval('#dok', (e) => e.click()); await w(5000);
v = await vsum(); const removed = (Math.PI * 25 * 10) / 4;
console.log('plate after revolve cut', v, 'expected', 12000 - removed);
ok('Revolve + Cut removes a quarter cylinder (not a silent New Solid)', near(v, 12000 - removed, 0.05), v.toFixed(4) + ' vs ' + (12000 - removed).toFixed(4));
const st = JSON.parse(await p.evaluate(() => window.__cad.serialize()));
ok('the feature is stored as a cut with its angle', st.features.length === 2 && st.features[1].op === 'cut' && st.features[1].rang === 90, JSON.stringify(st.features.map((f) => ({ k: f.kind, op: f.op, rang: f.rang }))));
await p.screenshot({ path: '/downloads/revolve-angle.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
