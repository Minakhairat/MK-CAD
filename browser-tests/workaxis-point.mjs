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
const near = (a, v, t = 2) => Math.abs(a - v) <= t;
const vsum = async () => (await p.evaluate(() => window.__cad.volumes())).reduce((s, x) => s + x, 0);
const ax = async () => p.evaluate(() => window.__cad.workAxes());
const pts = async () => p.evaluate(() => window.__cad.workPoints());
const drawn = async () => p.evaluate(() => window.__cad.wfDrawn());
const dlgShown = async () => p.$eval('#wadlg', (e) => e.classList.contains('show'));
const setNum = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), String(v));

// A 40 x 30 x 10 plate so the axis and the point sit on a real part.
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(900);
await p.$eval('#extrude', (e) => e.click()); await w(400); await setNum('depth', 10); await p.$eval('#dok', (e) => e.click()); await w(3500);
console.log('plate volume', await vsum());
ok('a 40x30x10 plate is 12000 mm3', near(await vsum(), 12000));

// Axis
ok('the Axis ribbon button is enabled', await p.$eval('#axs', (e) => !e.disabled));
ok('its tooltip no longer says In development', !/In development/.test(await p.$eval('#axs', (e) => e.title)));
await p.click('#axs'); await w(400);
ok('the Axis button opens a dialog titled Work Axis', (await dlgShown()) && (await txt('wat')) === 'Work Axis');
ok('the direction select is shown for an axis', await p.$eval('#wadirrow', (e) => e.style.display !== 'none'));
await p.click('#waok'); await w(300);
ok('an empty name is refused', /Type a work axis name/.test(await txt('msg')) && (await ax()).length === 0);
await p.$eval('#waname', (e) => (e.value = 'Ax1')); await p.select('#wadir', 'X');
await setNum('wax', 0); await setNum('way', 0); await setNum('waz', 10);
await p.click('#waok'); await w(500);
let A = await ax(); console.log('axes', JSON.stringify(A));
ok('the work axis is saved with its direction and point', A.length === 1 && A[0].n === 'Ax1' && A[0].d === 'X' && A[0].z === 10);
ok('the model browser lists it', /Work Axes\(1\)/.test(await txt('tree')) && /Ax1/.test(await txt('tree')));
ok('the 3D view draws one axis line', (await drawn()).axes === 1);
await p.$eval('#waname', (e) => (e.value = 'Ax1')); await p.click('#waok'); await w(300);
ok('a duplicate axis name is refused', /already exists/.test(await txt('msg')) && (await ax()).length === 1);

// Point
ok('the Point ribbon button is enabled', await p.$eval('#pt', (e) => !e.disabled));
await p.click('#pt'); await w(400);
ok('the Point button opens a dialog titled Work Point', (await dlgShown()) && (await txt('wat')) === 'Work Point');
ok('the direction select is hidden for a point', await p.$eval('#wadirrow', (e) => e.style.display === 'none'));
await p.$eval('#waname', (e) => (e.value = 'P1'));
await setNum('wax', 20); await setNum('way', 15); await setNum('waz', 10);
await p.click('#waok'); await w(500);
let Q = await pts(); console.log('points', JSON.stringify(Q));
ok('the work point is saved with its coordinates', Q.length === 1 && Q[0].n === 'P1' && Q[0].x === 20 && Q[0].y === 15 && Q[0].z === 10);
ok('the model browser lists the point', /Work Points\(1\)/.test(await txt('tree')) && /P1/.test(await txt('tree')));
ok('the 3D view draws one point marker', (await drawn()).points === 1);
await p.$eval('#waname', (e) => (e.value = 'P2')); await p.$eval('#wax', (e) => (e.value = ''));
await p.click('#waok'); await w(300);
ok('a missing coordinate is refused', /Type the point position as numbers/.test(await txt('msg')) && (await pts()).length === 1);
await p.screenshot({ path: '/downloads/workaxis-point-live.png' });
await p.click('#wacancel'); await w(300);
ok('Cancel closes the dialog', !(await dlgShown()));

// UCS stays visibly disabled, with the reason in its tooltip.
ok('UCS is enabled (it is a real tool now)', await p.$eval('#ucs', (e) => !e.disabled));
ok('its tooltip is honest that no feature uses a UCS yet', /No feature uses a UCS yet/.test(await p.$eval('#ucs', (e) => e.title)));

// Save and reopen, still the v1 format.
const saved = await p.evaluate(() => window.__cad.serialize()); const d = JSON.parse(saved);
console.log('saved wax/wpt', JSON.stringify(d.wax), JSON.stringify(d.wpt));
ok('the file keeps version 1 and both references', d.version === 1 && d.wax?.length === 1 && d.wpt?.length === 1);
await p.evaluate((t) => window.__cad.load(t), saved); await w(3000);
ok('after reopen the axis and the point are back', (await ax()).length === 1 && (await pts()).length === 1);
ok('after reopen they are drawn again', (await drawn()).axes === 1 && (await drawn()).points === 1);
ok('after reopen the part is unchanged', near(await vsum(), 12000));

// Delete
await p.click('#axs'); await w(300);
ok('the axis list is filled', /Ax1/.test(await txt('walist')));
await p.evaluate(() => document.querySelector('#walist .x').click()); await w(500);
ok('delete removes the axis from the list and the tree', (await ax()).length === 0 && !/Work Axes\(/.test(await txt('tree')));
ok('and it is no longer drawn', (await drawn()).axes === 0);
await p.click('#wacancel'); await w(200);
const d2 = JSON.parse(await p.evaluate(() => window.__cad.serialize()));
ok('the file no longer has wax', d2.wax === undefined && d2.wpt?.length === 1);
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
