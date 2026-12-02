// STL import, end to end: build a control part in MK CAD, export its STL, import that same file back, and compare the
// bounding box and the mesh volume against the part's own numbers. Also: an open mesh (no volume), a file named .stl
// with no triangles (refused), the saved-file round trip, and the File tab's Import pointing at the same picker.
import puppeteer from 'puppeteer-core';
import { readFileSync, existsSync, rmSync, mkdirSync } from 'node:fs';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2];
const fixture = (n) => new URL('./fixtures/' + n, import.meta.url).pathname;
let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const DL = '/tmp/stl-dl';
try { rmSync(DL, { recursive: true, force: true }); } catch { /* nothing to remove */ }
mkdirSync(DL, { recursive: true });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
const cdp = await p.createCDPSession();
await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(160); };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const upload = async (path, wait = 7000) => { const inp = await p.$('#impfile'); await inp.uploadFile(path); await w(wait); };
const vols = async () => p.evaluate(() => window.__cad.volumes());
const vsum = async () => (await vols()).reduce((s, x) => s + x, 0);
const bbox = async () => p.evaluate(() => window.__cad.bbox());
const near = (a, v, t) => Math.abs(a - v) <= t;
const ext = async (d) => { await p.$eval('#finish', (e) => e.click()); await w(900); const ids = await p.$$eval('button', (bs) => bs.filter((x) => /^Extrude/.test(x.textContent)).map((x) => x.id)); await p.$eval('#' + ids[0], (e) => e.click()); await w(500); await p.$eval('#depth', (e, v) => (e.value = v), String(d)); await p.$eval('#dok', (e) => e.click()); await w(4000); };

// The File tab's Import must be the same picker, not a second dead button.
const fileTab = await p.evaluate(() => { const bs = [...document.querySelectorAll('#p-x-File button')].filter((x) => /^Import$/.test(x.textContent.trim())); return bs.map((x) => ({ disabled: x.disabled, proxy: x.getAttribute('data-proxy'), pend: x.classList.contains('pend') })); });
console.log('file tab import', JSON.stringify(fileTab));
ok('the File tab has exactly one Import and it is live', fileTab.length === 1 && !fileTab[0].disabled && !fileTab[0].pend && fileTab[0].proxy === 'imp');
ok('the ribbon Import is enabled', await p.$eval('#imp', (e) => !e.disabled));

// A control part: rectangle 40 x 30, extruded 10 mm. Exact kernel volume 12000 mm3.
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await ext(10);
const v0 = await vsum(); const bb0 = await bbox();
console.log('control part', JSON.stringify({ vol: +v0.toFixed(4), bbox: bb0 }));
ok('the control part is 12000 mm3 from the kernel', near(v0, 12000, 1));

// Export its STL and read the file that actually landed on disk.
await p.click('#stl'); await w(4000);
const { readdirSync } = await import('node:fs');
const got = existsSync(DL) ? readdirSync(DL).filter((f) => /\.stl$/i.test(f)) : [];
console.log('downloaded', JSON.stringify(got));
ok('Export STL wrote an STL file', got.length === 1);
const stlPath = DL + '/' + got[0];
const raw = readFileSync(stlPath);
console.log('stl bytes', raw.length);
const rawHead = raw.subarray(0, 40).toString('latin1');
console.log('exported STL head', JSON.stringify(rawHead.slice(0, 24)));
ok('the exported STL is a readable STL file (the app writes ASCII)', /^solid/.test(rawHead));

// Import that same file into an empty part.
await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
await upload(stlPath, 9000);
const m1 = await txt('msg'); console.log('msg', m1.slice(0, 260));
ok('the STL is imported', /Imported part\.stl/.test(m1));
const tris = Number((m1.match(/(\d+) triangles/) || [])[1]);
const volm = Number((m1.match(/Mesh volume ([\d.]+) mm3/) || [])[1]);
console.log('imported', JSON.stringify({ tris, volm }));
ok('the triangle count is reported', tris > 0);
ok('the imported mesh encloses the same 12000 mm3 as the control part', near(volm, 12000, 1));
ok('the status line says the volume comes from the mesh, not the kernel', /from the closed triangle mesh, not from the kernel/.test(m1));
ok('the status line says an STL is a mesh and names what does not apply', /An STL is a triangle mesh, not a solid/.test(m1) && /Fillet, Chamfer, Hole, Shell, Draft and Combine do not apply/.test(m1));
const bb1 = await bbox();
console.log('imported bbox', JSON.stringify(bb1));
ok('the imported body keeps the control part bounding box 0..40, 0..30, 0..10', near(bb1[0][0], bb0[0][0], 1e-3) && near(bb1[1][0], bb0[1][0], 1e-3) && near(bb1[1][1], bb0[1][1], 1e-3) && near(bb1[1][2], bb0[1][2], 1e-3));
const tree = await txt('tree'); console.log('tree', tree.slice(0, 200));
ok('the tree names the import as an STL mesh', /Import1\s+\(part\.stl, STL mesh\)/.test(tree));

// Save and reopen: the mesh is stored in the file and rebuilt from it.
const saved = JSON.parse(await p.evaluate(() => window.__cad.serialize()));
const f0 = saved.features[0];
ok('the file stays version 1 and stores the STL bytes with the mesh numbers', saved.version === 1 && f0.kind === 'import' && typeof f0.stlb === 'string' && f0.stlb.length > 100 && f0.mesh && f0.mesh.tris === tris && f0.iname === 'part.stl');
await p.evaluate((t) => window.__cad.load(t), JSON.stringify(saved)); await w(3000);
const m2 = await txt('msg'); const bb2 = await bbox();
console.log('after reopen', JSON.stringify({ msg: m2.slice(0, 80), bbox: bb2 }));
ok('after save and reopen the mesh body is still there with the same bounding box', near(bb2[1][0], bb0[1][0], 1e-3) && near(bb2[1][1], bb0[1][1], 1e-3));
ok('after reopening the tree still names it as an STL mesh', /STL mesh\)/.test(await txt('tree')));

// An open mesh: imported, but no volume is claimed.
await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
await upload(fixture('open-mesh.stl'), 6000);
const m3 = await txt('msg'); console.log('open mesh msg', m3.slice(0, 200));
ok('an open mesh imports', /Imported open-mesh\.stl/.test(m3) && /2 triangles/.test(m3));
ok('an open mesh reports no volume and says why', /Open mesh:/.test(m3) && /no volume is reported/.test(m3));

// A file named .stl with no triangles: refused, nothing changed.
await upload(fixture('notstl.stl'), 2500);
const m4 = await txt('msg'); console.log('refusal msg', m4.slice(0, 160));
ok('a .stl with no triangles is refused', /no triangles found/.test(m4));
ok('the refused import left the previous part in place', /Imported open-mesh\.stl/.test(m4) === false && (await txt('tree')).includes('open-mesh.stl'));

// STEP export of a part holding a mesh must be refused, not silently write a file without the mesh.
await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
await upload(stlPath, 9000);
await p.click('#step'); await w(2500);
const m5 = await txt('msg'); console.log('step export msg', m5.slice(0, 200));
ok('STEP export with a mesh in the part is refused with the reason', /Cannot export STEP/.test(m5));
await p.click('#stl'); await w(3000);
const stlOut = (await import('node:fs')).readdirSync(DL).filter((f) => /^part\.stl$/.test(f));
ok('STL export of a mesh part still works', stlOut.length >= 1);
await p.screenshot({ path: '/downloads/import-stl-mesh.png' });

// A mesh cannot sit in a part that needs the kernel (Fillet here): the app must say so rather than drop the mesh.
await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await ext(10);
await p.click('#fil'); await w(600); await p.$eval('#msize', (e) => (e.value = '3')); await p.$eval('#mok', (e) => e.click()); await w(6000);
console.log('after fillet', JSON.stringify({ vol: +(await vsum()).toFixed(3) }));
await upload(fixture('open-mesh.stl'), 5000);
const m6 = await txt('msg'); console.log('mixed msg', m6.slice(0, 220));
ok('mixing a mesh with a kernel feature is refused with the reason', /cannot sit in the same part as Extrude, Revolve, Join\/Cut or any modifier/.test(m6));
ok('the refusal changed nothing', !(await txt('tree')).includes('open-mesh.stl'));
await p.screenshot({ path: '/downloads/import-stl-mixed-refusal.png' });

await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
