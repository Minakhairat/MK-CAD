// Fillet / Chamfer / Shell / Draft on a part sketched on XZ or YZ. They used to be refused ("they work in world axes");
// now they run in the part's own frame. Exact numbers on a 40 x 30 x 10 plate (12000 mm3):
// fillet r3 on the 4 upright edges 11922.743, chamfer 2 11920.000, shell 2 open top 4512.000, draft 5 deg 11397.785.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
const near = (a, c, t = 0.02) => Math.abs(a - c) <= t;
const msg = () => p.$eval('#msg', (e) => e.textContent);
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };
const setv = async (id, v) => p.$eval('#' + id, (e, val) => (e.value = val), v);
const tap = async (id) => p.$eval('#' + id, (e) => e.click());

async function fresh() { await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200); }
async function plate(P) { await tap('startsk'); await w(300); await tap(P === 'XZ' ? 'ppxz' : 'ppyz'); await w(500); await p.click('[data-tool="rect"]'); await w(200); await click(0, 0); await click(40, 30); await w(300); await tap('finish'); await w(1200); await tap('extrude'); await w(500); await setv('depth', '10'); await tap('dok'); await w(6000); }
async function mod(btn, size, edges) { await tap(btn); await w(800); await setv('msize', String(size)); if (edges) await setv('medges', edges); await tap('mok'); await w(6500); return { v: await vol(), m: await msg() }; }
async function undo() { await tap('undo'); await w(5000); return vol(); }

await fresh();
const planes = process.argv[3] ? [process.argv[3]] : ['XZ', 'YZ'];
for (const P of planes) {
  await fresh();
  await plate(P);
  ok(`the plate on ${P} is 12000 mm3`, near(await vol(), 12000), (await vol()).toFixed(4));
  const f = await mod('fil', 3, 'vertical');
  console.log(P, 'fillet', f.v.toFixed(4), '|', f.m.slice(0, 110));
  ok(`${P}: Fillet is not refused`, !/not verified|Refused/.test(f.m), f.m.slice(0, 80));
  ok(`${P}: fillet r3 on 4 upright edges = 11922.743`, near(f.v, 11922.743), f.v.toFixed(4));
  ok(`${P}: undo returns the plate to 12000`, near(await undo(), 12000));
  const c = await mod('cha', 2, 'vertical');
  console.log(P, 'chamfer', c.v.toFixed(4), '|', c.m.slice(0, 110));
  ok(`${P}: chamfer 2 on 4 upright edges = 11920.000`, near(c.v, 11920), c.v.toFixed(4));
  ok(`${P}: undo returns the plate to 12000`, near(await undo(), 12000));
  const s = await mod('she', 2, 'top');
  console.log(P, 'shell', s.v.toFixed(4), '|', s.m.slice(0, 110));
  ok(`${P}: shell 2 open on the top face = 4512.000`, near(s.v, 4512), s.v.toFixed(4));
  ok(`${P}: undo returns the plate to 12000`, near(await undo(), 12000));
  const d = await mod('dra', 5);
  console.log(P, 'draft', d.v.toFixed(4), '|', d.m.slice(0, 110));
  ok(`${P}: draft 5 degrees = 11397.785`, near(d.v, 11397.785), d.v.toFixed(4));
  if (P === 'XZ') await p.screenshot({ path: '/downloads/modify-xz.png' });
}
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
