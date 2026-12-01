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
const setNum = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), String(v));
const vis = async (id) => p.$eval('#' + id, (e) => e.offsetParent !== null);
const pickAt = async (pt) => { const [x, y] = await p.evaluate((q) => window.__cad.screenOf(q), pt); await p.mouse.click(x, y); await w(400); };

// A 40 x 30 x 10 plate.
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(900);
await p.$eval('#extrude', (e) => e.click()); await w(400); await setNum('depth', 10); await p.$eval('#dok', (e) => e.click()); await w(3500);
ok('the plate is 12000 mm3', near(await vsum(), 12000));

// Fillet on edges picked with the mouse.
await p.click('#fil'); await w(500);
ok('the Edges list has a Picked edges option', await p.$eval('#medges', (e) => [...e.options].some((o) => o.value === 'picked')));
ok('the picked-edges row is shown for Fillet', await vis('pickrow'));
ok('it starts at zero picked edges', (await txt('pickcount')) === '0');
await pickAt([40, 0, 5]);
ok('clicking an edge in the 3D view picks it', (await txt('pickcount')) === '1' && (await p.$eval('#medges', (e) => e.value)) === 'picked');
ok('the picked point is stored', (await p.evaluate(() => window.__cad.edgePick())).length === 1);
await pickAt([0, 0, 5]);
ok('a second edge can be picked', (await txt('pickcount')) === '2');
await p.screenshot({ path: '/downloads/edge-pick-dialog.png' });
await p.$eval('#mok', (e) => e.click()); await w(5000);
let v1 = await vsum(); console.log('fillet two picked edges', v1.toFixed(3));
ok('two picked edges are filleted (11982.83 mm3, not all edges 11736.02)', Math.abs(v1 - 11982.83) < 2);
ok('the model browser says two edges were picked', /Fillet2\s+\(2 mm, 2 picked edges edges\)/.test(await txt('tree')) || /2 picked edges/.test(await txt('tree')));
await p.screenshot({ path: '/downloads/edge-pick-live.png' });

// The dialog refuses "Picked edges" with nothing picked.
await p.click('#cha'); await w(500);
ok('the picked-edges row is shown for Chamfer too', await vis('pickrow'));
await p.$eval('#medges', (e) => (e.value = 'picked')); await w(100);
await setNum('msize', 1); await p.$eval('#mok', (e) => e.click()); await w(900);
ok('Chamfer with Picked edges and nothing picked is refused', /click the edges you want in the 3D view first/.test(await txt('msg')));
ok('the dialog stays open', await p.$eval('#mdlg', (e) => e.classList.contains('show')));
await p.click('#mcancel'); await w(300);
ok('Cancel closes it and forgets the picks', !(await p.$eval('#mdlg', (e) => e.classList.contains('show'))) && (await p.evaluate(() => window.__cad.edgePick())).length === 0);

// Save and reopen keeps the picked edges.
const saved = await p.evaluate(() => window.__cad.serialize()); const d = JSON.parse(saved);
console.log('saved fillet', JSON.stringify([d.features[1].kind, d.features[1].edges, d.features[1].epick]));
ok('the file keeps version 1 and stores the picked points', d.version === 1 && d.features[1].edges === 'picked' && d.features[1].epick.length === 2);
await p.evaluate((t) => window.__cad.load(t), saved); await w(5000);
ok('after reopen the same two edges are filleted', Math.abs((await vsum()) - v1) < 6);
ok('after reopen the tree still says two picked edges', /2 picked edges/.test(await txt('tree')));
// Shell: the picked face is the one that stays open. Fresh part.
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(900);
await p.$eval('#extrude', (e) => e.click()); await w(400); await setNum('depth', 10); await p.$eval('#dok', (e) => e.click()); await w(3500);
ok('the fresh plate is 12000 mm3', near(await vsum(), 12000));
await p.click('#she'); await w(500);
ok('the picked row is shown for Shell', await vis('pickrow'));
ok('Shell says the Edges choice picks the face left open', /left open/.test(await txt('mdlgmsg')));
const topPt = await p.evaluate(() => window.__cad.screenOf([20, 15, 10]));
await p.mouse.click(topPt[0], topPt[1]); await w(500);
ok('clicking the top face picks it for Shell', (await p.evaluate(() => window.__cad.facePick())).length === 1 && (await txt('pickcount')) === '1');
await setNum('msize', 2); await p.$eval('#mok', (e) => e.click()); await w(5000);
let vSh = await vsum(); console.log('shell with a picked open face', vSh.toFixed(2));
ok('Shell on the picked top face leaves 4512 mm3 (the side face would be 6072)', Math.abs(vSh - 4512) < 4);
ok('the model browser says the picked face stays open', /picked face stays open/.test(await txt('tree')));
await p.screenshot({ path: '/downloads/shell-face-live.png' });
const saved2 = await p.evaluate(() => window.__cad.serialize()); const d2 = JSON.parse(saved2);
console.log('saved shell', JSON.stringify([d2.features[1].kind, d2.features[1].edges, d2.features[1].fpick]));
ok('the file keeps version 1 and stores the picked face', d2.version === 1 && d2.features[1].edges === 'picked' && d2.features[1].fpick.length === 1);
await p.evaluate((t) => window.__cad.load(t), saved2); await w(5000);
ok('after reopen the same face is open', Math.abs((await vsum()) - vSh) < 6);
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
