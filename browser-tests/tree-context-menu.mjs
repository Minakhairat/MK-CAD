import puppeteer from 'puppeteer-core';
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport({ width: 1400, height: 900 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(900);
const node = (re) => p.evaluate((src) => { const rx = new RegExp(src); const n = [...document.querySelectorAll('#tree .node')].find((x) => rx.test(x.textContent.trim())); if (!n) return null; const r = n.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), text: n.textContent.trim() }; }, re.source);
const menu = () => p.evaluate(() => { const m = document.getElementById('treectx'); if (!m || m.style.display === 'none') return null; return [...m.querySelectorAll('button')].map((x) => x.textContent.trim()); });
const pick = (label) => p.evaluate((label) => { const m = document.getElementById('treectx'); const btn = [...m.querySelectorAll('button')].find((x) => x.textContent.trim() === label); if (!btn) return false; btn.click(); return true; }, label);
const msg = () => p.$eval('#msg', (e) => e.textContent);
// a solid to act on
await p.evaluate(() => [...document.querySelectorAll('#tabs button')].find((x) => x.textContent.trim() === '3D Model').click()); await w(200);
await p.click('#boxbtn'); await w(400);
await p.evaluate(() => { for (const [id, v] of [['boxl', 40], ['boxw', 30], ['boxh', 20]]) { const e = document.getElementById(id); e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); } });
await p.click('#boxok'); await w(2000);
ok('the model has one Extrusion', /Extrusion1/.test(await p.$eval('#tree', (e) => e.textContent)));
// 1 right-click a feature
let n = await node(/^Extrusion1/); await p.mouse.click(n.x, n.y, { button: 'right' }); await w(400);
let m = await menu();
ok('right-click on a feature opens a menu', !!m);
ok('the feature menu offers Edit Feature, Suppress and Delete Feature', JSON.stringify(m) === JSON.stringify(['Edit Feature', 'Suppress', 'Delete Feature']));
await p.screenshot({ path: '/downloads/tree-menu-feature.png' });
// 2 Edit Feature from the menu
ok('picking Edit Feature closes the menu', await pick('Edit Feature')); await w(700);
ok('the Extrude dialog opens for the feature', await p.$eval('#dlg', (e) => e.classList.contains('show')) && /Editing Extrusion 1/.test(await msg()));
await p.click('#dcancel'); await w(500);
ok('Cancel closed the dialog', !(await p.$eval('#dlg', (e) => e.classList.contains('show'))));
// 3 right-click the sketch node
n = await node(/^Sketch1/); await p.mouse.click(n.x, n.y, { button: 'right' }); await w(400);
m = await menu();
ok('the sketch menu offers Edit Sketch first', !!m && m[0] === 'Edit Sketch' && m.length === 4);
await p.screenshot({ path: '/downloads/tree-menu-sketch.png' });
ok('picking Edit Sketch closes the menu', await pick('Edit Sketch')); await w(900);
ok('the sketch editor opens with the rectangle the box was built from', (await p.evaluate(() => window.__cad.state().mode)) === 'sketch' && (await p.evaluate(() => window.__cad.sketchNow().length)) === 1);
ok('the status line says which sketch is open', /Editing Sketch1/.test(await msg()));
await p.click('#finish'); await w(1200);
// 4 suppress then unsuppress from the menu
n = await node(/^Extrusion1/); await p.mouse.click(n.x, n.y, { button: 'right' }); await w(400);
ok('picking Suppress closes the menu', await pick('Suppress')); await w(1500);
ok('the tree marks the feature suppressed', /suppressed/.test(await p.$eval('#tree', (e) => e.textContent)));
n = await node(/^Extrusion1/); await p.mouse.click(n.x, n.y, { button: 'right' }); await w(400);
ok('a suppressed feature offers Unsuppress', (await menu() || []).includes('Unsuppress'));
ok('picking Unsuppress closes the menu', await pick('Unsuppress')); await w(1500);
ok('the feature is back', !/suppressed/.test(await p.$eval('#tree', (e) => e.textContent)));
// 5 long-press on touch opens the same menu
n = await node(/^Extrusion1/);
await p.evaluate(({ x, y }) => {
  const el = document.elementFromPoint(x, y);
  const t = (type) => { const touch = new Touch({ identifier: 1, target: el, clientX: x, clientY: y }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [touch], targetTouches: type === 'touchend' ? [] : [touch], changedTouches: [touch] })); };
  t('touchstart'); window.__lp = t;
}, { x: n.x, y: n.y });
await w(800);
ok('a long press opens the menu', !!(await menu()));
await p.evaluate(() => window.__lp('touchend')); await w(200);
await p.screenshot({ path: '/downloads/tree-menu-longpress.png' });
// 6 delete from the menu
n = await node(/^Extrusion1/); await p.mouse.click(n.x, n.y, { button: 'right' }); await w(400);
ok('picking Delete Feature closes the menu', await pick('Delete Feature')); await w(1800);
ok('the feature is gone from the tree', !/Extrusion1/.test(await p.$eval('#tree', (e) => e.textContent)));
ok('the status line says what was deleted', /Deleted feature 1/.test(await msg()));
ok('no solid is left', (await p.evaluate(() => window.__cad.volumes())).length === 0);
await p.screenshot({ path: '/downloads/tree-menu-deleted.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
