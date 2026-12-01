// Suppress / Unsuppress a feature: the feature stays in the tree but is not built, and the change survives save and reload.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const tree = () => p.$eval('#tree', (e) => e.textContent);
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const near = (a, c, t = 0.01) => Math.abs(a - c) <= t;
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };
const finish = async () => { await p.$eval('#finish', (e) => e.click()); await w(900); };
const pick = async (re) => { await p.evaluate((r) => { const n = [...document.querySelectorAll('#tree .node')].find((x) => new RegExp(r).test(x.textContent.trim())); if (n) n.click(); }, re); await w(700); };

// A 40x30x10 plate with a plain Ø10 x 8 hole: 12000 and 11371.681 mm3.
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await w(150); await click(0, 0); await click(40, 30); await w(300); await finish();
await p.$eval('#extrude', (e) => e.click()); await w(400);
await p.$eval('#depth', (e, v) => (e.value = v), '10'); await p.$eval('#dok', (e) => e.click()); await w(4500);
ok('the plate is 12000 mm3', near(await vol(), 12000, 0.01), (await vol()).toFixed(4));
await p.$eval('#hol', (e) => e.click()); await w(600);
await p.$eval('#hx', (e, v) => (e.value = v), '20'); await p.$eval('#hy', (e, v) => (e.value = v), '15');
await p.$eval('#hd', (e, v) => (e.value = v), '10'); await p.$eval('#msize', (e, v) => (e.value = v), '8');
await p.$eval('#mok', (e) => e.click()); await w(5000);
const vHole = await vol();
console.log('plate with hole', vHole.toFixed(4));
ok('the plate with the hole is 11371.681 mm3', near(vHole, 11371.681, 0.02), vHole.toFixed(4));

// Suppress the hole: the part goes back to the whole plate.
await pick('^Hole2');
ok('the Suppress button is enabled for a selected feature', !(await p.$eval('#supft', (e) => e.disabled)));
await p.$eval('#supft', (e) => e.click()); await w(4500);
const vSup = await vol();
console.log('after suppress', vSup.toFixed(4), '| msg', (await msg()).slice(0, 110), '| tree', (await tree()).replace(/\s+/g, ' ').slice(0, 170));
ok('suppressing the hole brings the volume back to 12000', near(vSup, 12000, 0.01), vSup.toFixed(4));
ok('the tree marks the feature as suppressed', /\(suppressed\)/.test(await tree()));
ok('the button now reads Unsuppress', (await p.$eval('#supftl', (e) => e.textContent)) === 'Unsuppress');
ok('the status line says the part is rebuilt without it', /suppressed: the part is rebuilt without it/.test(await msg()), (await msg()).slice(0, 110));
ok('the status line names it a Hole, not a Revolution', /^Hole 2 suppressed/.test(await msg()), (await msg()).slice(0, 60));

// The suppression survives save and reload.
const saved = await p.evaluate(() => window.__cad.serialize());
ok('the file records the suppression', JSON.parse(saved).features[1].sup === true, JSON.stringify({ sup: JSON.parse(saved).features[1].sup }));
await p.evaluate((t) => window.__cad.load(t), saved); await w(5000);
ok('after reload the hole is still suppressed', near(await vol(), 12000, 0.01), (await vol()).toFixed(4));
ok('after reload the tree still marks it', /\(suppressed\)/.test(await tree()));

// Unsuppress it again: the hole is back.
await pick('^Hole2');
await p.$eval('#supft', (e) => e.click()); await w(4500);
ok('unsuppressing brings the hole back', near(await vol(), vHole, 0.02), (await vol()).toFixed(4));
ok('the tree no longer marks it', !/\(suppressed\)/.test(await tree()));

await p.screenshot({ path: '/downloads/suppress.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
