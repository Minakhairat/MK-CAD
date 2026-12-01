// A threaded hole with depth 0 now means through-all: it uses the part thickness, so it must equal the
// same hole typed at the exact thickness, and it must refuse when there is no part to measure.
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

// A 40x30x10 plate.
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await w(150); await click(0, 0); await click(40, 30); await w(300); await finish();
await p.$eval('#extrude', (e) => e.click()); await w(400);
await p.$eval('#depth', (e, v) => (e.value = v), '10');
await p.$eval('#dok', (e) => e.click()); await w(4500);
ok('the plate is 12000 mm3', near(await vol(), 12000, 0.01), (await vol()).toFixed(4));

// M8 threaded hole at the plate centre; depth 10 is the plate thickness, so it is the reference volume.
async function threaded(depth) {
  await p.$eval('#hol', (e) => e.click()); await w(600);
  await p.$eval('#htyp', (e) => (e.value = 'threaded'));
  await p.$eval('#htyp', (e) => e.dispatchEvent(new Event('change'))); await w(300);
  await p.$eval('#hsize', (e) => (e.value = 'M8'));
  await p.$eval('#hsize', (e) => e.dispatchEvent(new Event('change'))); await w(300);
  await p.$eval('#hx', (e, v) => (e.value = v), '20');
  await p.$eval('#hy', (e, v) => (e.value = v), '15');
  await p.$eval('#msize', (e, v) => (e.value = v), String(depth));
  await p.$eval('#mok', (e) => e.click()); await w(6000);
  return vol();
}
const v10 = await threaded(10);
console.log('M8 depth 10 volume', v10.toFixed(4), '| tree', (await tree()).replace(/\s+/g, ' ').slice(0, 200));
ok('an M8 threaded hole 10 deep takes material out of the plate', v10 > 7000 && v10 < 11900, v10.toFixed(4));
const tree10 = await tree();
ok('the tree records the threaded hole at 10 deep', /threaded Ø8 mm, pitch 1.25 mm, 10 deep/.test(tree10), tree10.replace(/\s+/g, ' ').slice(0, 220));

// Undo it, then do the same hole with depth 0 (through all) and compare.
await p.$eval('#undo', (e) => e.click()); await w(4500);
ok('undo takes the hole out again', near(await vol(), 12000, 0.01), (await vol()).toFixed(4));
const vThrough = await threaded(0);
const m = await msg();
const treeT = await tree();
console.log('M8 through-all volume', vThrough.toFixed(4), '| tree', treeT.replace(/\s+/g, ' ').slice(0, 200), '| msg', m.slice(0, 120));
ok('through-all is accepted for a threaded hole instead of being refused', !/not supported for a thread yet/.test(m), m.slice(0, 120));
ok('through-all resolved to the 10 mm part thickness, not 0', /threaded Ø8 mm, pitch 1.25 mm, 10 deep/.test(treeT), treeT.replace(/\s+/g, ' ').slice(0, 220));
ok('through-all gives exactly the same volume as the 10 mm hole', near(vThrough, v10, 0.01), vThrough.toFixed(4) + ' vs ' + v10.toFixed(4));
ok('the thread still removes more than a plain Ø8 hole would', vThrough < 12000 - Math.PI * 16 * 10, vThrough.toFixed(4));
await p.screenshot({ path: '/downloads/thread-through.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
