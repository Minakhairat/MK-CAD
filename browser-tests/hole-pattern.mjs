// Hole pattern: one Hole feature drills a grid of the same hole.
// Checks the exact volume against the analytic value, the tree label, the save round trip,
// reopening the dialog with the stored counts, and that a bad count is refused.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const shown = async (id) => p.$eval('#' + id, (e) => !!e.offsetParent);
const set = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), v);
const val = async (id) => p.$eval('#' + id, (e) => e.value);
const dlgOpen = async () => p.$eval('#mdlg', (e) => e.classList.contains('show'));
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;

await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(800);
await p.$eval('#extrude', (e) => e.click()); await w(400); await set('depth', '10'); await p.$eval('#dok', (e) => e.click()); await w(3200);
ok('the plate is 12000 mm3', Math.abs((await vol()) - 12000) < 0.01);

await p.$eval('#hol', (e) => e.click()); await w(500);
ok('the Hole dialog opens with the pattern row', (await dlgOpen()) && (await shown('hpatrow')));
ok('the pattern starts at one copy', (await val('hpcn')) === '1' && (await val('hpcn2')) === '1');
await set('hx', '10'); await set('hy', '15'); await set('hd', '5'); await set('msize', '0');
await set('hpcn', '3'); await set('hpcn2', '1'); await set('hpsp', '10'); await set('hpsp2', '0');
await p.$eval('#mok', (e) => e.click()); await w(4000);
const v1 = await vol(); console.log('3 x 1 hole pattern volume', v1.toFixed(4), 'analytic', (12000 - 3 * Math.PI * 6.25 * 10).toFixed(4));
ok('a 3 x 1 pattern of Ø5 through holes leaves the exact analytic volume', Math.abs(v1 - (12000 - 3 * Math.PI * 6.25 * 10)) < 0.02);
const tree = await txt('tree'); console.log('tree', tree.slice(0, 220));
ok('the tree names the pattern counts and spacing', /3 × 1 at 10 by 0 mm/.test(tree));

const saved = JSON.parse(await p.evaluate(() => window.__cad.serialize()));
const hf = saved.features[1];
// A zero spacing is the default, so the file leaves it out; the reload must still give 0.
ok('the file stays version 1 and stores the pattern', saved.version === 1 && hf.kind === 'hole' && hf.pcn === 3 && hf.pcn2 === 1 && hf.psp === 10 && (hf.psp2 === 0 || hf.psp2 === undefined));
await p.evaluate((t) => window.__cad.load(t), JSON.stringify(saved)); await w(4000);
ok('after save and reopen the volume is unchanged', Math.abs((await vol()) - v1) < 0.02);
ok('after save and reopen the tree still names the pattern', /3 × 1 at 10 by 0 mm/.test(await txt('tree')));

await p.evaluate(() => { const n = [...document.querySelectorAll('#tree .node')].find((x) => /^Hole2/.test(x.textContent.trim())); if (n) n.click(); }); await w(700);
await p.$eval('#editft', (e) => e.click()); await w(1500);
ok('Edit Feature reopens the Hole dialog with the stored counts', (await dlgOpen()) && (await val('hpcn')) === '3' && (await val('hpsp')) === '10');
await set('hpcn', '0'); await p.$eval('#mok', (e) => e.click()); await w(1200);
const m = await txt('msg'); console.log('msg', m.slice(0, 120));
ok('a count of 0 is refused', /whole numbers from 1 to 50/.test(m));
ok('the volume is unchanged after the refusal', Math.abs((await vol()) - v1) < 0.02);
await set('hpcn', '3'); await set('hpsp', '0'); await p.$eval('#mok', (e) => e.click()); await w(1200);
const m2 = await txt('msg');
ok('copies stacked with no spacing are refused', /at least one spacing/.test(m2));
ok('the volume is still unchanged', Math.abs((await vol()) - v1) < 0.02);

await p.screenshot({ path: '/downloads/hole-pattern.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
