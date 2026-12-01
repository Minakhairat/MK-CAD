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
const val = async (id) => p.$eval('#' + id, (e) => e.value);
const near = (a, v, t = 2) => Math.abs(a - v) <= t;
const vsum = async () => (await p.evaluate(() => window.__cad.volumes())).reduce((s, x) => s + x, 0);
const wps = async () => p.evaluate(() => window.__cad.workPlanes());
const wpShown = async () => p.evaluate(() => window.__cad.wpShown());
const s3 = async () => p.evaluate(() => window.__cad.sketch3d());
const shownDlg = async () => p.$eval('#pp', (e) => e.classList.contains('show'));
const treeClick = async (re) => p.evaluate((src) => { const rx = new RegExp(src); const n = [...document.querySelectorAll('#tree .node')].find((x) => rx.test(x.textContent.trim())); if (n) n.click(); return !!n; }, re.source);
const finish = async () => { await p.$eval('#finish', (e) => e.click()); await w(900); };
const extrude = async (d) => { await p.$eval('#extrude', (e) => e.click()); await w(400); await p.$eval('#depth', (e, v) => (e.value = v), String(d)); await p.$eval('#dok', (e) => e.click()); await w(3500); };

// A 40 x 30 x 10 plate so there is a real top face at Z = 10.
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await finish(); await extrude(10);
console.log('plate volume', await vsum());
ok('a 40x30x10 plate is 12000 mm3', near(await vsum(), 12000));

// The Work Features ribbon Plane button is a real tool now.
ok('the Plane ribbon button is enabled', await p.$eval('#pln', (e) => !e.disabled));
ok('its tooltip no longer says In development', !/In development/.test(await p.$eval('#pln', (e) => e.title)));

// Base plane + offset path: the dialog stays open and only sets the base.
await p.click('#pln'); await w(400);
ok('the Plane button opens the plane dialog', await shownDlg());
ok('the dialog heading says Work Plane', /Work Plane/.test(await txt('pph')));
await p.click('#ppxy'); await w(300);
ok('picking a base plane keeps the dialog open', await shownDlg());
ok('the base plane select took XY', (await val('ppwpbase')) === 'XY');
await p.$eval('#ppoff', (e) => (e.value = '5'));
await p.$eval('#ppwpname', (e) => (e.value = 'Mid'));
await p.click('#ppwpsave'); await w(400);
let L = await wps(); console.log('work planes', JSON.stringify(L));
ok('a named Work Plane is saved with its offset', L.length === 1 && L[0].n === 'Mid' && L[0].p === 'XY' && L[0].o === 5);
ok('the model browser lists it', /Work Planes\(1\)/.test(await txt('tree')) && /Mid/.test(await txt('tree')));
ok('the 3D view draws one work plane square', (await wpShown()).meshes === 1 && (await wpShown()).shown === true);
await p.click('#ppx'); await w(300);
ok('Cancel closes the dialog', !(await shownDlg()));

// Face path: the plane comes from a real face on the part, then it is named.
await p.click('#pln'); await w(300);
await p.click('#ppface'); await w(300);
const cb = await p.$eval('#v3', (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await p.mouse.click(cb.x, cb.y); await w(700);
const fm = await txt('msg'); console.log('face msg', fm);
ok('clicking the top face fills the Work Plane from the face', /Work Plane base taken from the face/.test(fm) && /offset 10 mm/.test(fm));
ok('the dialog reopened so it can be named', await shownDlg());
ok('the offset came from the face', (await val('ppoff')) === '10');
ok('the base plane came from the face', (await val('ppwpbase')) === 'XY');
await p.$eval('#ppwpname', (e) => (e.value = 'TopFace'));
await p.click('#ppwpsave'); await w(400);
L = await wps(); console.log('work planes', JSON.stringify(L));
ok('the face Work Plane is saved at the face offset', L.length === 2 && L[1].n === 'TopFace' && L[1].p === 'XY' && L[1].o === 10);
ok('both work planes are listed in the tree', /Work Planes\(2\)/.test(await txt('tree')) && /TopFace/.test(await txt('tree')));
ok('two squares are drawn', (await wpShown()).meshes === 2);
await p.click('#ppx'); await w(300);

// Sketch on the saved face Work Plane straight from the model browser.
ok('the tree row for the face plane was clicked', await treeClick(/TopFace/)); await w(500);
ok('clicking it starts a sketch on that plane', (await p.$eval('#sk', (e) => e.style.display !== 'none')) && /TopFace/.test(await txt('msg')));
await p.click('[data-tool="rect"]'); await click(0, 0); await click(20, 20); await w(300);
await finish(); await extrude(5);
console.log('volume after the second feature', await vsum());
ok('the sketch on the face plane adds 20x20x5 on top: 14000 mm3', near(await vsum(), 14000));
ok('the sketch curves are still drawn on the model', (await s3()).groups >= 1);

// Visibility toggle for the work plane squares.
await treeClick(/^Work Planes: shown/); await w(600);
ok('clicking the tree row hides the work plane squares', (await wpShown()).meshes === 0 && (await wpShown()).shown === false);
ok('the tree row now says hidden', /Work Planes: hidden/.test(await txt('tree')));
await treeClick(/^Work Planes: hidden/); await w(600);
ok('clicking again shows them', (await wpShown()).meshes === 2 && (await wpShown()).shown === true);
await p.screenshot({ path: '/downloads/workplane-face-live.png' });

// The planes and the part survive save and reopen, still the v1 format.
const saved = await p.evaluate(() => window.__cad.serialize()); const d = JSON.parse(saved);
console.log('saved wps', JSON.stringify(d.wps));
ok('the file keeps version 1, both work planes and both features', d.version === 1 && d.wps?.length === 2 && d.features.length === 2);
await p.evaluate((t) => window.__cad.load(t), saved); await w(3500);
ok('after reopen both work planes are back', (await wps()).length === 2);
ok('after reopen the part is unchanged', near(await vsum(), 14000));
ok('after reopen the work plane squares are drawn again', (await wpShown()).meshes === 2);
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
