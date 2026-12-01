// Face picking must name what it refuses correctly (a curved face is not a "flat face"), and a Cut that points away from the part must say how to fix it.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
const boot = async () => { await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1300); };
await boot();
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(220); };
const msg = () => p.$eval('#msg', (e) => e.textContent);
const setNum = async (id, v) => p.$eval('#' + id, (e, x) => (e.value = x), String(v));
const finish = async () => { await p.$eval('#finish', (e) => e.click()); await w(700); };
const faceAt = async (r) => p.evaluate((r) => window.__cad.faceAt(...r), r);
const vol = async () => (await p.evaluate(() => window.__cad.volumes())).reduce((s, x) => s + x, 0);
const extrude = async (d, op) => { await p.$eval('#extrude', (e) => e.click()); await w(400); await setNum('depth', d); if (op) { await p.evaluate((op) => document.querySelector('#dlg [data-op="' + op + '"]').click(), op); await w(220); } await p.$eval('#dok', (e) => e.click()); await w(3200); };
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="circle"]'); await click(20, 15); await click(30, 15); await w(300); await finish(); await extrude(10);
const side = await faceAt([60, 15, 5, -1, 0, 0]);
console.log('cylinder side |', JSON.stringify(side));
ok('the curved side of a cylinder is named as curved', typeof side === 'string' && /curved/i.test(side));
ok('it is not called a flat face that is merely not parallel', typeof side === 'string' && !/flat face is not parallel/i.test(side));
const cap = await faceAt([20, 15, 60, 0, 0, -1]);
console.log('cylinder cap |', JSON.stringify(cap));
ok('the flat cap of the cylinder is still accepted', cap && cap.plane === 'XY' && Math.abs(cap.off - 10) < 1e-6);
await boot();
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300); await finish(); await extrude(10);
const edgeRay = await faceAt([0.5, 0.5, 60, 0, 0, -1]);
console.log('flat face 0.5 mm from the corner |', JSON.stringify(edgeRay));
ok('a flat face next to its border is not called curved', edgeRay && edgeRay.plane === 'XY' && Math.abs(edgeRay.off - 10) < 1e-6);
ok('the ray API gives no message for it', typeof edgeRay !== 'string');
await p.click('#startsk'); await w(300); await p.click('#ppface2'); await w(300);
{ const [x, y] = await p.evaluate(() => window.__cad.screenOf([20, 15, 10])); await p.mouse.click(x, y); await w(800); }
ok('the sketch starts on the top face', /Sketch started on the face \(Z = 10 mm/.test(await msg()));
await p.click('[data-tool="rect"]'); await click(10, 10); await click(20, 20); await w(300); await finish();
const v0 = await vol();
await extrude(5, 'cut');
const m1 = await msg();
console.log('cut without flip |', m1.slice(0, 170), '| volume', v0);
ok('a cut that misses the part is refused', /does not overlap any solid/.test(m1));
ok('the message says the direction points away from the part', /direction points away from the part/i.test(m1));
ok('the message says to press the direction (flip) button', /direction \(flip\) button/i.test(m1));
ok('nothing was removed', Math.abs((await vol()) - v0) < 1e-6);
await p.$eval('#extrude', (e) => e.click()); await w(400); await setNum('depth', 5);
await p.evaluate(() => document.querySelector('#dlg [data-op="cut"]').click()); await w(220);
await p.evaluate(() => document.querySelector('#dlg [data-dir="flip"]').click()); await w(220);
await p.$eval('#dok', (e) => e.click()); await w(3200);
console.log('after the flip |', (await msg()).slice(0, 120), '| volume', await vol());
ok('with the direction flipped the same cut removes 500 mm3', Math.abs((await vol()) - 11500) < 1);
// 4. a shelled part: the inner floor and the outer wall are both valid faces
await boot();
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300); await finish(); await extrude(10);
await p.evaluate(() => document.querySelector('[data-view="top"]').click()); await w(700);
await p.click('#she'); await w(700);
{ const [x, y] = await p.evaluate(() => window.__cad.screenOf([20, 15, 10])); await p.mouse.click(x, y); await w(700); }
await setNum('msize', 2); await p.$eval('#mok', (e) => e.click()); await w(4200);
const shellVol = await vol();
console.log('shelled volume |', shellVol.toFixed(2));
ok('a 2 mm shell with the top open leaves 4512 mm3', Math.abs(shellVol - 4512) < 2);
await p.click('#startsk'); await w(300); await p.click('#ppface2'); await w(300);
{ const [x, y] = await p.evaluate(() => window.__cad.screenOf([20, 15, 2])); await p.mouse.click(x, y); await w(800); }
console.log('inner floor |', (await msg()).slice(0, 120));
ok('the inner floor of the shell is a valid sketch face', /Sketch started on the face \(Z = 2 mm/.test(await msg()));
await finish();
await p.evaluate(() => document.querySelector('[data-view="front"]').click()); await w(700);
await p.click('#startsk'); await w(300); await p.click('#ppface2'); await w(300);
{ const [x, y] = await p.evaluate(() => window.__cad.screenOf([20, 15, 5])); await p.mouse.click(x, y); await w(800); }
console.log('outer wall |', (await msg()).slice(0, 120));
ok('the outer wall of the shelled part is a valid sketch face', /Sketch started on the face \(Y = 0 mm/.test(await msg()));
await finish();

// 5. a slanted flat face is refused as slanted, not as curved
await boot();
await p.click('#startsk'); await p.click('#ppxy'); await w(400);
await p.click('[data-tool="rect"]'); await click(0, 0); await click(40, 30); await w(300); await finish();
await p.$eval('#extrude', (e) => e.click()); await w(400); await setNum('depth', 10);
await p.$eval('#tpr', (e) => { e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); }); await w(300);
await setNum('tprang', 10); await w(200);
await p.$eval('#dok', (e) => e.click()); await w(3500);
console.log('taper volume |', (await vol()).toFixed(2));
ok('the 10 degree taper actually changed the solid', Math.abs((await vol()) - 10807.17) < 5);
const slant = await faceAt([60, 15, 5, -1, 0, 0]);
console.log('slanted side |', JSON.stringify(slant));
ok('a slanted flat face is refused', typeof slant === 'string' && /not parallel/.test(slant));
ok('the refusal offers curved or slanted, and does not assert the face is flat', /curved or slanted/i.test(slant) && !/flat face is not parallel/i.test(slant));
const top5 = await faceAt([20, 15, 60, 0, 0, -1]);
ok('the top face of the tapered solid is still accepted', top5 && top5.plane === 'XY' && Math.abs(top5.off - 10) < 1e-6);

await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
