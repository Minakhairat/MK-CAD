// The Box tool must create a real rectangular solid from typed length, width and height.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const nfeat = () => p.evaluate(() => window.__cad.state().features);

// 1. The button is a real, enabled tool, not a pending placeholder.
const btn = await p.$eval('#boxbtn', (e) => { const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return { dis: e.disabled, pend: e.classList.contains('pend'), w: r.width, h: r.height, disp: st.display, vis: st.visibility, title: e.title }; });
console.log('button', JSON.stringify(btn));
ok('Box is enabled and visible', !btn.dis && !btn.pend && btn.w > 20 && btn.h > 10 && btn.disp !== 'none' && btn.vis !== 'hidden');
ok('its tooltip no longer says in development', !/in development/i.test(btn.title));

// 2. Clicking it opens a dialog with the three size fields.
await p.click('#boxbtn'); await w(300);
const fields = await p.evaluate(() => ['boxl', 'boxw', 'boxh'].map((id) => { const e = document.getElementById(id); return e ? { id, val: e.value, vis: e.offsetParent !== null } : null; }));
console.log('fields', JSON.stringify(fields));
ok('the dialog offers length, width and height', fields.every((f) => f && f.vis && f.val !== ''));

// 3. Cancel changes nothing.
await p.click('#boxcancel'); await w(200);
ok('Cancel adds no feature', (await nfeat()) === 0);
ok('Cancel says nothing changed', /cancelled/i.test(await msg()));
ok('the dialog closes on Cancel', await p.evaluate(() => !document.getElementById('boxdlg')));

// 4. A zero size is refused, not silently built.
await p.click('#boxbtn'); await w(200);
await p.$eval('#boxl', (e) => { e.value = '0'; }); await p.click('#boxok'); await w(400);
console.log('zero msg |', (await msg()).slice(0, 120));
ok('a zero length is refused', /greater than 0/.test(await msg()) && (await nfeat()) === 0);

// 5. A real box: 40 x 30 x 20.
await p.$eval('#boxl', (e) => { e.value = '40'; }); await p.$eval('#boxw', (e) => { e.value = '30'; }); await p.$eval('#boxh', (e) => { e.value = '20'; });
await p.click('#boxok'); await w(2500);
console.log('after ok |', (await msg()).slice(0, 140));
ok('one feature is created', (await nfeat()) === 1);
const kind = await p.$eval('#tree', (e) => e.textContent);
console.log('tree |', kind.replace(/\s+/g, ' ').slice(0, 160));
ok('the browser tree lists an Extrusion', /Extrusion/.test(kind));
const bb = await p.evaluate(() => window.__cad.bbox());
console.log('bbox', JSON.stringify(bb));
const dx = bb[1][0] - bb[0][0], dy = bb[1][1] - bb[0][1], dz = bb[1][2] - bb[0][2];
ok('the solid measures 40 x 30 x 20 mm', Math.abs(dx - 40) < 0.6 && Math.abs(dy - 30) < 0.6 && Math.abs(dz - 20) < 0.6);
ok('one corner sits at the origin', Math.abs(bb[0][0]) < 0.3 && Math.abs(bb[0][1]) < 0.3 && Math.abs(bb[0][2]) < 0.3);
const vol = await p.evaluate(() => window.__cad.volumes());
console.log('volumes', JSON.stringify(vol));
ok('volume is 24000 mm3 within 2%', vol.length === 1 && Math.abs(vol[0] - 24000) / 24000 < 0.02);

await p.screenshot({ path: '/downloads/box-solid.png' });

// 6. It is a normal save: the box survives a reload.
await p.reload({ waitUntil: 'networkidle0' }); await w(1500);
const v2 = await p.evaluate(() => window.__cad.volumes());
console.log('after reload', JSON.stringify(v2));
ok('the box survives a reload', v2.length === 1 && Math.abs(v2[0] - 24000) / 24000 < 0.02);
const tree2 = await p.$eval('#tree', (e) => e.textContent);
ok('the reloaded box still shows as an Extrusion', /Extrusion/.test(tree2));

// 7. Edit Feature opens it, so the box is editable like any extrusion.
await p.evaluate(() => { const n = Array.from(document.querySelectorAll('#tree .node')).find((x) => /^Sketch\d/.test(x.textContent || '')); if (n) n.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); }); await w(800);
const editMsg = await msg(); const mode2 = await p.evaluate(() => window.__cad.state().mode);
console.log('dblclick |', mode2, '|', editMsg.slice(0, 140));
ok('double-clicking its sketch opens the sketch editor', mode2 === 'sketch');
const sk2 = await p.evaluate(() => window.__cad.sketchNow());
console.log('sketch entities', JSON.stringify(sk2.map((e) => e.t)));
ok('the sketch editor holds the rectangle the box was built from', sk2.length === 1 && sk2[0].t === 'rect');

// 8. Placement: a base corner typed away from the origin.
await p.click('#finish'); await w(1200);
await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' }); await w(1500);
await p.click('#boxbtn'); await w(300);
ok('the dialog offers a base corner in X, Y and Z', await p.evaluate(() => ['boxx', 'boxy', 'boxz'].every((id) => { const e = document.getElementById(id); return e && e.offsetParent !== null && e.value !== ''; })));
await p.$eval('#boxl', (e) => { e.value = '20'; }); await p.$eval('#boxw', (e) => { e.value = '10'; }); await p.$eval('#boxh', (e) => { e.value = '6'; });
await p.$eval('#boxx', (e) => { e.value = '10'; }); await p.$eval('#boxy', (e) => { e.value = '5'; }); await p.$eval('#boxz', (e) => { e.value = '8'; });
await p.click('#boxok'); await w(2500);
const bb2 = await p.evaluate(() => window.__cad.bbox());
console.log('placed bbox', JSON.stringify(bb2));
ok('the box starts at the typed base corner', Math.abs(bb2[0][0] - 10) < 0.6 && Math.abs(bb2[0][1] - 5) < 0.6 && Math.abs(bb2[0][2] - 8) < 0.6);
ok('and keeps its typed size', Math.abs(bb2[1][0] - 30) < 0.6 && Math.abs(bb2[1][1] - 15) < 0.6 && Math.abs(bb2[1][2] - 14) < 0.6);
const vol2 = await p.evaluate(() => window.__cad.volumes());
console.log('placed volumes', JSON.stringify(vol2));
ok('its volume is 1200 mm3 within 2%', vol2.length === 1 && Math.abs(vol2[0] - 1200) / 1200 < 0.02);
await p.screenshot({ path: '/downloads/box-placed.png' });

await p.screenshot({ path: '/downloads/box-feature.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
