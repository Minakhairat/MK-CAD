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
const bb = async () => p.evaluate(() => window.__cad.bbox());
const setNum = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), String(v));
const treeClick = async (re) => p.evaluate((src) => { const rx = new RegExp(src); const n = [...document.querySelectorAll('#tree .node')].find((x) => rx.test(x.textContent.trim())); if (n) n.click(); return !!n; }, re.source);

// A 40 x 30 x 10 plate: bbox x 0..40, y 0..30, z 0..10, volume 12000.
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(900);
await p.$eval('#extrude', (e) => e.click()); await w(400); await setNum('depth', 10); await p.$eval('#dok', (e) => e.click()); await w(3500);
let b0 = await bb(); console.log('bbox0', JSON.stringify(b0), 'vol', await vsum());
ok('a 40x30x10 plate is 12000 mm3 at z 0..10', near(await vsum(), 12000) && near(b0[1][2], 10, 0.01) && near(b0[0][2], 0, 0.01));

ok('the Direct ribbon button is enabled', await p.$eval('#dir', (e) => !e.disabled));
ok('its tooltip no longer says In development', !/In development/.test(await p.$eval('#dir', (e) => e.title)));
await p.click('#dir'); await w(500);
ok('the Direct button opens the Modify dialog titled Direct', (await p.$eval('#mdlg', (e) => e.classList.contains('show'))) && /Direct/.test(await txt('mdlgt')));
ok('the size field is hidden and the three move fields are shown', (await p.$eval('#msizerow', (e) => e.style.display === 'none')) && (await p.$eval('#dirmx', (e) => e.offsetParent !== null)));
ok('the dialog explains what Direct does', /Moves every solid by the typed X, Y and Z distance/.test(await txt('mdlgmsg')));

// Move 10 mm along X.
await setNum('dirmx', 10); await setNum('dirmy', 0); await setNum('dirmz', 0);
await p.$eval('#mok', (e) => e.click()); await w(3500);
let b1 = await bb(); console.log('bbox1', JSON.stringify(b1), 'vol', await vsum());
ok('the body moved 10 mm along X (x 10..50)', near(b1[0][0], 10, 0.01) && near(b1[1][0], 50, 0.01));
ok('the move does not change the volume', near(await vsum(), 12000));
ok('the model browser says what moved', /Direct2\s+\(moved 10, 0, 0 mm\)/.test(await txt('tree')));
await p.screenshot({ path: '/downloads/direct-live.png' });

// A zero move is refused.
await p.click('#dir'); await w(400);
await setNum('dirmx', 0); await setNum('dirmy', 0); await setNum('dirmz', 0);
await p.$eval('#mok', (e) => e.click()); await w(800);
ok('a zero move is refused with a message', /nothing would change/.test(await txt('msg')));
ok('the part did not move', near((await bb())[0][0], 10, 0.01));
await p.click('#mcancel'); await w(300);

// Edit the feature: change the move to 5 mm up.
ok('the Direct node is in the tree', await treeClick(/^Direct2/)); await w(500);
await p.click('#editft'); await w(500);
ok('editing reopens the dialog with the saved move', (await txt('mdlgmsg')).length > 0 && (await p.$eval('#dirmx', (e) => e.value)) === '10');
await setNum('dirmx', 0); await setNum('dirmz', 5);
await p.$eval('#mok', (e) => e.click()); await w(3500);
let b2 = await bb(); console.log('bbox2', JSON.stringify(b2));
ok('the edited move puts the body at z 5..15 and x 0..40', near(b2[0][2], 5, 0.01) && near(b2[1][2], 15, 0.01) && near(b2[0][0], 0, 0.01));
ok('the volume is still 12000', near(await vsum(), 12000));

// Save and reopen, still version 1 with an optional mv.
const saved = await p.evaluate(() => window.__cad.serialize()); const d = JSON.parse(saved);
console.log('saved direct', JSON.stringify(d.features.map((f) => [f.kind, f.mv])));
ok('the file keeps version 1 and stores the move', d.version === 1 && d.features[1].kind === 'direct' && JSON.stringify(d.features[1].mv) === '[0,0,5]');
await p.evaluate((t) => window.__cad.load(t), saved); await w(3500);
let b3 = await bb();
ok('after reopen the body is still at z 5..15', near(b3[0][2], 5, 0.01) && near(b3[1][2], 15, 0.01) && near(await vsum(), 12000));
ok('after reopen the tree still shows the move', /Direct2\s+\(moved 0, 0, 5 mm\)/.test(await txt('tree')));
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
