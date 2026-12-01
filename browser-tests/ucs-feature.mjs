// UCS must be a real, saved coordinate system: name + origin, drawn with its three axes, listed in the tree, kept across a reload.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const ucs = () => p.evaluate(() => window.__cad.ucs());
const treeText = () => p.$eval('#tree', (e) => e.textContent);

// 1. The button is a real tool now.
const btn = await p.$eval('#ucs', (e) => { const r = e.getBoundingClientRect(); return { dis: e.disabled, pend: e.classList.contains('pend'), w: r.width, h: r.height, title: e.title }; });
console.log('button', JSON.stringify(btn));
ok('UCS is enabled and visible', !btn.dis && !btn.pend && btn.w > 10 && btn.h > 8);
ok('its tooltip no longer says in development', !/in development/i.test(btn.title));

// 2. The dialog is the shared work-feature dialog, in UCS mode.
await p.click('#ucs'); await w(400);
const dlg = await p.evaluate(() => ({
  open: !!document.getElementById('wadlg') && document.getElementById('wadlg').classList.contains('show'),
  title: document.getElementById('wat').textContent,
  dirHidden: getComputedStyle(document.getElementById('wadirrow')).display === 'none',
  label: document.getElementById('walbl').textContent,
  has: ['waname', 'wax', 'way', 'waz'].every((id) => !!document.getElementById(id)),
}));
console.log('dialog', JSON.stringify(dlg));
ok('pressing UCS opens the dialog titled UCS', dlg.open && dlg.title === 'UCS');
ok('it asks for an origin, not an axis direction', dlg.dirHidden && /Origin X, Y, Z/.test(dlg.label) && dlg.has);

// 3. Empty name is refused.
await p.click('#waok'); await w(300);
ok('an empty name is refused', /name/i.test(await msg()) && (await ucs()).length === 0);

// 4. A real UCS.
await p.$eval('#waname', (e) => { e.value = 'WCS1'; });
await p.$eval('#wax', (e) => { e.value = '10'; }); await p.$eval('#way', (e) => { e.value = '20'; }); await p.$eval('#waz', (e) => { e.value = '30'; });
await p.click('#waok'); await w(600);
console.log('after ok |', (await msg()).slice(0, 150));
const list = await ucs();
console.log('ucs', JSON.stringify(list));
ok('one UCS is saved with the typed origin', list.length === 1 && list[0].n === 'WCS1' && list[0].x === 10 && list[0].y === 20 && list[0].z === 30);
ok('the message says it is drawn and saved', /drawn in the 3D view/.test(await msg()) && /No feature uses a UCS yet/.test(await msg()));
const t1 = await treeText();
console.log('tree |', t1.replace(/\s+/g, ' ').slice(0, 200));
ok('the model tree lists it', /UCS\(1\)/.test(t1) && /WCS1/.test(t1));

// 5. A duplicate name is refused.
await p.$eval('#waname', (e) => { e.value = 'WCS1'; }); await p.click('#waok'); await w(300);
ok('a duplicate name is refused', /already exists/i.test(await msg()) && (await ucs()).length === 1);
await p.click('#wacancel'); await w(200);

// 6. It is saved in the file, not just on screen.
await p.screenshot({ path: '/downloads/ucs-marker.png' });
await p.reload({ waitUntil: 'networkidle0' }); await w(1500);
const l2 = await ucs();
console.log('after reload', JSON.stringify(l2));
ok('the UCS survives a reload', l2.length === 1 && l2[0].n === 'WCS1' && l2[0].x === 10 && l2[0].z === 30);
ok('the reloaded tree still lists it', /UCS\(1\)/.test(await treeText()));

// 7. Delete from the dialog list.
await p.click('#ucs'); await w(400);
const del = await p.evaluate(() => { const rows = [...document.querySelectorAll('#walist div')]; const r = rows.find((x) => /WCS1/.test(x.textContent || '')); const btn = r && r.querySelector('button.x'); if (btn) { btn.click(); return true; } return false; });
await w(500);
console.log('delete clicked', del, '|', (await msg()).slice(0, 120));
ok('the saved UCS can be deleted', del && (await ucs()).length === 0);
await p.click('#wacancel'); await w(200);

await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
