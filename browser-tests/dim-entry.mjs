import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(200); };
const clickAt = async (x, y) => { await p.mouse.click(x, y); await w(600); };
const midOf = (e) => ({ x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 });
const labelAt = async (wx, wy, dx = 10) => { const [x, y] = await sc(wx, wy); return [x + dx, y]; };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const val = async (id) => p.$eval('#' + id, (e) => e.value);
const shown = async (id) => p.$eval('#' + id, (e) => !!e.offsetParent);
const sk = async () => p.evaluate(() => window.__cad.sketchNow());
const near = (a, v, t = 1e-6) => Math.abs(a - v) <= t;
const lineLen = (e) => Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y);
const typeInto = async (t) => { await p.keyboard.type(t); await w(120); };
const enter = async () => { await p.keyboard.press('Enter'); await w(500); };
const clearBox = async () => { await p.$eval('#dimin', (e) => (e.value = '')); };

ok('the value box is hidden before anything is drawn', !(await shown('dimbox')));
await p.click('#startsk'); await p.click('#ppxy'); await w(400);

// 1. line length while drawing
await p.click('[data-tool="line"]'); await click(0, 0); await click(30, 20);
ok('drawing a line opens the value box', await shown('dimbox'));
console.log('line box value', await val('dimin'), '| msg', (await txt('msg')).slice(0, 90));
ok('the box is prefilled with the drawn length (36.056)', near(parseFloat(await val('dimin')), 36.0555, 0.002));
ok('the message names Length', /Length \(mm\)/.test(await txt('msg')));
await typeInto('50'); await enter();
let L = (await sk()).filter((e) => e.t === 'line');
console.log('line after typing 50', JSON.stringify(L[0]));
ok('typing 50 sets the line to exactly 50 mm', L.length === 1 && near(lineLen(L[0]), 50));
ok('the box closes after Enter', !(await shown('dimbox')));
ok('the status line reports the dimension', /Dimension set: 50/.test(await txt('msg')));

// 2. circle diameter while drawing
await p.click('[data-tool="circle"]'); await click(70, 15); await click(85, 15);
console.log('circle box value', await val('dimin'), '| msg', (await txt('msg')).slice(0, 90));
ok('drawing a circle opens the box on the diameter (30)', /Diameter \(mm\)/.test(await txt('msg')) && near(parseFloat(await val('dimin')), 30, 0.002));
await typeInto('40'); await enter();
let C = (await sk()).filter((e) => e.t === 'circle');
console.log('circle after typing 40', JSON.stringify(C[0]));
ok('typing 40 sets the circle diameter to 40 (radius 20)', C.length === 1 && near(C[0].r, 20));

// 3. rectangle width then height, one after the other
await p.click('[data-tool="rect"]'); await click(0, -30); await click(40, -10);
console.log('rect box 1', await val('dimin'), '| msg', (await txt('msg')).slice(0, 90));
ok('drawing a rectangle asks for the width first (40)', /Width \(mm\)/.test(await txt('msg')) && near(parseFloat(await val('dimin')), 40, 0.002));
await typeInto('60'); await enter();
console.log('rect box 2', await val('dimin'), '| msg', (await txt('msg')).slice(0, 90));
ok('after the width it asks for the height straight away (20)', await shown('dimbox') && /Height \(mm\)/.test(await txt('msg')) && near(parseFloat(await val('dimin')), 20, 0.002));
await typeInto('25'); await enter();
let R = (await sk()).filter((e) => e.t === 'rect');
console.log('rect after 60 x 25', JSON.stringify(R[0]));
ok('the rectangle is exactly 60 x 25', R.length === 1 && near(Math.abs(R[0].b.x - R[0].a.x), 60) && near(Math.abs(R[0].b.y - R[0].a.y), 25));

// 4. arc radius while drawing
await p.click('[data-tool="arc"]'); await click(-45, 10); await click(-25, 10); await click(-35, 20);
console.log('arc box value', await val('dimin'), '| msg', (await txt('msg')).slice(0, 90));
ok('drawing an arc opens the box on the radius', /Radius \(mm\)/.test(await txt('msg')));
await typeInto('25'); await enter();
const A = (await sk()).filter((e) => e.t === 'arc');
const arcR = (a) => { const { a: p1, b: p2, m } = a; const d = 2 * (p1.x * (p2.y - m.y) + p2.x * (m.y - p1.y) + m.x * (p1.y - p2.y)); const ux = ((p1.x ** 2 + p1.y ** 2) * (p2.y - m.y) + (p2.x ** 2 + p2.y ** 2) * (m.y - p1.y) + (m.x ** 2 + m.y ** 2) * (p1.y - p2.y)) / d; const uy = ((p1.x ** 2 + p1.y ** 2) * (m.x - p2.x) + (p2.x ** 2 + p2.y ** 2) * (p1.x - m.x) + (m.x ** 2 + m.y ** 2) * (p2.x - p1.x)) / d; return Math.hypot(p1.x - ux, p1.y - uy); };
console.log('arc after typing 25', JSON.stringify(A[0]), 'r', A.length ? arcR(A[0]) : null);
ok('typing 25 sets the arc radius to 25', A.length === 1 && near(arcR(A[0]), 25, 1e-4));

// 5. click an existing dimension label to change it
await p.keyboard.press('Escape'); await w(300);
await p.click('[data-tool="select"]'); await w(200);
{ const [lx0, ly0] = await labelAt(15, 10); await clickAt(lx0, ly0); }
console.log('after dblclick msg', (await txt('msg')).slice(0, 100), '| box', await shown('dimbox'), '| value', await val('dimin'));
ok('clicking the length label reopens its box with 50', await shown('dimbox') && near(parseFloat(await val('dimin')), 50, 0.002));
await clearBox(); await p.focus('#dimin'); await typeInto('60'); await enter();
L = (await sk()).filter((e) => e.t === 'line');
ok('the edited dimension sets the line to exactly 60 mm', near(lineLen(L[0]), 60));

// 6. select a shape and type the number
{ const m0 = midOf((await sk()).filter((e) => e.t === 'line')[0]); const [lx, ly] = await sc(m0.x, m0.y); await p.mouse.click(lx, ly); await w(300); }
console.log('selected', await p.evaluate(() => window.__cad.selCount()));
ok('clicking the line with Select selects it', (await p.evaluate(() => window.__cad.selCount())) === 1);
await p.keyboard.press('7'); await w(400);
console.log('digit msg', (await txt('msg')).slice(0, 90), '| value', await val('dimin'));
ok('typing a digit with a shape selected opens its dimension box', await shown('dimbox') && (await val('dimin')) === '7');
await typeInto('5'); await enter();
L = (await sk()).filter((e) => e.t === 'line');
ok('typing 75 sets the line to exactly 75 mm', near(lineLen(L[0]), 75));

// 7. a bad value is refused and nothing changes
{ const [lx2, ly2] = await labelAt(15, 10); await clickAt(lx2, ly2); }
const opened = await shown('dimbox');
console.log('reopen for refusal', opened, await val('dimin'));
ok('the length box reopens at 75', opened && near(parseFloat(await val('dimin')), 75, 0.002));
await clearBox(); await p.focus('#dimin'); await typeInto('0'); await enter();
console.log('refusal msg', (await txt('msg')).slice(0, 120));
ok('a value of 0 is refused with a message', /greater than 0/.test(await txt('msg')));
L = (await sk()).filter((e) => e.t === 'line');
ok('the line is still 75 mm after the refusal', near(lineLen(L[0]), 75));

// 8. finish and check the saved dimensions
await p.keyboard.press('Escape'); await w(200);
await p.$eval('#finish', (e) => e.click()); await w(900);
console.log('finish msg', (await txt('msg')).slice(0, 160));
const saved = JSON.parse(await p.evaluate(() => window.__cad.serialize()));
const dm = (saved.pendingSrc && saved.pendingSrc.dims) || [];
console.log('saved dims', JSON.stringify(dm.map((d) => [d.w, d.v])));
ok('the sketch saved 5 driving dimensions (len, dia, w, h, rad)', dm.length === 5 && dm.map((d) => d.w).join(',') === 'len,dia,w,h,rad');
ok('the saved values are 75, 40, 60, 25, 25', dm.length === 5 && dm[0].v === 75 && dm[1].v === 40 && dm[2].v === 60 && dm[3].v === 25 && dm[4].v === 25);
ok('the file stays version 1', saved.version === 1);
await p.screenshot({ path: '/downloads/dim-entry-live.png' });
// 9. every dialog has a cancel or close button
const dlgs = ['dlg', 'mdlg', 'xdlg', 'pp', 'ctxm', 'dimbox'];
const missing = await p.evaluate((ids) => ids.filter((id) => { const el = document.getElementById(id); if (!el) return true; const btns = [...el.querySelectorAll('button')]; return !btns.some((b) => /cancel|close/i.test(b.textContent + ' ' + b.id + ' ' + (b.title || '')) || /cancel/i.test(b.id)); }), dlgs);
console.log('dialogs without a close button', JSON.stringify(missing));
ok('every dialog has a cancel or close button', missing.length === 0);
// 10. the value box closes without changing anything
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
const before = (await sk()).filter((e) => e.t === 'line').length;
await p.click('[data-tool="line"]'); await click(0, 0); await click(20, 0);
ok('the value box opens after drawing', await shown('dimbox'));
ok('the value box has a visible close button', await shown('dimcancel'));
await p.$eval('#dimcancel', (e) => e.click()); await w(400);
ok('the close button hides the box', !(await shown('dimbox')));
const L1 = (await sk()).filter((e) => e.t === 'line');
ok('closing the box keeps the drawn length', L1.length === before + 1 && near(lineLen(L1[L1.length - 1]), 20, 1e-6));
ok('the status line says nothing changed', /Nothing changed/.test(await txt('msg')));
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
