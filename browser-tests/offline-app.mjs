// Run it against a NON-loopback host (for example http://<this machine's IP>:PORT/): the app does not register its worker on localhost or 127.x.
// The installable app must open and work with the network off, after one normal visit.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--unsafely-treat-insecure-origin-as-secure=' + new URL(process.argv[2]).origin, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear());
await p.goto(url, { waitUntil: 'networkidle0' });
// One normal visit: the worker installs, assets get cached, and the app prefetches the kernel after 5 s.
await w(9000);
const sw = await p.evaluate(async () => { try { const r = await Promise.race([navigator.serviceWorker.ready, new Promise((_, rj) => setTimeout(() => rj(new Error('no service worker became ready in 15 s')), 15000))]); return { ok: !!r.active, state: r.active && r.active.state, ctrl: !!navigator.serviceWorker.controller }; } catch (e) { return { ok: false, err: String(e) }; } });
console.log('service worker', JSON.stringify(sw));
const cached = await p.evaluate(async () => { const ks = await caches.keys(); let n = 0; for (const k of ks) n += (await (await caches.open(k)).keys()).length; return { keys: ks, entries: n }; });
console.log('caches', JSON.stringify(cached));
ok('a service worker is active', sw.ok);
ok('the visit cached the app for offline use', cached.entries > 5);
const man = await p.evaluate(async () => { const r = await fetch('./manifest.webmanifest'); const j = await r.json(); return { name: j.name, short: j.short_name, icons: (j.icons || []).length, display: j.display, start: j.start_url }; });
console.log('manifest', JSON.stringify(man));
ok('the web app manifest is served and names the app MK CAD', /MK CAD/.test(man.name || '') && (man.icons || 0) >= 2);

// Now the network goes away.
await p.setOfflineMode(true);
let navOk = true;
try { await p.reload({ waitUntil: 'domcontentloaded', timeout: 30000 }); } catch (e) { navOk = false; console.log('offline reload failed:', String(e).slice(0, 120)); }
await w(4000);
const off = await p.evaluate(() => ({ title: document.title, canvas: !!document.getElementById('sk'), start: !!document.getElementById('startsk') && !document.getElementById('startsk').disabled, online: navigator.onLine }));
console.log('offline page', JSON.stringify(off));
ok('the app page opens with the network off', navOk && off.title === 'MK CAD' && off.canvas);
ok('the modelling commands are usable offline', off.start === true);

// A kernel feature offline proves the OpenCascade wasm came from the cache, not the network.
await p.evaluate(() => window.__cad.load(JSON.stringify({ version: 1, features: [{ kind: 'extrude', depth: 10, sketch: [{ t: 'rect', a: { x: 0, y: 0 }, b: { x: 40, y: 30 } }] }, { kind: 'hole', depth: 0, sketch: [{ t: 'circle', c: { x: 20, y: 15 }, r: 5 }] }] })));
let ph = null;
for (let i = 0; i < 60; i++) { await w(400); ph = await p.evaluate(() => window.__cad.phys()); if (ph && ph.exact) break; }
console.log('offline kernel part', JSON.stringify(ph));
ok('the geometry kernel runs offline (exact volume of a holed plate)', !!ph && ph.exact === true && Math.abs(ph.vol - 11214.6018) < 0.01);
await p.screenshot({ path: '/downloads/offline-app.png' });

await p.setOfflineMode(false);
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
