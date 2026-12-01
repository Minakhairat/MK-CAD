// The four Navigate buttons: Orbit / Pan / Zoom choose what a LEFT drag does, and Look At squares the
// camera to a clicked face. Numbers are read back from the live camera, not from the message text.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1200);
const msg = () => p.$eval('#msg', (e) => e.textContent);
const cam = () => p.evaluate(() => window.__cad.cam3());
const near = (a, c, t = 1e-6) => Math.abs(a - c) <= t;
const dist3 = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);

await p.evaluate(() => window.__cad.load(JSON.stringify({ version: 1, features: [{ kind: 'extrude', depth: 10, sketch: [{ t: 'rect', a: { x: 0, y: 0 }, b: { x: 40, y: 30 } }] }] })));
await w(4500);
const box = await p.$eval('#v3', (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
async function drag(dx, dy) {
  await p.mouse.move(cx, cy); await p.mouse.down();
  await p.mouse.move(cx + dx, cy + dy, { steps: 12 }); await p.mouse.up(); await w(350);
}

// 1. The buttons choose the left-drag mode. THREE.MOUSE: ROTATE 0, DOLLY 1, PAN 2.
let c0 = await cam();
ok('Orbit is the default left-drag mode', c0.nav === 'orbit' && c0.left === 0, JSON.stringify({ nav: c0.nav, left: c0.left }));
await p.click('#bpan'); await w(200);
ok('Pan button sets the left drag to pan', (await cam()).left === 2 && /^Pan: drag/.test(await msg()));
await p.click('#bzoom'); await w(200);
ok('Zoom button sets the left drag to dolly', (await cam()).left === 1 && /^Zoom: drag/.test(await msg()));
await p.click('#borbit'); await w(200);
ok('Orbit button sets the left drag back to orbit', (await cam()).left === 0 && /^Orbit: drag/.test(await msg()));

// 2. Orbit turns the camera and leaves the orbit centre alone.
c0 = await cam(); await drag(70, 0);
let c1 = await cam();
ok('Orbit drag moves the camera', dist3(c0.p, c1.p) > 1, 'moved ' + dist3(c0.p, c1.p).toFixed(3) + ' mm');
ok('Orbit drag leaves the target where it was', dist3(c0.t, c1.t) < 1e-6);
ok('Orbit drag keeps the distance', near(c0.d, c1.d, 1e-3), c0.d.toFixed(3) + ' -> ' + c1.d.toFixed(3));

// 3. Pan slides the view: the target moves, the distance holds.
await p.click('#bpan'); await w(200); c0 = await cam(); await drag(60, 0); c1 = await cam();
ok('Pan drag moves the orbit centre', dist3(c0.t, c1.t) > 0.5, 'moved ' + dist3(c0.t, c1.t).toFixed(3) + ' mm');
ok('Pan drag keeps the distance', near(c0.d, c1.d, 1e-3), c0.d.toFixed(3) + ' -> ' + c1.d.toFixed(3));

// 4. Zoom drag changes the distance.
await p.click('#bzoom'); await w(200); c0 = await cam(); await drag(0, -90); c1 = await cam();
ok('Zoom drag changes the camera distance', Math.abs(c1.d - c0.d) > 1, c0.d.toFixed(3) + ' -> ' + c1.d.toFixed(3));

// 5. Look At squares the camera to the face under the click, at the same distance.
await p.click('#borbit'); await w(200); await p.click('#nav button[data-view="all"]'); await w(500);
c0 = await cam();
await p.click('#blookat'); await w(250);
ok('Look At asks for a face', /^Look At: click a face/.test(await msg()) && (await cam()).look === true);
await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.up(); await w(600);
const m = await msg(); c1 = await cam();
const dir = [c1.t[0] - c1.p[0], c1.t[1] - c1.p[1], c1.t[2] - c1.p[2]]; const dl = Math.hypot(...dir); const u = dir.map((v) => v / dl);
const axis = Math.max(Math.abs(u[0]), Math.abs(u[1]), Math.abs(u[2]));
ok('Look At reports it squared the view', /^Look At: the view is now square to the face \(normal /.test(m), m);
ok('Look At leaves the camera looking down one axis', axis > 0.9999, 'axis ' + axis.toFixed(6) + ' dir ' + u.map((v) => v.toFixed(3)).join(','));
ok('Look At keeps the distance', near(c0.d, c1.d, 1e-3), c0.d.toFixed(3) + ' -> ' + c1.d.toFixed(3));
ok('Look At clears its pick mode', (await cam()).look === false);

// 6. A click on empty space refuses instead of moving the camera.
c0 = await cam();
await p.click('#blookat'); await w(250);
await p.mouse.move(box.x + 8, box.y + 8); await p.mouse.down(); await p.mouse.up(); await w(500);
const m2 = await msg(); c1 = await cam();
ok('Look At on empty space refuses with a reason', /no part under that click/.test(m2), m2);
ok('Look At on empty space does not move the camera', dist3(c0.p, c1.p) < 1e-6 && dist3(c0.t, c1.t) < 1e-6);
await p.click('#blookat'); await w(200);
await p.screenshot({ path: '/downloads/nav-buttons.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
