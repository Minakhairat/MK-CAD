// Tangent (arc): applies only when an arc end point meets a line end point. Far apart, it must refuse and change nothing.
import puppeteer from 'puppeteer-core';
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 250) => new Promise((r) => setTimeout(r, t));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function mk() {
  const p = await b.newPage(); await p.setViewport({ width: 1400, height: 900 }); await p.goto(url, { waitUntil: 'networkidle0' });
  await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' }); await w(500);
  await p.evaluate(() => document.getElementById('startsk').click()); await w(300); await p.click('#ppxy'); await w(500);
  const bx = await p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
  const o = { p };
  o.ck = async (x, y) => { await p.mouse.click(bx.x + bx.w / 2 + (x - 20) * 6, bx.y + bx.h / 2 - (y - 15) * 6); await w(250); };
  o.tool = async (t) => { await p.evaluate((t) => document.querySelector(`[data-tool="${t}"]`).click(), t); await w(150); };
  o.esc = async () => { await p.keyboard.press('Escape'); await w(150); await p.keyboard.press('Escape'); await w(150); };
  o.S = () => p.evaluate(() => JSON.stringify(window.__cad.sketchNow())); o.M = () => p.$eval('#msg', (e) => e.textContent);
  return o;
}
let q = await mk(); await q.tool('line'); await q.ck(0, 0); await q.ck(20, 0); await q.esc(); await q.tool('arc'); await q.ck(20, 0); await q.ck(40, 10); await q.ck(35, 0); await q.esc();
await q.tool('ctanarc'); await q.ck(35, 0); await q.ck(10, 0);
const arc = JSON.parse(await q.S()).find((e) => e.t === 'arc');
ok('touching arc: bulge moves to the exact tangent point (31.18, 2.64)', Math.abs(arc.m.x - 31.1803) < 0.01 && Math.abs(arc.m.y - 2.6393) < 0.01);
await q.p.close();
q = await mk(); await q.tool('line'); await q.ck(0, 0); await q.ck(20, 0); await q.esc(); await q.tool('arc'); await q.ck(30, 10); await q.ck(50, 10); await q.ck(40, 20); await q.esc();
const s0 = await q.S(); await q.tool('ctanarc'); await q.ck(40, 20); await q.ck(10, 0);
ok('far apart: refuses with a reason', /must meet a line end point/.test(await q.M()));
ok('far apart: sketch unchanged', s0 === (await q.S()));
await b.close(); process.exit(bad);
