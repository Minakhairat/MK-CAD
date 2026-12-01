// Circular hole pattern: one Hole feature drills copies around the Z axis through the origin.
// Checks the exact volume against the analytic value, the tree label, the save round trip,
// reopening the dialog with the stored settings, and that a bad count is refused.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const sc = async (wx, wy) => p.evaluate(([wx, wy]) => { const sk = document.getElementById('sk'); const r = sk.getBoundingClientRect(); const c = window.__cad.cam(); const d = devicePixelRatio; return [r.left + ((wx - c.x) * c.s + sk.width / 2) / d, r.top + (-(wy - c.y) * c.s + sk.height / 2) / d]; }, [wx, wy]);
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(200); };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const shown = async (id) => p.$eval('#' + id, (e) => getComputedStyle(e).display !== 'none');
const set = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), v);
const val = async (id) => p.$eval('#' + id, (e) => e.value);
const dlgOpen = async () => p.$eval('#mdlg', (e) => e.classList.contains('show'));
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const setSel = async (id, v) => { await set(id, v); await p.evaluate((i) => document.getElementById(i).dispatchEvent(new Event('change')), id); await w(300); };

await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await click(-20, -20); await click(20, 20); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(800);
await p.$eval('#extrude', (e) => e.click()); await w(400); await set('depth', '10'); await p.$eval('#dok', (e) => e.click()); await w(3200);
ok('the square plate is 16000 mm3', Math.abs((await vol()) - 16000) < 0.01);

await p.$eval('#hol', (e) => e.click()); await w(500);
ok('the Hole dialog opens with the pattern type row', (await dlgOpen()) && (await shown('hpattype')) && (await shown('hpatrow')) && !(await shown('hcpatrow')));
await set('hx', '10'); await set('hy', '0'); await set('hd', '5'); await set('msize', '0');
await setSel('hpattyp', 'circ');
ok('choosing circular swaps the rows', (await shown('hcpatrow')) && !(await shown('hpatrow')));
await set('hpcnc', '4'); await set('hpang', '360'); await p.$eval('#mok', (e) => e.click()); await w(4500);
const v1 = await vol(); console.log('4 around Z volume', v1.toFixed(4), 'analytic', (16000 - 4 * Math.PI * 6.25 * 10).toFixed(4));
ok('4 copies over 360 degrees leave the exact analytic volume', Math.abs(v1 - (16000 - 4 * Math.PI * 6.25 * 10)) < 0.02);
const tree = await txt('tree'); console.log('tree', tree.slice(0, 220));
ok('the tree names the circular pattern', /4 around Z over 360°/.test(tree));

const saved = JSON.parse(await p.evaluate(() => window.__cad.serialize()));
const hf = saved.features[1];
ok('the file stays version 1 and stores the circular pattern', saved.version === 1 && hf.kind === 'hole' && hf.pat === 'circ' && hf.pcn === 4 && hf.pang === 360);
await p.evaluate((t) => window.__cad.load(t), JSON.stringify(saved)); await w(4500);
ok('after save and reopen the volume is unchanged', Math.abs((await vol()) - v1) < 0.02);
ok('after save and reopen the tree still names the circular pattern', /4 around Z over 360°/.test(await txt('tree')));

await p.evaluate(() => { const n = [...document.querySelectorAll('#tree .node')].find((x) => /^Hole2/.test(x.textContent.trim())); if (n) n.click(); }); await w(700);
await p.$eval('#editft', (e) => e.click()); await w(1500);
ok('Edit Feature reopens the dialog on the circular pattern', (await dlgOpen()) && (await val('hpattyp')) === 'circ' && (await val('hpcnc')) === '4' && (await val('hpang')) === '360');
await set('hpcnc', '1'); await p.$eval('#mok', (e) => e.click()); await w(1200);
const m = await txt('msg'); console.log('msg', m.slice(0, 120));
ok('a single copy is refused', /circular count must be a whole number from 2 to 50/.test(m));
ok('the volume is unchanged after the refusal', Math.abs((await vol()) - v1) < 0.02);

await p.screenshot({ path: '/downloads/hole-pattern-circ.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
