// Draft on the faces you pick: only the picked side faces tilt. A 40x30x10 plate (12000 mm3) drafted 5 deg on one
// 30 mm wide side face removes one wedge = 0.5 * 10 * (10 tan 5) * 30 = 131.233, so 11868.767 mm3.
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
const setv = async (id, v) => p.$eval('#' + id, (e, val) => (e.value = val), v);
const tap = async (id) => p.$eval('#' + id, (e) => e.click());
const vis = async (id) => p.$eval('#' + id, (e) => !!e.offsetParent);

await tap('startsk'); await w(300); await tap('ppxy'); await w(500);
await p.click('[data-tool="rect"]'); await w(200); await click(0, 0); await click(40, 30); await w(300);
await tap('finish'); await w(1200); await tap('extrude'); await w(500); await setv('depth', '10'); await tap('dok'); await w(6000);
ok('the plate is 12000 mm3', near(await vol(), 12000, 0.02), (await vol()).toFixed(4));

await tap('dra'); await w(800);
ok('the Faces row is shown for Draft', await vis('dfaces'), String(await vis('dfaces')));
ok('the draft hint names both face choices', /Picked faces/.test(await p.$eval('#mdlgmsg', (e) => e.textContent)));
await setv('dfaces', 'picked'); await setv('msize', '5'); await tap('mok'); await w(900);
ok('Draft with Picked faces and nothing picked is refused', /click the side face you want to tilt/.test(await msg()), (await msg()).slice(0, 90));
ok('the dialog stays open', await p.$eval('#mdlg', (e) => e.classList.contains('show')));

const pt = await p.evaluate(() => window.__cad.screenOf([40, 15, 5]));
await p.mouse.click(pt[0], pt[1]); await w(600);
ok('clicking a side face picks it for Draft', (await p.evaluate(() => window.__cad.facePick())).length === 1 && (await p.$eval('#dfaces', (e) => e.value)) === 'picked');
ok('the dialog says one face is picked', /1 face picked/.test(await msg()), (await msg()).slice(0, 90));
await tap('mok'); await w(6000);
const v = await vol(); console.log('draft on one picked side face', v.toFixed(4), '|', (await msg()).slice(0, 90));
ok('draft 5 deg on one picked side face = 11868.767 (one 30 mm wedge)', near(v, 11868.767), v.toFixed(4));
ok('the model browser says one picked side face', /1 picked side face/.test(await p.$eval('#tree', (e) => e.textContent)));
await p.screenshot({ path: '/downloads/draft-pick.png' });
const saved = await p.evaluate(() => window.__cad.serialize()); const d = JSON.parse(saved);
console.log('saved', JSON.stringify([d.features[1].kind, d.features[1].edges, (d.features[1].fpick || []).length]));
ok('the file keeps version 1 and stores the picked face', d.version === 1 && d.features[1].edges === 'picked' && (d.features[1].fpick || []).length === 1);
await p.evaluate((t) => window.__cad.load(t), saved); await w(6000);
ok('after reopen the same face is drafted', near(await vol(), v, 3), (await vol()).toFixed(4));
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
