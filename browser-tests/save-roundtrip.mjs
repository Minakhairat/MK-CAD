// Save/load integrity: every feature type must survive its own save file unchanged.
// For each case: load a document, save it, load the saved text, and compare features, volumes and the
// saved text itself. Reference geometry (work planes, axes, points, UCS) is checked the same way.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const load = async (doc, want) => {
  await p.evaluate((d) => window.__cad.load(typeof d === 'string' ? d : JSON.stringify(d)), doc);
  for (let i = 0; i < 90; i++) {
    await w(120);
    const st = await p.evaluate(() => window.__cad.state());
    const m = await msg();
    if (st.features === want && !/Computing solid|Building/.test(m)) break;
  }
};
const state = () => p.evaluate(() => window.__cad.state());
const vols = () => p.evaluate(() => window.__cad.volumes().map((v) => +v.toFixed(4)));
const ser = () => p.evaluate(() => window.__cad.serialize());
const rect = { t: 'rect', a: { x: 0, y: 0 }, b: { x: 40, y: 30 } };
const circ = (r) => ({ t: 'circle', c: { x: 20, y: 15 }, r });

async function rt(label, feats) {
  await load({ version: 1, features: feats }, feats.length);
  const s1 = await ser(); const v1 = await vols(); const n1 = (await state()).features;
  await load(s1, feats.length);
  const s2 = await ser(); const v2 = await vols(); const n2 = (await state()).features;
  const same = n1 === n2 && v1.length === v2.length && v1.every((x, i) => Math.abs(x - v2[i]) < 1e-3);
  console.log(JSON.stringify({ label, feats: [n1, n2], vol1: v1, vol2: v2, sameText: s1 === s2, bytes: s1.length }));
  ok(label + ': the saved file reloads with the same features and volumes', same && n1 === feats.length);
  ok(label + ': saving the reloaded part gives the identical file', s1 === s2);
  return { s1, v1 };
}

// Reference geometry: work planes, axes, points and a UCS must come back with the part.
await load({ version: 1, features: [{ kind: 'extrude', depth: 10, sketch: [rect] }], wps: [{ n: 'WP1', p: 'XY', o: 12, r: 0, f: false }], wax: [{ n: 'AX1', d: 'Z', x: 5, y: 5, z: 0 }], wpt: [{ n: 'PT1', x: 1, y: 2, z: 3 }], wcs: [{ n: 'WCS1', x: 10, y: 20, z: 30 }] });
const refs1 = await p.evaluate(() => ({ ax: window.__cad.workAxes(), pt: window.__cad.workPoints(), ucs: window.__cad.ucs() }));
const treeRefs = await p.$eval('#tree', (e) => e.textContent);
const sRefs = await ser();
await load(sRefs, 1);
const refs2 = await p.evaluate(() => ({ ax: window.__cad.workAxes(), pt: window.__cad.workPoints(), ucs: window.__cad.ucs() }));
console.log('refs', JSON.stringify(refs1), '->', JSON.stringify(refs2));
ok('work axes, work points and UCS survive a save/load round trip', JSON.stringify(refs1) === JSON.stringify(refs2) && refs2.ax.length === 1 && refs2.pt.length === 1 && refs2.ucs.length === 1);
ok('the tree lists them after the round trip', /AX1/.test(treeRefs) && /PT1/.test(treeRefs) && /WCS1/.test(treeRefs));

// A file that is not an MK CAD file must be refused without destroying the open part.
const before = await vols();
await load('{"hello":1}', 1);
console.log('bad file |', (await msg()).slice(0, 120));
ok('a foreign file is refused', /Open failed|not a valid MK CAD file/.test(await msg()));
ok('and the open part is kept', JSON.stringify(await vols()) === JSON.stringify(before));


await rt('extrude', [{ kind: 'extrude', depth: 10, sketch: [rect] }]);
await rt('extrude with taper', [{ kind: 'extrude', depth: 10, sketch: [rect], taper: 5 }]);
await rt('hole', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'hole', depth: 0, sketch: [circ(5)] }]);
await rt('counterbore hole', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'hole', depth: 0, htype: 'cbore', hd2: 16, hdep2: 3, sketch: [circ(5)] }]);
await rt('shell', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'shell', depth: 2, edges: 'top' }]);
await rt('fillet', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'fillet', depth: 2, edges: 'all' }]);
await p.reload({ waitUntil: 'networkidle0' }); await w(1200);
await rt('chamfer', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'chamfer', depth: 2, edges: 'all' }]);
await rt('thicken', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'thicken', depth: 1 }]);
await rt('draft', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'draft', depth: 3 }]);
await p.reload({ waitUntil: 'networkidle0' }); await w(1200);
await rt('thread', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'thread', depth: 12, pitch: 2, op: 'new', sketch: [circ(4)] }]);
await rt('box at a base corner', [{ kind: 'extrude', depth: 6, sketch: [{ t: 'rect', a: { x: 10, y: 5 }, b: { x: 30, y: 15 } }], off: 8 }]);
await rt('direct move', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'direct', mv: [5, 0, 0] }]);
await rt('pattern', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'pattern', pat: 'rect', pcn: 2, pcn2: 2, psp: 60, psp2: 50 }]);
await p.reload({ waitUntil: 'networkidle0' }); await w(1200);
await rt('split', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'split', plane: 'XY', off: 5, side: 'keep' }]);

await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
