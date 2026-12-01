// Inspect > Section View: a horizontal cut at a typed Z so you can see inside the part. It is display only:
// the model, the measured numbers and the exported files must stay untouched.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const sec = () => p.evaluate(() => window.__cad.section());
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;

await p.evaluate(() => window.__cad.load(JSON.stringify({ version: 1, features: [{ kind: 'extrude', depth: 10, sketch: [{ t: 'rect', a: { x: 0, y: 0 }, b: { x: 40, y: 30 } }] }] })));
await w(4500);
await p.click('#nav button[data-view="all"]'); await w(600);
await p.click('#tabs button[data-tab="inspect"]'); await w(400);
const v0 = await vol();
ok('the plate measures 12000 mm3 before any cut', Math.abs(v0 - 12000) < 1e-6, 'vol=' + v0);

let s0 = await sec();
ok('Section View starts off', s0.on === false && s0.applied === s0.meshes, JSON.stringify(s0));

await p.evaluate(() => { const el = document.getElementById('secz'); el.value = '5'; el.dispatchEvent(new Event('change')); });
await p.click('#section'); await w(800);
let s1 = await sec();
ok('Section View cuts at Z = 5', s1.on === true && Math.abs(s1.z - 5) < 1e-9, JSON.stringify({ on: s1.on, z: s1.z }));
ok('the clipping plane reaches every body mesh', s1.meshes > 0 && s1.applied === s1.meshes && s1.local === true, JSON.stringify(s1));
ok('the status line says it is display only', /Section View on: the view is cut at Z = 5\.00 mm/.test(await msg()) && /never|untouched/.test(await msg()), await msg());
ok('the measured volume is unchanged by the cut', Math.abs((await vol()) - 12000) < 1e-6);

await p.evaluate(() => { const el = document.getElementById('secz'); el.value = '2.5'; el.dispatchEvent(new Event('change')); });
await w(500);
ok('moving the cut updates the plane', Math.abs((await sec()).z - 2.5) < 1e-9 && /cut moved to Z = 2\.50/.test(await msg()), await msg());

await p.screenshot({ path: '/downloads/section-view.png' });

await p.click('#section'); await w(700);
const s2 = await sec();
ok('Section View off removes the plane from every mesh', s2.on === false && s2.applied === s2.meshes && s2.local === false, JSON.stringify(s2));
ok('turning it off says the whole part is back', /Section View off/.test(await msg()), await msg());
ok('the volume is still 12000 after turning it off', Math.abs((await vol()) - 12000) < 1e-6);
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
