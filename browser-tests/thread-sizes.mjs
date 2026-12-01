// Thread size: the Hole dialog offers standard metric sizes that fill the diameter and the pitch.
// The select must only fill the fields (same volume as typing the numbers), the choice must come back
// on Edit Feature, and a size that does not match any standard must show Custom.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const sc = async (wx, wy) => p.evaluate(([wx, wy]) => { const sk = document.getElementById('sk'); const r = sk.getBoundingClientRect(); const c = window.__cad.cam(); const d = devicePixelRatio; return [r.left + ((wx - c.x) * c.s + sk.width / 2) / d, r.top + (-(wy - c.y) * c.s + sk.height / 2) / d]; }, [wx, wy]);
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(180); };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const shown = async (id) => p.$eval('#' + id, (e) => getComputedStyle(e).display !== 'none');
const set = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), v);
const val = async (id) => p.$eval('#' + id, (e) => e.value);
const dlgOpen = async () => p.$eval('#mdlg', (e) => e.classList.contains('show'));
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const setSel = async (id, v) => { await set(id, v); await p.evaluate((i) => document.getElementById(i).dispatchEvent(new Event('change')), id); await w(350); };

await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(800);
await p.$eval('#extrude', (e) => e.click()); await w(400); await set('depth', '10'); await p.$eval('#dok', (e) => e.click()); await w(3200);
ok('the plate is 12000 mm3', Math.abs((await vol()) - 12000) < 0.01);

await p.$eval('#hol', (e) => e.click()); await w(500);
ok('the Hole dialog opens with the thread size row hidden for a simple hole', (await dlgOpen()) && !(await shown('hsizerow')));
await setSel('htyp', 'threaded');
ok('choosing Threaded shows the thread size row', await shown('hsizerow'));
ok('the size starts on Custom', (await val('hsize')) === '');
await setSel('hsize', 'M8');
console.log('M8 fills', await val('hd'), await val('hpitch'));
ok('choosing M8 fills the diameter and the pitch', (await val('hd')) === '8' && (await val('hpitch')) === '1.25');
const note = await txt('mdlgmsg');
ok('the dialog says what the size means and that the tap drill is not modelled', /nominal diameter 8 mm/.test(note) && /tap drill size is not modelled/.test(note));
await set('hx', '20'); await set('hy', '15'); await set('msize', '10'); await p.$eval('#mok', (e) => e.click()); await w(4500);
const v1 = await vol(); console.log('M8 threaded hole volume', v1.toFixed(3), 'expected', (11455.197).toFixed(3));
ok('an M8 threaded hole 10 mm deep leaves the same volume as the kernel test measured', Math.abs(v1 - 11455.197) < 0.05);
const tree = await txt('tree'); console.log('tree', tree.slice(0, 200));
ok('the tree names the thread and the pitch', /threaded Ø8 mm, pitch 1\.25 mm, 10 deep/.test(tree));

await p.evaluate(() => { const n = [...document.querySelectorAll('#tree .node')].find((x) => /^Hole2/.test(x.textContent.trim())); if (n) n.click(); }); await w(700);
await p.$eval('#editft', (e) => e.click()); await w(1500);
ok('Edit Feature reopens with the standard size selected', (await dlgOpen()) && (await val('hsize')) === 'M8' && (await val('hd')) === '8');

// Custom must still work and must give exactly the same result as the standard size.
await setSel('hsize', '');
ok('choosing Custom leaves the numbers alone', (await val('hd')) === '8' && (await val('hpitch')) === '1.25');
await setSel('hsize', 'M6');
ok('choosing M6 fills 6 mm and a 1.0 mm pitch', (await val('hd')) === '6' && (await val('hpitch')) === '1');
await p.$eval('#mcancel', (e) => e.click()); await w(600);
ok('Cancel leaves the part unchanged', Math.abs((await vol()) - v1) < 0.05);

await p.evaluate(() => { const n = [...document.querySelectorAll('#tree .node')].find((x) => /^Hole2/.test(x.textContent.trim())); if (n) n.click(); }); await w(700);
await p.$eval('#editft', (e) => e.click()); await w(1500);
await setSel('hsize', 'M10');
ok('choosing M10 fills 10 mm and a 1.5 mm pitch', (await val('hd')) === '10' && (await val('hpitch')) === '1.5');
await p.$eval('#mok', (e) => e.click()); await w(4500);
const v2 = await vol(); console.log('M10 threaded hole volume', v2.toFixed(3));
ok('the M10 hole is bigger than the M8 hole', v2 < v1 - 100);
ok('the tree names the M10 thread', /threaded Ø10 mm, pitch 1\.5 mm, 10 deep/.test(await txt('tree')));

await p.screenshot({ path: '/downloads/thread-sizes.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
