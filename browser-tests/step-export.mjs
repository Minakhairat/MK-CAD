// STEP export must come out as an exact OpenCascade solid for every feature type the app supports,
// not as a faceted mesh. Each case loads a saved document, exports, and inspects the STEP text.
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
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const rect = { t: 'rect', a: { x: 0, y: 0 }, b: { x: 40, y: 30 } };
const circ = (r) => ({ t: 'circle', c: { x: 20, y: 15 }, r });

async function run(label, feats, expect) {
  await p.evaluate(() => { window.__blobs.length = 0; });
  await p.evaluate((f) => window.__cad.load(JSON.stringify({ version: 1, features: f })), feats);
  await w(3500);
  const st = await p.evaluate(() => window.__cad.state());
  const vol = await p.evaluate(() => window.__cad.volumes());
  await p.click('#step');
  let m = '';
  for (let i = 0; i < 30; i++) { await w(400); m = await msg(); if (/Exported part\.step/.test(m) || /Cannot export|failed|not cover/i.test(m)) break; }
  const txt = await p.evaluate(async () => { const x = window.__blobs[0]; return x ? await x.text() : ''; });
  const count = (re) => (txt.match(re) || []).length;
  const facts = { label, feats: st.features, vol: vol.map((v) => +v.toFixed(2)), msg: m.slice(0, 160), len: txt.length, brep: count(/MANIFOLD_SOLID_BREP/g), cyl: count(/CYLINDRICAL_SURFACE/g), bspl: count(/B_SPLINE_SURFACE/g), plane: count(/PLANE\(/g), cone: count(/CONICAL_SURFACE/g) };
  console.log(JSON.stringify(facts));
  ok(label + ': part loaded with the expected features', st.features === feats.length);
  ok(label + ': STEP exported', txt.length > 800 && /^ISO-10303-21;/.test(txt));
  ok(label + ': exported as an exact solid, not a faceted mesh', /exact solid from the OpenCascade kernel/.test(m));
  ok(label + ': STEP holds a real B-rep solid', facts.brep >= 1);
  if (expect.cyl) ok(label + ': STEP holds a true cylindrical surface (round geometry, not triangles)', facts.cyl >= 1);
  if (expect.bspl) ok(label + ': STEP holds a true spline surface (the thread helix)', facts.bspl >= 1);
  if (expect.cone) ok(label + ': STEP holds a true conical surface (countersink)', facts.cone >= 1);
  return facts;
}

await run('plain extrude', [{ kind: 'extrude', depth: 10, sketch: [rect] }], {});
await run('extrude + hole', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'hole', depth: 0, sketch: [circ(5)] }], { cyl: true });
await run('extrude + shell', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'shell', depth: 2, edges: 'top' }], {});
await run('extrude + fillet', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'fillet', depth: 2, edges: 'all' }], { cyl: true });
await run('extrude + chamfer', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'chamfer', depth: 2, edges: 'all' }], {});
await run('extrude + thicken', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'thicken', depth: 1 }], {});
await run('extrude + thread', [{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'thread', depth: 12, pitch: 2, op: 'new', sketch: [circ(4)] }], { bspl: true });
await run('box (rectangle profile, base corner)', [{ kind: 'extrude', depth: 6, sketch: [{ t: 'rect', a: { x: 10, y: 5 }, b: { x: 30, y: 15 } }], off: 8 }], {});

await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
