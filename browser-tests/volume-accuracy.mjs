// Numbers in the status line and in Physical properties must come from the geometry kernel when there is one,
// and must say so when they come from the display mesh. A round part is the sharpest test: its mesh volume is
// slightly low because a tessellated circle is a polygon.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const phys = () => p.evaluate(() => window.__cad.phys());
const meshVol = () => p.evaluate(() => window.__cad.volumes().reduce((a, c) => a + c, 0));
const load = async (feats) => { await p.evaluate((f) => window.__cad.load(JSON.stringify({ version: 1, features: f })), feats); await w(4000); };
const rect = { t: 'rect', a: { x: 0, y: 0 }, b: { x: 40, y: 30 } };
const circ = (r) => ({ t: 'circle', c: { x: 20, y: 15 }, r });

// 1. A plain extrude of a circle, built through the UI so the status line is the one the user sees.
await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="circle"]');
const sc = (wx, wy) => p.evaluate(([x, y]) => { const sk = document.getElementById('sk'); const r = sk.getBoundingClientRect(); const c = window.__cad.cam(); const d = devicePixelRatio; return [r.left + ((x - c.x) * c.s + sk.width / 2) / d, r.top + (-(y - c.y) * c.s + sk.height / 2) / d]; }, [wx, wy]);
const c1 = await sc(20, 15); await p.mouse.click(c1[0], c1[1]); await w(250);
const c2 = await sc(25, 15); await p.mouse.click(c2[0], c2[1]); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(800);
await p.$eval('#extrude', (e) => e.click()); await w(400);
await p.$eval('#depth', (e) => { e.value = '10'; });
await p.$eval('#dok', (e) => e.click()); await w(2500);
const m1 = await msg(); const ph1 = await phys(); const mv1 = await meshVol();
console.log('extrude circle |', m1.slice(0, 160));
console.log('phys', JSON.stringify(ph1), 'mesh', mv1.toFixed(3), 'true', (Math.PI * 25 * 10).toFixed(3));
// The immediate line is labelled approximate and is replaced a moment later by the exact one, so the
// label is what gets checked, not which of the two was on screen when the test looked.
ok('any mesh-based number the status line shows is labelled approximate', !/Volume of last/.test(m1) || /approximate: from the display mesh/.test(m1));
ok('the mesh volume of a round part is close to, but below, the true cylinder', mv1 > 780 && mv1 < Math.PI * 250);
let m1b = '';
for (let i = 0; i < 60; i++) { await w(400); m1b = await msg(); if (/Exact volume/.test(m1b)) break; }
const ph1b = await phys();
console.log('plain extrude exact |', m1b.slice(0, 140), '| phys', JSON.stringify(ph1b));
ok('a plain extrude ends up with the exact volume from the kernel', /Exact volume: 785\.40 mm/.test(m1b));
ok('and Physical properties reports the exact cylinder volume', ph1b.exact === true && Math.abs(ph1b.vol - Math.PI * 250) < 0.01);
ok('the exact number is not the mesh number', Math.abs(ph1b.vol - mv1) > 0.5);

// 2. A kernel part (hole): the numbers must be the kernel's exact ones, and must say so.
await load([{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'hole', depth: 0, sketch: [circ(5)] }]);
const m2 = await msg(); const ph2 = await phys(); const mv2 = await meshVol();
const trueVol = 40 * 30 * 10 - Math.PI * 25 * 10;
console.log('extrude+hole |', m2.slice(0, 160));
console.log('phys', JSON.stringify(ph2), 'mesh', mv2.toFixed(3), 'true', trueVol.toFixed(3));
ok('opening a kernel part does not report a mesh volume as if it were exact', !/Total volume: [0-9.]+ mm/.test(m2));
ok('Physical properties marks the numbers as exact', ph2.exact === true);
ok('the reported volume equals the analytic value (12000 minus the hole) to 0.01 mm3', Math.abs(ph2.vol - trueVol) < 0.01);
ok('the exact number is not the mesh number', Math.abs(ph2.vol - mv2) > 0.05);

// 3. Fillet: exact radius geometry, so the exact volume must beat the mesh one.
await load([{ kind: 'extrude', depth: 10, sketch: [rect] }, { kind: 'fillet', depth: 2, edges: 'all' }]);
const ph3 = await phys(); const mv3 = await meshVol();
console.log('extrude+fillet phys', JSON.stringify(ph3), 'mesh', mv3.toFixed(3));
ok('the fillet volume is exact and positive', ph3.exact === true && ph3.vol > 11000 && ph3.vol < 12000);
ok('the exact fillet volume differs from the mesh one', Math.abs(ph3.vol - mv3) > 0.05);

// 4. The physical-properties card shows the same number the status line reports.
await p.$eval('#physbtn', (e) => e.click()); await w(600);
const card = await p.$eval('#phys', (e) => e.textContent);
console.log('card |', card.replace(/\s+/g, ' ').slice(0, 220));
ok('the card shows the exact volume', card.includes(ph3.vol.toFixed(2)));
ok('the card says where the numbers come from', /measured by the geometry kernel on the exact solid/i.test(card));
await p.screenshot({ path: '/downloads/phys-exact.png' });

await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
