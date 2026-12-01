// A threaded hole with depth 0 means through-all: it follows the part thickness on every rebuild, and the tree says
// "through all". It must also refuse when there is no solid to measure.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const tree = () => p.$eval('#tree', (e) => e.textContent);
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const near = (a, c, t = 0.01) => Math.abs(a - c) <= t;
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };
const finish = async () => { await p.$eval('#finish', (e) => e.click()); await w(900); };
const openHole = async () => {
  await p.$eval('#hol', (e) => e.click()); await w(600);
  await p.$eval('#htyp', (e) => (e.value = 'threaded'));
  await p.$eval('#htyp', (e) => e.dispatchEvent(new Event('change'))); await w(300);
  await p.$eval('#hsize', (e) => (e.value = 'M8'));
  await p.$eval('#hsize', (e) => e.dispatchEvent(new Event('change'))); await w(300);
  await p.$eval('#hx', (e, v) => (e.value = v), '20');
  await p.$eval('#hy', (e, v) => (e.value = v), '15');
};
const setDepth = async (d) => p.$eval('#msize', (e, v) => (e.value = v), String(d));

// With no solid in the part the Hole dialog does not open at all, so through-all cannot be attempted.
await p.$eval('#hol', (e) => e.click()); await w(600);
const dlgNoPart = await p.$eval('#mdlg', (e) => e.classList.contains('show'));
console.log('hole dialog with no solid open =', dlgNoPart);
ok('the Hole dialog does not open when there is no solid, so through-all cannot be attempted', !dlgNoPart);

// A 40x30x10 plate.
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await w(150); await click(0, 0); await click(40, 30); await w(300); await finish();
await p.$eval('#extrude', (e) => e.click()); await w(400);
await p.$eval('#depth', (e, v) => (e.value = v), '10');
await p.$eval('#dok', (e) => e.click()); await w(4500);
ok('the plate is 12000 mm3', near(await vol(), 12000, 0.01), (await vol()).toFixed(4));

// M8 threaded hole, 10 mm deep: the reference for the same hole through-all.
await openHole(); await setDepth(10);
await p.$eval('#mok', (e) => e.click()); await w(6000);
const v10 = await vol();
console.log('M8 depth 10 volume', v10.toFixed(4), '| tree', (await tree()).replace(/\s+/g, ' ').slice(0, 190));
ok('an M8 threaded hole 10 deep gives 11455.197 mm3', near(v10, 11455.197, 0.05), v10.toFixed(4));
ok('the tree records it as 10 deep', /threaded Ø8 mm, pitch 1.25 mm, 10 deep/.test(await tree()));

// Undo it, then do the same hole with depth 0 (through all).
await p.$eval('#undo', (e) => e.click()); await w(4500);
ok('undo takes the hole out again', near(await vol(), 12000, 0.01), (await vol()).toFixed(4));
await openHole(); await setDepth(0);
await p.$eval('#mok', (e) => e.click()); await w(6000);
const vThrough = await vol();
const m = await msg(), tr = await tree();
console.log('M8 through-all volume', vThrough.toFixed(4), '| tree', tr.replace(/\s+/g, ' ').slice(0, 190), '| msg', m.slice(0, 100));
ok('through-all is accepted for a threaded hole', !/not supported for a thread yet|needs an existing solid/.test(m), m.slice(0, 100));
ok('the tree says through all instead of a depth', /threaded Ø8 mm, pitch 1.25 mm, through all/.test(tr), tr.replace(/\s+/g, ' ').slice(0, 190));
ok('through-all gives exactly the same volume as the 10 mm hole', near(vThrough, v10, 0.01), vThrough.toFixed(4) + ' vs ' + v10.toFixed(4));

// Thicken the plate after the fact: the through-all thread must follow it.
const nodeBox = await p.evaluate(() => { const n = [...document.querySelectorAll('#tree .node')].find((x) => /^Extrusion1/.test(x.textContent.trim())); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.x + 10, y: r.y + r.height / 2 }; });
if (nodeBox) { await p.evaluate(() => { const n = [...document.querySelectorAll('#tree .node')].find((x) => /^Extrusion1/.test(x.textContent.trim())); if (n) n.click(); }); await w(800); }
await p.$eval('#editft', (e) => e.click()); await w(700);
const editOpen = await p.$eval('#dlg', (e) => e.classList.contains('show'));
console.log('edit dialog open', editOpen, 'depth field', editOpen ? await p.$eval('#depth', (e) => e.value) : 'n/a');
let vThick, tr2;
if (editOpen) {
  const mEdit = await msg(), dEdit = await p.$eval('#depth', (e) => e.value);
  console.log('edit message', mEdit.slice(0, 100), '| depth field', dEdit);
  ok('Edit Feature says it is editing the extrusion, not the sketch', /Editing Extrusion 1/.test(mEdit), mEdit.slice(0, 100));
  ok('the extrude dialog opens with the saved distance 10', dEdit === '10', dEdit);
  await p.$eval('#depth', (e, v) => (e.value = v), '20');
  await p.$eval('#dok', (e) => e.click()); await w(7000);
  vThick = await vol(); tr2 = await tree();
} else {
  ok('Edit Feature on Extrusion1 opens the extrude dialog, not the sketch editor', false, 'dialog did not open');
  // Fall back to reopening a saved 20 mm version so the rest of the checks still run.
  const saved0 = JSON.parse(await p.evaluate(() => window.__cad.serialize()));
  saved0.features[0].depth = 20;
  await p.evaluate((t) => window.__cad.load(t), JSON.stringify(saved0)); await w(6000);
  vThick = await vol(); tr2 = await tree();
}
console.log('after thickening to 20:', vThick.toFixed(4), '| tree', tr2.replace(/\s+/g, ' ').slice(0, 190));
ok('the thickened 40x30x20 plate with the through thread is 22907.951 mm3', near(vThick, 22907.9514, 0.01), vThick.toFixed(4));
ok('the hole still reads through all after the plate got thicker', /threaded Ø8 mm, pitch 1.25 mm, through all/.test(tr2), tr2.replace(/\s+/g, ' ').slice(0, 190));

// Save and reopen: depth 0 must survive as through-all, not come back as a blind hole.
const saved = await p.evaluate(() => window.__cad.serialize());
const hf = JSON.parse(saved).features[1];
ok('the file keeps depth 0 for the through-all thread', hf.depth === 0 && hf.htype === 'threaded', JSON.stringify({ depth: hf.depth, htype: hf.htype }));
await p.evaluate((t) => window.__cad.load(t), saved); await w(5000);
ok('after save and reopen the volume is unchanged', near(await vol(), vThick, 0.01), (await vol()).toFixed(4));
ok('after save and reopen the tree still says through all', /through all/.test(await tree()));

await p.screenshot({ path: '/downloads/thread-through.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
