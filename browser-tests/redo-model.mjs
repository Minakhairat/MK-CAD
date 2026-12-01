// Redo: the model Undo now has a matching Redo. Undo removes the last feature, Redo puts the same
// feature back with the same numbers, and a new change clears the redo stack.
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
const set = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), v);
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const nfeat = async () => (await p.evaluate(() => window.__cad.state())).features;
const redoEnabled = async () => p.$eval('#redo', (e) => !e.disabled);

ok('the Redo button is no longer a disabled placeholder', await redoEnabled());

await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(800);
await p.$eval('#extrude', (e) => e.click()); await w(400); await set('depth', '10'); await p.$eval('#dok', (e) => e.click()); await w(3200);
await p.$eval('#hol', (e) => e.click()); await w(500);
await set('hx', '20'); await set('hy', '15'); await set('hd', '10'); await set('msize', '0'); await p.$eval('#mok', (e) => e.click()); await w(4000);
const vHole = await vol();
ok('plate with a hole: 2 features and 11214.60 mm3', (await nfeat()) === 2 && Math.abs(vHole - 11214.602) < 0.02);

await p.$eval('#undo', (e) => e.click()); await w(3500);
const vUndo = await vol();
console.log('after undo', await nfeat(), vUndo.toFixed(3), '| msg', (await txt('msg')).slice(0, 80));
ok('Undo removes the hole and the volume goes back to the plate', (await nfeat()) === 1 && Math.abs(vUndo - 12000) < 0.02);
ok('the status line says what Undo did and that Redo brings it back', /Redo puts it back/.test(await txt('msg')));

await p.$eval('#redo', (e) => e.click()); await w(4000);
const vRedo = await vol();
console.log('after redo', await nfeat(), vRedo.toFixed(3), '| tree', (await txt('tree')).slice(0, 160));
ok('Redo puts the hole back with the same volume', (await nfeat()) === 2 && Math.abs(vRedo - vHole) < 0.02);
ok('the tree lists the hole again after Redo', /Hole2/.test(await txt('tree')));
ok('the status line says the feature is back', /Redone: feature 2 is back/.test(await txt('msg')));

await p.$eval('#redo', (e) => e.click()); await w(600);
ok('a second Redo with nothing pending says so', /Nothing to redo/.test(await txt('msg')));

// Undo twice, then redo twice, to show it is a stack and not a single slot.
await p.$eval('#undo', (e) => e.click()); await w(3500);
await p.$eval('#undo', (e) => e.click()); await w(2500);
ok('two Undos take the part back to an empty model', (await nfeat()) === 0);
await p.$eval('#redo', (e) => e.click()); await w(3500);
ok('one Redo brings the plate back', (await nfeat()) === 1 && Math.abs((await vol()) - 12000) < 0.02);
await p.$eval('#redo', (e) => e.click()); await w(4000);
ok('the second Redo brings the hole back too', (await nfeat()) === 2 && Math.abs((await vol()) - vHole) < 0.02);

// A new change must clear the redo stack.
await p.$eval('#undo', (e) => e.click()); await w(3500);
await p.$eval('#hol', (e) => e.click()); await w(500);
await set('hx', '10'); await set('hy', '10'); await set('hd', '6'); await set('msize', '0'); await p.$eval('#mok', (e) => e.click()); await w(4000);
const vNew = await vol(); console.log('new hole', vNew.toFixed(3));
ok('a new hole was added after the Undo', (await nfeat()) === 2 && vNew < 12000 - 100 && Math.abs(vNew - vHole) > 1);
await p.$eval('#redo', (e) => e.click()); await w(800);
ok('after a new change Redo has nothing to put back', /Nothing to redo/.test(await txt('msg')));

await p.screenshot({ path: '/downloads/redo-model.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
