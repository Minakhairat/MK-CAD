// STEP must carry every hole of a Hole pattern as a real cylindrical surface, and a threaded hole as a
// real spline surface - not triangles. Loads saved documents and inspects the exported STEP text.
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
const plate = (a, c) => ({ kind: 'extrude', depth: 10, sketch: [{ t: 'rect', a: { x: a, y: a }, b: { x: c, y: c } }] });

async function run(label, feats, expect) {
  await p.evaluate(() => { window.__blobs.length = 0; });
  await p.evaluate((f) => window.__cad.load(JSON.stringify({ version: 1, features: f })), feats);
  await w(4500);
  const vol = (await p.evaluate(() => window.__cad.phys())).vol;
  await p.click('#step');
  let m = '';
  for (let i = 0; i < 30; i++) { await w(400); m = await msg(); if (/Exported part\.step/.test(m) || /Cannot export|failed/i.test(m)) break; }
  const txt = await p.evaluate(async () => { const x = window.__blobs[0]; return x ? await x.text() : ''; });
  const count = (re) => (txt.match(re) || []).length;
  const facts = { label, vol: +vol.toFixed(4), len: txt.length, brep: count(/MANIFOLD_SOLID_BREP/g), cyl: count(/CYLINDRICAL_SURFACE/g), bspl: count(/B_SPLINE_SURFACE/g) };
  console.log(JSON.stringify(facts));
  ok(label + ': STEP exported as an exact kernel solid', txt.length > 800 && /^ISO-10303-21;/.test(txt) && /exact solid from the OpenCascade kernel/.test(m));
  ok(label + ': STEP holds a real B-rep solid', facts.brep >= 1);
  if (expect.cyl) ok(label + ': STEP holds ' + expect.cyl + ' true cylindrical surface(s)', facts.cyl === expect.cyl);
  else ok(label + ': STEP holds true cylindrical surface(s)', facts.cyl >= 1);
  if (expect.bspl) ok(label + ': STEP holds the thread as a true spline surface', facts.bspl >= 1);
  return facts;
}

// 3 x 1 rectangular pattern of Ø5 through holes: three separate cylindrical surfaces.
await run('3 x 1 hole pattern', [plate(0, 40), { kind: 'hole', depth: 0, pat: 'rect', pcn: 3, pcn2: 1, psp: 10, psp2: 0, sketch: [{ t: 'circle', c: { x: 10, y: 15 }, r: 2.5 }] }], { cyl: 3 });

// 4 holes around the Z axis: four cylindrical surfaces.
await run('4 around Z', [plate(-20, 20), { kind: 'hole', depth: 0, pat: 'circ', pcn: 4, pang: 360, sketch: [{ t: 'circle', c: { x: 10, y: 0 }, r: 2.5 }] }], { cyl: 4 });

// An M8 threaded hole 10 mm deep: a cylinder plus the helical thread as spline surfaces.
// The thread's crest and root are separate cylindrical faces, so the count is not one: only require >= 1.
await run('M8 threaded hole', [plate(0, 40), { kind: 'hole', depth: 10, htype: 'threaded', pitch: 1.25, sketch: [{ t: 'circle', c: { x: 20, y: 15 }, r: 4 }] }], { cyl: 0, bspl: true });

await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
