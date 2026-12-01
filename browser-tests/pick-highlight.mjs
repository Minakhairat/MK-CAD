import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(200); };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const hl = async () => p.evaluate(() => window.__cad.highlight());
const moveTo = async (pt) => { const [x, y] = await p.evaluate((q) => window.__cad.screenOf(q), pt); await p.mouse.move(x, y); await w(300); };
const pickAt = async (pt) => { const [x, y] = await p.evaluate((q) => window.__cad.screenOf(q), pt); await p.mouse.click(x, y); await w(400); };
const setNum = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), String(v));
const vsum = async () => (await p.evaluate(() => window.__cad.volumes())).reduce((s, x) => s + x, 0);
const near = (a, v, t = 2) => Math.abs(a - v) <= t;

await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(900);
await p.$eval('#extrude', (e) => e.click()); await w(400); await setNum('depth', 10); await p.$eval('#dok', (e) => e.click()); await w(3500);
ok('the plate is 12000 mm3', near(await vsum(), 12000));

// Nothing is highlighted until a picking dialog is open.
await moveTo([40, 0, 5]);
ok('no highlight before a dialog is open', (await hl()).visible === false);

// Fillet: the edge under the mouse lights up before the click.
await p.click('#fil'); await w(500);
await moveTo([40, 0, 5]);
let h1 = await hl(); console.log('edge highlight', JSON.stringify(h1));
ok('the edge under the mouse is highlighted while the Fillet dialog is open', h1.visible === true && h1.points === 6);
await p.screenshot({ path: '/downloads/pick-highlight-edge.png' });
await pickAt([40, 0, 5]);
ok('the click still picks that edge', (await txt('pickcount')) === '1');
await p.click('#mcancel'); await w(300);
ok('Cancel clears the highlight', (await hl()).visible === false);

// Hole: the face under the mouse lights up.
await p.click('#hol'); await w(500);
await moveTo([12, 9, 10]);
let h2 = await hl(); console.log('face highlight', JSON.stringify(h2));
ok('a face is highlighted while the Hole dialog is open', h2.visible === true && h2.points === 6);
await p.screenshot({ path: '/downloads/pick-highlight-face.png' });
await pickAt([12, 9, 10]);
ok('the click still sets the hole centre there', (await p.$eval('#hx', (e) => e.value)) === '12' && (await p.$eval('#hy', (e) => e.value)) === '9');
await setNum('hd', 6); await setNum('msize', 0); await p.$eval('#mok', (e) => e.click()); await w(4500);
console.log('hole after highlight test', (await vsum()).toFixed(2));
ok('the hole was made where it was clicked (6 mm at 12,9 leaves 11717.3 mm3)', near(await vsum(), 11717.3, 5));
ok('the highlight is gone after OK', (await hl()).visible === false);
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
