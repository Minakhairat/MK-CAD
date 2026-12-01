// Hole type Threaded: the hole plus a real helical thread cut into its wall.
// Checks the dialog rows, the measured volume against a plain hole of the same size,
// the tree label, the save round trip, and that STEP carries the real thread surface.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.evaluateOnNewDocument(() => {
  const orig = URL.createObjectURL.bind(URL);
  window.__blobs = [];
  URL.createObjectURL = (x) => { window.__blobs.push(x); return orig(x); };
});
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };
const vsum = async () => (await p.evaluate(() => window.__cad.volumes())).reduce((s, x) => s + x, 0);
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const shown = async (id) => p.$eval('#' + id, (e) => !!e.offsetParent);
const set = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), v);
const dlgOpen = async () => p.$eval('#mdlg', (e) => e.classList.contains('show'));
const setType = async (v) => { await set('htyp', v); await p.evaluate(() => document.getElementById('htyp').dispatchEvent(new Event('change'))); await w(300); };
const editHole = async () => { await p.evaluate(() => { const n = [...document.querySelectorAll('#tree .node')].find((x) => /^Hole2/.test(x.textContent.trim())); if (n) n.click(); }); await w(700); await p.$eval('#editft', (e) => e.click()); await w(1200); };

await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(800);
await p.$eval('#extrude', (e) => e.click()); await w(400); await set('depth', '10'); await p.$eval('#dok', (e) => e.click()); await w(3200);
ok('the plate is 12000 mm3', Math.abs((await vsum()) - 12000) < 2);

// A plain Ø10 x 8 hole first, so the thread can be measured against it on the same part.
await p.$eval('#hol', (e) => e.click()); await w(500);
ok('the Hole dialog opens', await dlgOpen());
ok('the pitch row is hidden while the type is simple', !(await shown('hpitchrow')));
await set('hx', '20'); await set('hy', '15'); await set('hd', '10'); await set('msize', '8'); await p.$eval('#mok', (e) => e.click()); await w(3500);
const vPlain = await vsum(); console.log('plain hole d10 depth 8 volume', vPlain.toFixed(3));
ok('a plain Ø10 x 8 hole leaves 11371.68 mm3', Math.abs(vPlain - 11371.681) < 2);

await editHole();
await setType('threaded');
ok('threaded shows the pitch row and hides the counterbore and countersink rows', (await shown('hpitchrow')) && !(await shown('hd2row')) && !(await shown('hdep2row')) && !(await shown('hangrow')));
await set('hpitch', '2'); await p.$eval('#mok', (e) => e.click()); await w(3500);
const vThread = await vsum(); console.log('threaded hole d10 depth 8 pitch 2 volume', vThread.toFixed(3));
ok('the thread removes material on top of the plain hole', vThread < vPlain - 0.2 && vThread > vPlain - 300);
const tree = await txt('tree'); console.log('tree', tree.slice(0, 200));
ok('the tree names the threaded hole and its pitch', /threaded Ø10 mm, pitch 2 mm, 8 deep/.test(tree));
const saved = JSON.parse(await p.evaluate(() => window.__cad.serialize()));
const hf = saved.features[1];
ok('the file stays version 1 and keeps the thread type and pitch', saved.version === 1 && hf.kind === 'hole' && hf.htype === 'threaded' && hf.pitch === 2 && hf.depth === 8);
await p.evaluate((t) => window.__cad.load(t), JSON.stringify(saved)); await w(3200);
ok('after save and reopen the volume is unchanged', Math.abs((await vsum()) - vThread) < 1);
const tree2 = await txt('tree');
ok('after save and reopen the tree still names the thread', /threaded Ø10 mm, pitch 2 mm, 8 deep/.test(tree2));

// A pitch that is too fine for the kernel is refused with a message and changes nothing.
await editHole();
await setType('threaded'); await set('hpitch', '0.1'); await p.$eval('#mok', (e) => e.click()); await w(1200);
const m = await txt('msg'); console.log('msg', m.slice(0, 140));
ok('a pitch under 0.2 mm is refused', /pitch must be 0.2 mm or more/.test(m));
ok('the volume is unchanged after the refusal', Math.abs((await vsum()) - vThread) < 1);
await p.$eval('#mcancel', (e) => e.click()); await w(600);

// STEP: the thread must come out as a real spline surface, not triangles.
await p.evaluate(() => { window.__blobs.length = 0; });
await p.click('#step');
let m2 = '';
for (let i = 0; i < 30; i++) { await w(400); m2 = await txt('msg'); if (/Exported part\.step/.test(m2) || /Cannot export|failed/i.test(m2)) break; }
const stp = await p.evaluate(async () => { const x = window.__blobs[0]; return x ? await x.text() : ''; });
const count = (re) => (stp.match(re) || []).length;
console.log('STEP', stp.length, 'brep', count(/MANIFOLD_SOLID_BREP/g), 'cyl', count(/CYLINDRICAL_SURFACE/g), 'bspl', count(/B_SPLINE_SURFACE/g), 'msg', m2.slice(0, 120));
ok('STEP exported from the kernel as an exact solid', stp.length > 800 && /^ISO-10303-21;/.test(stp) && /exact solid from the OpenCascade kernel/.test(m2));
ok('STEP holds a real B-rep solid', count(/MANIFOLD_SOLID_BREP/g) >= 1);
ok('STEP holds the thread as a true spline surface', count(/B_SPLINE_SURFACE/g) >= 1);
ok('STEP holds the hole as a true cylindrical surface', count(/CYLINDRICAL_SURFACE/g) >= 1);

await p.screenshot({ path: '/downloads/threaded-hole-live.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
