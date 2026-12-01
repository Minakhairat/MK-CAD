// New part: the top-bar New button (was a disabled placeholder) clears the model after asking,
// cancelling changes nothing, and the cleared model is what the browser autosaves from then on.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
let acceptNext = false; let asked = 0;
p.on('dialog', async (d) => { asked++; console.log('dialog:', d.message().slice(0, 90)); if (acceptNext) await d.accept(); else await d.dismiss(); });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const sc = async (wx, wy) => p.evaluate(([wx, wy]) => { const sk = document.getElementById('sk'); const r = sk.getBoundingClientRect(); const c = window.__cad.cam(); const d = devicePixelRatio; return [r.left + ((wx - c.x) * c.s + sk.width / 2) / d, r.top + (-(wy - c.y) * c.s + sk.height / 2) / d]; }, [wx, wy]);
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(180); };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const set = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), v);
const vol = async () => (await p.evaluate(() => window.__cad.phys())).vol;
const nfeat = async () => (await p.evaluate(() => window.__cad.state())).features;

ok('the New button is enabled and no longer a placeholder', await p.$eval('#newdoc', (e) => !e.disabled && !e.classList.contains('pend')));

await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(800);
await p.$eval('#extrude', (e) => e.click()); await w(400); await set('depth', '10'); await p.$eval('#dok', (e) => e.click()); await w(3200);
ok('the plate is 12000 mm3', Math.abs((await vol()) - 12000) < 0.02);

// Dismissing the question must leave the model alone.
await p.$eval('#newdoc', (e) => e.click()); await w(900);
console.log('after dismiss', await nfeat(), '| msg', (await txt('msg')).slice(0, 90));
ok('New asks before clearing', asked === 1);
ok('dismissing New keeps the model', (await nfeat()) === 1 && Math.abs((await vol()) - 12000) < 0.02);
ok('the status line says the model was not changed', /New part cancelled/.test(await txt('msg')));

// Accepting must clear the model and the autosave.
acceptNext = true;
await p.$eval('#newdoc', (e) => e.click()); await w(1500);
console.log('after accept', await nfeat(), '| tree', (await txt('tree')).slice(0, 120));
ok('accepting New clears every feature', (await nfeat()) === 0);
ok('the tree no longer lists the extrusion', !/Extrusion1/.test(await txt('tree')));
ok('the status line explains the model is gone and how to get it back', /New part started/.test(await txt('msg')));
const stored = await p.evaluate(() => localStorage.getItem('cadlite'));
console.log('autosave now', (stored || '').slice(0, 80));
ok('the browser autosave no longer holds the old part', !/Extrusion1|"features":\[\{/.test(stored || ''));

await p.reload({ waitUntil: 'networkidle0' }); await w(2000);
ok('after a reload the model is still empty', (await nfeat()) === 0);

// Pressing New on an empty model must say so rather than ask again.
const askedBefore = asked;
await p.$eval('#newdoc', (e) => e.click()); await w(600);
ok('New on an empty model does not ask again', asked === askedBefore && /already empty/.test(await txt('msg')));

await p.screenshot({ path: '/downloads/new-part.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
