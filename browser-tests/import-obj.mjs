// OBJ import, end to end: build a control part in MK CAD, export its OBJ, import that same file back, and compare the
// bounding box and the mesh volume against the part's own numbers. Also: a binary STL written by a separate script (the
// format most client files use), the saved-file round trip, and a .obj with no faces (refused).
import puppeteer from 'puppeteer-core';
import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync, readdirSync } from 'node:fs';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2];
const fixture = (n) => new URL('./fixtures/' + n, import.meta.url).pathname;
let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const DL = '/tmp/obj-dl';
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
const vsum = async () => (await p.evaluate(() => window.__cad.volumes())).reduce((s, x) => s + x, 0);
const bbox = async () => p.evaluate(() => window.__cad.bbox());
const near = (a, v, t) => Math.abs(a - v) <= t;
const ext = async (d) => { await p.$eval('#finish', (e) => e.click()); await w(900); const ids = await p.$$eval('button', (bs) => bs.filter((x) => /^Extrude/.test(x.textContent)).map((x) => x.id)); await p.$eval('#' + ids[0], (e) => e.click()); await w(500); await p.$eval('#depth', (e, v) => (e.value = v), String(d)); await p.$eval('#dok', (e) => e.click()); await w(4000); };

// A control part: rectangle 40 x 30, extruded 10 mm. Exact kernel volume 12000 mm3.
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await ext(10);
const v0 = await vsum(); const bb0 = await bbox();
console.log('control part', JSON.stringify({ vol: +v0.toFixed(4), bbox: bb0 }));
ok('the control part is 12000 mm3 from the kernel', near(v0, 12000, 1));

// Export its OBJ and read the file that actually landed on disk.
await p.click('#obj'); await w(4000);
const got = existsSync(DL) ? readdirSync(DL).filter((f) => /\.obj$/i.test(f)) : [];
console.log('downloaded', JSON.stringify(got));
ok('Export OBJ wrote an OBJ file', got.length === 1);
const objPath = DL + '/' + got[0];
const raw = readFileSync(objPath, 'utf8');
console.log('obj head', JSON.stringify(raw.slice(0, 40)));
ok('the exported OBJ names its unit and has v and f lines', /^# MK CAD OBJ export, units: mm/.test(raw) && /\nv /.test(raw) && /\nf /.test(raw));

// Import that same file into an empty part.
await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
await upload(objPath, 9000);
const m1 = await txt('msg'); console.log('msg', m1.slice(0, 300));
ok('the OBJ is imported', /Imported part\.obj/.test(m1));
const tris = Number((m1.match(/(\d+) triangles/) || [])[1]);
const volm = Number((m1.match(/Mesh volume ([\d.]+) mm3/) || [])[1]);
console.log('imported', JSON.stringify({ tris, volm }));
ok('the status line says the file was read as an OBJ', /\(OBJ\)/.test(m1));
ok('the triangle count is 12', tris === 12);
ok('the imported OBJ encloses the same 12000 mm3 as the control part', near(volm, 12000, 1));
ok('the status line says an OBJ carries no unit and was read as millimetres', /carries no unit of its own, so these numbers are read as millimetres/.test(m1));
ok('the status line says an OBJ is a mesh and names what does not apply', /An OBJ is a triangle mesh, not a solid/.test(m1) && /Fillet, Chamfer, Hole, Shell, Draft and Combine do not apply/.test(m1));
const bb1 = await bbox();
console.log('imported bbox', JSON.stringify(bb1));
ok('the imported body keeps the control part bounding box 0..40, 0..30, 0..10', near(bb1[0][0], bb0[0][0], 1e-3) && near(bb1[1][0], bb0[1][0], 1e-3) && near(bb1[1][1], bb0[1][1], 1e-3) && near(bb1[1][2], bb0[1][2], 1e-3));
const tree = await txt('tree'); console.log('tree', tree.slice(0, 200));
ok('the tree names the import as an OBJ mesh', /Import1\s+\(part\.obj, OBJ mesh\)/.test(tree));
await p.screenshot({ path: '/downloads/import-obj-mesh.png' });

// Save and reopen: the OBJ text is stored in the file and rebuilt from it.
const saved = JSON.parse(await p.evaluate(() => window.__cad.serialize()));
const f0 = saved.features[0];
ok('the file stays version 1 and stores the OBJ bytes with the format and the mesh numbers', saved.version === 1 && f0.kind === 'import' && f0.mfmt === 'obj' && typeof f0.stlb === 'string' && f0.stlb.length > 100 && f0.mesh && f0.mesh.tris === tris && f0.iname === 'part.obj');
await p.evaluate((t) => window.__cad.load(t), JSON.stringify(saved)); await w(3000);
const bb2 = await bbox();
console.log('after reopen', JSON.stringify({ msg: (await txt('msg')).slice(0, 80), bbox: bb2 }));
ok('after save and reopen the OBJ body is still there with the same bounding box', near(bb2[1][0], bb0[1][0], 1e-3) && near(bb2[1][1], bb0[1][1], 1e-3));
ok('after reopening the tree still names it as an OBJ mesh', /OBJ mesh\)/.test(await txt('tree')));

// A binary STL, the format most client files use, built here (not by MK CAD's exporter) with a header that starts with
// the word "solid", so the reader has to decide by the file size and not by the first bytes.
const bin = (() => {
  const s = 10, v = (x, y, z) => [x * s, y * s, z * s], quad = (a, b, c, d) => [[a, b, c], [a, c, d]];
  const tris = [quad(v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0)), quad(v(0, 0, 1), v(0, 1, 1), v(1, 1, 1), v(1, 0, 1)), quad(v(0, 0, 0), v(0, 0, 1), v(1, 0, 1), v(1, 0, 0)), quad(v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1)), quad(v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1)), quad(v(1, 0, 0), v(1, 0, 1), v(1, 1, 1), v(1, 1, 0))].flat();
  const buf = Buffer.alloc(84 + tris.length * 50);
  const hdr = Buffer.from('solid binary cube, written by a separate script, not by MK CAD');
  hdr.copy(buf, 0); buf.fill(0x20, hdr.length, 80); buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => t.forEach((p, j) => { const o = 84 + i * 50 + 12 + j * 12; buf.writeFloatLE(p[0], o); buf.writeFloatLE(p[1], o + 4); buf.writeFloatLE(p[2], o + 8); }));
  return buf;
})();
const binPath = DL + '/binary-cube.stl'; writeFileSync(binPath, bin);
console.log('binary fixture', JSON.stringify({ bytes: bin.length, head: bin.subarray(0, 12).toString('latin1'), tris: bin.readUInt32LE(80) }));
ok('the binary file built here starts with the word solid and is exactly 84 + 50 x triangles bytes', /^solid/.test(bin.subarray(0, 12).toString('latin1')) && bin.length === 84 + bin.readUInt32LE(80) * 50);
await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
await upload(binPath, 8000);
const m3 = await txt('msg'); console.log('binary msg', m3.slice(0, 300));
ok('a binary STL from another writer is imported', /Imported binary-cube\.stl/.test(m3));
ok('it is read as binary, not as text', /\(binary STL\)/.test(m3) && /12 triangles/.test(m3));
ok('the binary cube encloses 1000 mm3', near(Number((m3.match(/Mesh volume ([\d.]+) mm3/) || [])[1]), 1000, 1));
const bb3 = await bbox();
ok('the binary cube keeps its 0..10 mm bounding box', near(bb3[0][0], 0, 1e-3) && near(bb3[1][0], 10, 1e-3) && near(bb3[1][1], 10, 1e-3) && near(bb3[1][2], 10, 1e-3));

// A .obj with vertices but no faces: refused, nothing changed.
await upload(fixture('nofaces.obj'), 2500);
const m4 = await txt('msg'); console.log('refusal msg', m4.slice(0, 160));
ok('a .obj with no faces is refused with the reason', /no face lines/.test(m4));
ok('the refused OBJ left the previous part in place', !/Imported nofaces\.obj/.test(m4) && (await txt('tree')).includes('binary-cube.stl'));

await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
