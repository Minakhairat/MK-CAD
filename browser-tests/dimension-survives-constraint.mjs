// A typed line length and a typed circle diameter must survive a constraint applied afterwards, and two dimensions that cannot both hold must be refused.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
const fresh = async () => { await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000); await p.click('#startsk'); await p.click('#ppxy'); await w(400); };
await p.goto(url, { waitUntil: 'networkidle0' });
// Screen position from the app's own mapping (toScreen uses the canvas buffer size, not its CSS size).
const sc = async (wx, wy) => p.evaluate(([wx, wy]) => { const sk = document.getElementById('sk'); const r = sk.getBoundingClientRect(); const c = window.__cad.cam(); const d = devicePixelRatio; return [r.left + ((wx - c.x) * c.s + sk.width / 2) / d, r.top + (-(wy - c.y) * c.s + sk.height / 2) / d]; }, [wx, wy]);
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(220); };
const txt = async (id) => p.$eval('#' + id, (e) => e.textContent);
const shown = async (id) => p.$eval('#' + id, (e) => !!e.offsetParent);
const sk = async () => p.evaluate(() => window.__cad.sketchNow());
const near = (a, v, t = 1e-6) => Math.abs(a - v) <= t;
const lineLen = (e) => Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y);
const lines = async () => (await sk()).filter((e) => e.t === 'line');
const circles = async () => (await sk()).filter((e) => e.t === 'circle');
const typeVal = async (v) => { await p.$eval('#dimin', (e) => { e.focus(); e.select(); }); await w(120); await p.keyboard.type(String(v)); await w(120); await p.keyboard.press('Enter'); await w(2200); };
const dimAt = async (wx, wy) => { await p.click('[data-tool="dim"]'); await w(180); await click(wx, wy); await w(350); };
const twoLines = async () => { await p.click('[data-tool="line"]'); await click(0, 0); await click(40, 0); await w(220); await p.keyboard.press('Escape'); await w(180); await p.click('[data-tool="line"]'); await click(0, 10); await click(30, 10); await w(220); await p.keyboard.press('Escape'); await w(180); };

// 1. a typed length, then Equal: the typed 20 must survive and the free line must take it
await fresh(); await twoLines();
let L = await lines();
ok('two lines drawn, 40 mm and 30 mm', L.length === 2 && near(lineLen(L[0]), 40) && near(lineLen(L[1]), 30));
await dimAt(20, 0); await typeVal(20);
L = await lines();
ok('the typed length 20 is applied', near(lineLen(L[0]), 20));
ok('the status line reports the dimension', /Dimension set: 20/.test(await txt('msg')));
await p.click('[data-tool="ceq"]'); await w(180); await click(10, 0); await click(15, 10); await w(2200);
L = await lines();
console.log('after equal', JSON.stringify(L.map((l) => +lineLen(l).toFixed(6))), '| msg', (await txt('msg')).slice(0, 90));
ok('Equal is applied', /Constraint applied/.test(await txt('msg')));
ok('the dimensioned line is still exactly 20 mm', near(lineLen(L[0]), 20, 1e-6));
ok('the free line took the dimensioned length (20 mm)', near(lineLen(L[1]), 20, 1e-6));

// 2. the dimension still drives the pair: type 12 on the same line, both must follow
await dimAt(10, 0); await typeVal(12);
L = await lines();
console.log('after re-dimension 12', JSON.stringify(L.map((l) => +lineLen(l).toFixed(6))), '| msg', (await txt('msg')).slice(0, 90));
ok('the new typed value 12 is applied', near(lineLen(L[0]), 12, 1e-6));
ok('the Equal partner followed to 12 mm', near(lineLen(L[1]), 12, 1e-6));

// 3. two dimensions that cannot both hold: Equal must be refused and nothing may move
await fresh(); await twoLines();
await dimAt(20, 0); await typeVal(20);
await dimAt(15, 10); await typeVal(30);
L = await lines();
ok('both lines hold their typed lengths (20 and 30)', near(lineLen(L[0]), 20) && near(lineLen(L[1]), 30));
await p.click('[data-tool="ceq"]'); await w(180); await click(10, 0); await click(15, 10); await w(2200);
L = await lines();
console.log('after refused equal', JSON.stringify(L.map((l) => +lineLen(l).toFixed(6))), '| msg', (await txt('msg')).slice(0, 120));
ok('the conflicting Equal is refused', /conflict|cannot all be satisfied/i.test(await txt('msg')));
ok('the first dimensioned line still measures 20 mm', near(lineLen(L[0]), 20, 1e-6));
ok('the second dimensioned line still measures 30 mm', near(lineLen(L[1]), 30, 1e-6));

// 4. a typed length then Horizontal on the same line: the length must not change
await fresh();
await p.click('[data-tool="line"]'); await click(0, 0); await click(20, 6); await w(220); await p.keyboard.press('Escape'); await w(180);
await dimAt(10, 3); await typeVal(20);
L = await lines();
ok('the skewed line takes the typed 20 mm', near(lineLen(L[0]), 20));
await p.click('[data-tool="chor"]'); await w(180); await click(10, 3); await w(2200);
L = await lines();
console.log('after horizontal', JSON.stringify(L[0]), '| msg', (await txt('msg')).slice(0, 90));
ok('Horizontal is applied', /Constraint applied/.test(await txt('msg')));
ok('the line is horizontal', Math.abs(L[0].b.y - L[0].a.y) < 1e-6);
ok('the typed 20 mm survived the Horizontal', near(lineLen(L[0]), 20, 1e-6));

// 5. a typed diameter then Equal radius: the typed diameter must win
await fresh();
await p.click('[data-tool="circle"]'); await click(10, 10); await click(18, 10); await w(260); await p.keyboard.press('Escape'); await w(180);
await p.click('[data-tool="circle"]'); await click(40, 10); await click(45, 10); await w(260); await p.keyboard.press('Escape'); await w(260);
let C = await circles();
console.log('drawn circles', JSON.stringify(C.map((c) => +c.r.toFixed(6))));
ok('two circles drawn, the second at r5', C.length === 2 && near(C[1].r, 5, 1e-6));
const onRing = (c) => [c.c.x + c.r, c.c.y];
await dimAt(...onRing(C[0])); await typeVal(16);
C = await circles();
ok('the typed diameter 16 sets r8', near(C[0].r, 8, 1e-6));
await p.click('[data-tool="ceqr"]'); await w(180); await click(18, 10); await click(45, 10); await w(2200);
C = await circles();
console.log('after equal radius', JSON.stringify(C.map((c) => +c.r.toFixed(6))), '| msg', (await txt('msg')).slice(0, 140));
ok('Equal radius is applied', /Constraint applied/.test(await txt('msg')));
ok('the dimensioned circle still has r8', near(C[0].r, 8, 1e-6));
ok('the free circle took r8', near(C[1].r, 8, 1e-6));
ok('the status line says the typed radius was kept', /keeps its typed radius/.test(await txt('msg')));

// 6. the DOF readout counts a typed length, so it matches what the solver holds
const dof = async () => p.evaluate(() => window.__cad.lineDofNow());
await fresh();
await p.click('[data-tool="line"]'); await click(0, 0); await click(40, 0); await w(250); await p.keyboard.press('Escape'); await w(1400);
console.log('one free line |', await dof());
ok('one free line is 4 DOF', /^Lines: 4 DOF/.test(await dof()));
await dimAt(20, 0); await typeVal(20); await w(1200);
console.log('one line with a typed length |', await dof());
ok('a typed length takes one DOF off the readout', /^Lines: 3 DOF/.test(await dof()));
await fresh();
await p.click('[data-tool="line"]'); await click(0, 0); await click(40, 0); await w(250); await p.keyboard.press('Escape');
await p.click('[data-tool="line"]'); await click(0, 10); await click(30, 10); await w(250); await p.keyboard.press('Escape'); await w(1400);
ok('two free lines are 8 DOF', /^Lines: 8 DOF/.test(await dof()));
await dimAt(20, 0); await typeVal(20); await w(1200);
ok('one typed length on two lines leaves 7 DOF', /^Lines: 7 DOF/.test(await dof()));
await p.click('[data-tool="ceq"]'); await w(200); await click(10, 0); await click(15, 10); await w(2400);
console.log('after Equal with a typed length |', await dof());
ok('Equal takes one more DOF off: 6 left', /^Lines: 6 DOF/.test(await dof()));

await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
