// Revolve about a picked straight line from the sketch: the axis row lists the sketch lines, and the solid is turned
// about the chosen line instead of the vertical sketch axis.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const near = (a, c, t = 0.01) => Math.abs(a - c) <= t;
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };
const finish = async () => { await p.$eval('#finish', (e) => e.click()); await w(900); };
const shown = async (id) => p.$eval('#' + id, (e) => !!e.offsetParent);
const opts = async () => p.$eval('#raxsel', (e) => [...e.options].map((o) => o.value + '|' + o.textContent.slice(0, 40)));

// Sketch a rect 20..40 x 0..20 (the profile) plus a vertical line at x=10 (the axis to pick).
const draw = async () => {
  await p.click('#startsk'); await p.click('#ppxy'); await w(300);
  await p.click('[data-tool="rect"]'); await w(150); await click(20, 0); await click(40, 20); await w(300);
  await p.click('[data-tool="line"]'); await w(150); await click(10, -5); await click(10, 30); await w(300);
  await finish();
};

// 1) The default vertical axis: radii 20..40, volume pi (1600 - 400) 20.
await draw();
await p.$eval('#revolve', (e) => e.click()); await w(600);
ok('the Axis row shows in the Revolve dialog', await shown('raxrow'));
const o = await opts();
console.log('axis options', JSON.stringify(o));
ok('the axis list offers the vertical axis and the one sketch line', o.length === 2 && o[0].startsWith('-1|') && o[1].startsWith('1|'), JSON.stringify(o));
await p.$eval('#dok', (e) => e.click()); await w(6000);
const vVert = await vol();
console.log('vertical axis volume', vVert.toFixed(4), '| msg', (await msg()).slice(0, 90));
ok('about the vertical axis the tube is 75398.224 mm3', near(vVert, 75398.224, 0.02), vVert.toFixed(4));

// 2) The picked line at x=10: radii 10..30, volume pi (900 - 100) 20.
await p.$eval('#undo', (e) => e.click()); await w(4500);
await draw();
await p.$eval('#revolve', (e) => e.click()); await w(600);
await p.$eval('#raxsel', (e) => (e.value = '1'));
await p.$eval('#dok', (e) => e.click()); await w(6000);
const vPick = await vol();
console.log('picked line volume', vPick.toFixed(4), '| msg', (await msg()).slice(0, 90));
ok('about the picked line at x=10 the tube is 50265.482 mm3', near(vPick, 50265.482, 0.02), vPick.toFixed(4));
ok('the picked-axis revolve actually changed the shape', !near(vPick, vVert, 100), vPick.toFixed(4) + ' vs ' + vVert.toFixed(4));

// 3) The axis choice survives save and reopen, and editing reopens with it selected.
const saved = await p.evaluate(() => window.__cad.serialize());
const rf = JSON.parse(saved).features[0];
ok('the file keeps the picked axis line', rf.rax === 1, JSON.stringify({ rax: rf.rax, kind: rf.kind }));
await p.evaluate((t) => window.__cad.load(t), saved); await w(5000);
ok('after save and reopen the picked-axis volume is unchanged', near(await vol(), vPick, 0.01), (await vol()).toFixed(4));
await p.evaluate(() => { const n = [...document.querySelectorAll('#tree .node')].find((x) => /^Revolution1/.test(x.textContent.trim())); if (n) n.click(); }); await w(700);
await p.$eval('#editft', (e) => e.click()); await w(700);
ok('Edit Feature opens the revolve dialog', await p.$eval('#dlg', (e) => e.classList.contains('show')));
ok('the saved axis line is preselected when editing', (await p.$eval('#raxsel', (e) => e.value)) === '1');
await p.$eval('#dcancel', (e) => e.click()); await w(400);

// 4) A shape crossing the picked axis is refused with a message.
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await w(150); await click(-10, 0); await click(10, 20); await w(300);
await p.click('[data-tool="line"]'); await w(150); await click(0, -5); await click(0, 30); await w(300);
await finish();
await p.$eval('#revolve', (e) => e.click()); await w(600);
await p.$eval('#raxsel', (e) => (e.value = '1'));
await p.$eval('#dok', (e) => e.click()); await w(2500);
const mc = await msg();
console.log('crossing message', mc.slice(0, 140));
ok('a shape crossing the picked axis is refused with a clear message', /crosses the picked axis/.test(mc), mc.slice(0, 140));
await p.$eval('#dcancel', (e) => e.click()); await w(400);

await p.screenshot({ path: '/downloads/revolve-axis.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
