import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
const boot = async () => { await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000); };
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(200); };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const near = (a, v, t = 2) => Math.abs(a - v) <= t;
const vsum = async () => (await p.evaluate(() => window.__cad.volumes())).reduce((s, x) => s + x, 0);
const featN = async () => (await p.evaluate(() => JSON.parse(window.__cad.serialize()).features.length));
const setNum = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), String(v));
const treeClick = async (re) => p.evaluate((src) => { const rx = new RegExp(src); const n = [...document.querySelectorAll('#tree .node')].find((x) => rx.test(x.textContent.trim())); if (n) n.click(); return !!n; }, re.source);
const pickAt = async (pt) => { const [x, y] = await p.evaluate((q) => window.__cad.screenOf(q), pt); await p.mouse.click(x, y); await w(400); };
const plate = async () => { await p.click('#startsk'); await p.click('#ppxy'); await w(400); await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300); await p.$eval('#finish', (e) => e.click()); await w(900); await p.$eval('#extrude', (e) => e.click()); await w(400); await setNum('depth', 10); await p.$eval('#dok', (e) => e.click()); await w(3500); };

// A: edit an all-edges fillet in place.
await boot(); await plate();
await p.click('#fil'); await w(500); await setNum('msize', 2); await p.$eval('#mok', (e) => e.click()); await w(5000);
ok('a 2 mm all-edges fillet gives 11736.02 mm3', near(await vsum(), 11736.02));
ok('the model has two features', (await featN()) === 2);
ok('the Fillet node is in the tree', await treeClick(/^Fillet2/)); await w(400);
await p.click('#editft'); await w(600);
ok('Edit Feature reopens the Fillet dialog with the saved 2 mm', (await p.$eval('#msize', (e) => e.value)) === '2' && /Fillet/.test(await txt('mdlgt')));
await setNum('msize', 4); await p.$eval('#mok', (e) => e.click()); await w(6000);
console.log('edited fillet r4', (await vsum()).toFixed(2));
ok('the edit re-applies in place: 4 mm all edges gives 10986.95 mm3', near(await vsum(), 10986.95, 4));
ok('editing did not add a feature', (await featN()) === 2);
ok('the tree shows the new radius', /Fillet2\s+\(4 mm, all edges\)/.test(await txt('tree')));
await p.screenshot({ path: '/downloads/mod-edit-fillet.png' });

// B: edit a picked-edges fillet in place, picked edges survive.
await boot(); await plate();
await p.click('#fil'); await w(500); await pickAt([40, 0, 5]); await pickAt([0, 0, 5]);
await setNum('msize', 2); await p.$eval('#mok', (e) => e.click()); await w(5000);
ok('two picked edges at 2 mm give 11982.83 mm3', near(await vsum(), 11982.83));
await treeClick(/^Fillet2/); await w(400); await p.click('#editft'); await w(600);
ok('the edit reopens with the picked edges still counted', (await txt('pickcount')) === '2');
await setNum('msize', 3); await p.$eval('#mok', (e) => e.click()); await w(6000);
console.log('edited picked fillet r3', (await vsum()).toFixed(2));
ok('the same two picked edges at 3 mm give 11961.37 mm3', near(await vsum(), 11961.37, 4));
ok('the tree keeps the picked edges and the new radius', /Fillet2\s+\(3 mm, 2 picked edges of the part\)/.test(await txt('tree')));

// C: edit a shell thickness in place, picked face survives.
await boot(); await plate();
await p.click('#she'); await w(500); await pickAt([20, 15, 10]);
await setNum('msize', 2); await p.$eval('#mok', (e) => e.click()); await w(5000);
ok('shell 2 mm on the picked top face gives 4512 mm3', near(await vsum(), 4512, 4));
await treeClick(/^Shell2/); await w(400); await p.click('#editft'); await w(600);
ok('the edit reopens with the picked face still counted', (await txt('pickcount')) === '1');
await setNum('msize', 3); await p.$eval('#mok', (e) => e.click()); await w(6000);
console.log('edited shell 3', (await vsum()).toFixed(2));
ok('the edit re-applies: 3 mm on the same face gives 6288 mm3', near(await vsum(), 6288, 5));
ok('the tree shows the new thickness', /Shell2\s+\(3 mm, the picked face stays open\)/.test(await txt('tree')));
ok('editing did not add a feature', (await featN()) === 2);
await p.screenshot({ path: '/downloads/mod-edit-shell.png' });

// D: a size the kernel rejects leaves the model as it was.
await treeClick(/^Shell2/); await w(400); await p.click('#editft'); await w(600);
await setNum('msize', 40); await p.$eval('#mok', (e) => e.click()); await w(6000);
console.log('rejected shell msg', (await txt('msg')).slice(0, 120), 'vol', (await vsum()).toFixed(2));
ok('a shell thicker than the part is refused with a message', /Shell/.test(await txt('msg')) && !/applied/.test(await txt('msg')));
ok('the model kept the 3 mm shell', near(await vsum(), 6288, 5) && (await featN()) === 2);
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
