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
const featN = async () => (await p.evaluate(() => JSON.parse(window.__cad.serialize()).features.length));
const setNum = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), String(v));
const treeClick = async (re) => p.evaluate((src) => { const rx = new RegExp(src); const n = [...document.querySelectorAll('#tree .node')].find((x) => rx.test(x.textContent.trim())); if (n) n.click(); return !!n; }, re.source);
const pickAt = async (pt) => { const [x, y] = await p.evaluate((q) => window.__cad.screenOf(q), pt); await p.mouse.click(x, y); await w(400); };

await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(900);
await p.$eval('#extrude', (e) => e.click()); await w(400); await setNum('depth', 10); await p.$eval('#dok', (e) => e.click()); await w(3500);
ok('the plate is 12000 mm3', near(await vsum(), 12000));

// The centre comes from a click on the face.
await p.click('#hol'); await w(600);
ok('the Hole dialog says the centre can be clicked on a face', /click a face in the 3D view/.test(await txt('mdlgmsg')));
await pickAt([10, 8, 10]);
ok('clicking the top face sets X and Y', (await p.$eval('#hx', (e) => e.value)) === '10' && (await p.$eval('#hy', (e) => e.value)) === '8');
ok('the status bar says where the centre came from', /centre set to X 10, Y 8/.test(await txt('msg')));
await setNum('hd', 8); await setNum('msize', 0);
await p.$eval('#mok', (e) => e.click()); await w(4500);
console.log('hole from the picked centre', (await vsum()).toFixed(2));
ok('an 8 mm hole through the plate leaves 11497.3 mm3', near(await vsum(), 11497.3, 4));
ok('the tree says where the hole is', /Hole2\s+\(Ø8\.00 mm at 10, 8; through all\)/.test(await txt('tree')));
await p.screenshot({ path: '/downloads/hole-pick-live.png' });

// Editing it keeps the position and re-applies in place.
await treeClick(/^Hole2/); await w(400); await p.click('#editft'); await w(700);
ok('Edit Feature reopens with the same centre and diameter', (await p.$eval('#hx', (e) => e.value)) === '10' && (await p.$eval('#hy', (e) => e.value)) === '8' && (await p.$eval('#hd', (e) => e.value)) === '8');
await setNum('hd', 16); await p.$eval('#mok', (e) => e.click()); await w(4500);
console.log('edited hole', (await vsum()).toFixed(2));
ok('the edited hole is 16 mm at the same place (9991.3 mm3)', near(await vsum(), 9991.3, 5));
ok('editing did not add a feature', (await featN()) === 2);
ok('the tree shows the new diameter and the same centre', /Hole2\s+\(Ø16\.00 mm at 10, 8; through all\)/.test(await txt('tree')));

// Cancel forgets the picking.
await p.click('#hol'); await w(500);
await pickAt([30, 20, 10]);
ok('a second click moves the centre', (await p.$eval('#hx', (e) => e.value)) === '30');
await p.click('#mcancel'); await w(300);
ok('Cancel closes the dialog and leaves the model alone', !(await p.$eval('#mdlg', (e) => e.classList.contains('show'))) && near(await vsum(), 9991.3, 5));
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
