import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
const boot = async () => { await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000); };
await boot();
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(200); };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const near = (a, v, t = 2) => Math.abs(a - v) <= t;
const vsum = async () => (await p.evaluate(() => window.__cad.volumes())).reduce((s, x) => s + x, 0);
const bb = async () => p.evaluate(() => window.__cad.bbox());
const setNum = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), String(v));
const setSel = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), v);
const treeClick = async (re) => p.evaluate((src) => { const rx = new RegExp(src); const n = [...document.querySelectorAll('#tree .node')].find((x) => rx.test(x.textContent.trim())); if (n) n.click(); return !!n; }, re.source);
const vis = async (id) => p.$eval('#' + id, (e) => e.offsetParent !== null);

// --- a threaded shaft: a 6 mm radius circle, 10 mm long, pitch 3 ---
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="circle"]'); await click(20, 15); await click(26, 15); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(900);
ok('the Thread ribbon button is enabled', await p.$eval('#thr', (e) => !e.disabled));
ok('its tooltip no longer says In development', !/In development/.test(await p.$eval('#thr', (e) => e.title)));
await p.click('#thr'); await w(500);
ok('the Thread button opens the Modify dialog titled Thread', (await p.$eval('#mdlg', (e) => e.classList.contains('show'))) && /Thread/.test(await txt('mdlgt')));
ok('the length and pitch fields are shown and the Direct fields are not', (await vis('msize')) && (await vis('tpitch')) && (await vis('topt')) && !(await vis('dirmx')));
ok('the size field is labelled Length (mm) with a default pitch of 2', /Length \(mm\)/.test(await txt('mlabel')) && (await p.$eval('#tpitch', (e) => e.value)) === '2');
ok('the dialog explains what Thread does', /thread/i.test(await txt('mdlgmsg')) && (await txt('mdlgmsg')).length > 30);
await setNum('msize', 10); await setNum('tpitch', 0.1); await p.$eval('#mok', (e) => e.click()); await w(800);
ok('a pitch below 0.2 mm is refused with a message', /0\.2 mm or more/.test(await txt('msg')));
ok('nothing was added', (JSON.parse(await p.evaluate(() => window.__cad.serialize())).features.length) === 0);
await setNum('tpitch', 3); await setSel('topt', 'new'); await p.$eval('#mok', (e) => e.click()); await w(9000);
let v0 = await vsum(), b0 = await bb(); console.log('shaft vol', v0.toFixed(3), 'bbox', JSON.stringify(b0));
ok('the threaded shaft is bigger than its plain 5 mm radius x 10 mm cylinder (785.4 mm3)', v0 > 786 && v0 < 1000);
ok('the shaft spans z 0..10', near(b0[0][2], 0, 0.02) && near(b0[1][2], 10, 0.02));
ok('the thread stands proud of radius 5', b0[1][0] - 20 > 5.4 && b0[1][0] - 20 < 7.5);
ok('the model browser describes the thread', /Thread1\s+\(Ø10 mm, pitch 3 mm, 10 mm long, threaded shaft\)/.test(await txt('tree')));
await p.screenshot({ path: '/downloads/thread-live.png' });

// --- edit it: pitch 4 ---
ok('the Thread node is in the tree', await treeClick(/^Thread1/)); await w(500);
await p.click('#editft'); await w(600);
ok('editing reopens the dialog with the saved length and pitch', (await p.$eval('#msize', (e) => e.value)) === '10' && (await p.$eval('#tpitch', (e) => e.value)) === '3');
await setNum('tpitch', 4); await p.$eval('#mok', (e) => e.click()); await w(9000);
ok('the edited pitch is stored and shown', /pitch 4 mm/.test(await txt('tree')));
let v1 = await vsum(); console.log('edited vol', v1.toFixed(3));
ok('a coarser pitch still makes a valid threaded shaft', v1 > 786 && v1 < 1000);

// --- save and reopen ---
const saved = await p.evaluate(() => window.__cad.serialize()); const d = JSON.parse(saved);
console.log('saved thread', JSON.stringify(d.features.map((f) => [f.kind, f.pitch, f.op, f.depth])));
ok('the file keeps version 1 and stores the pitch', d.version === 1 && d.features[0].kind === 'thread' && d.features[0].pitch === 4 && d.features[0].depth === 10);
await p.evaluate((t) => window.__cad.load(t), saved); await w(9000);
ok('after reopen the thread is rebuilt with its pitch', /pitch 4 mm, 10 mm long, threaded shaft/.test(await txt('tree')) && near(await vsum(), v1, 6));

// --- a threaded hole in a plate ---
await boot();
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(900);
await p.$eval('#extrude', (e) => e.click()); await w(400); await setNum('depth', 10); await p.$eval('#dok', (e) => e.click()); await w(4000);
ok('the plate is 12000 mm3', near(await vsum(), 12000));
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="circle"]'); await click(20, 15); await click(25, 15); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(900);
await p.click('#thr'); await w(500);
await setNum('msize', 10); await setNum('tpitch', 2); await setSel('topt', 'cut'); await p.$eval('#mok', (e) => e.click()); await w(12000);
let v2 = await vsum(); console.log('plate with threaded hole', v2.toFixed(3));
ok('a threaded hole removes the hole less the thread it leaves standing (about 11291 mm3)', v2 > 11100 && v2 < 11400);
ok('the model browser says it is a threaded hole', /Ø10 mm, pitch 2 mm, 10 mm long, threaded hole/.test(await txt('tree')));
await p.screenshot({ path: '/downloads/thread-hole-live.png' });

// --- a thread with no circle in the sketch is refused ---
await boot();
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="line"]'); await click(5, 5); await click(25, 5); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(900);
await p.click('#thr'); await w(500);
ok('a sketch with no circle is refused with a message', /one circle/.test(await txt('msg')));
ok('the dialog does not open', !(await p.$eval('#mdlg', (e) => e.classList.contains('show'))));
ok('nothing was added to the model', (JSON.parse(await p.evaluate(() => window.__cad.serialize())).features.length) === 0);
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
