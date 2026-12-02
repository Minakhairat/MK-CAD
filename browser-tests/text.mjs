// Text in the sketch: type "MK CAD", letter height 10, line thickness 1.6, then Extrude 2 mm.
// The same text through the kernel alone is 437.686 mm3 (see the kernel test), so the UI has to give the same number.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
const answers = ['MK CAD', '10', '1.6'];
p.on('dialog', async (d) => { const a = answers.shift(); console.log('DIALOG', d.message().slice(0, 60), '->', a); await d.accept(a ?? ''); });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const near = (a, c, t = 0.05) => Math.abs(a - c) <= t;

await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('#instxt'); await w(1500);
const m1 = await msg();
console.log('msg', m1.slice(0, 160));
ok('the status line says the text was added', /added at the origin/.test(m1), m1.slice(0, 80));
ok('it reports 42 closed shapes', /42 closed shapes/.test(m1), m1.slice(0, 120));
await p.screenshot({ path: '/downloads/text-sketch.png' });
await p.$eval('#finish', (e) => e.click()); await w(1200);
await p.$eval('#extrude', (e) => e.click()); await w(500);
await p.$eval('#depth', (e, v) => (e.value = v), '2'); await p.$eval('#dok', (e) => e.click()); await w(6000);
const v = await vol();
console.log('volume', v.toFixed(4), '| msg', (await msg()).slice(0, 100));
ok('the extruded text is 437.686 mm3, the same as the kernel test', near(v, 437.686), v.toFixed(4));
await p.screenshot({ path: '/downloads/text-3d.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
