// Coil cannot Join or Cut on this kernel, so the dialog must not offer the Boolean row and pretend.
// It has to say so, and the other dialogs must keep their Boolean row.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = process.argv[2]; let bad = 0; const ok = (n, c, extra = '') => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n, extra); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
p.on('pageerror', (e) => { console.log('PAGEERR', e.message.slice(0, 200)); bad = 1; });
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(1000);
const box = async () => p.$eval('#sk', (e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
const sc = async (wx, wy) => { const q = await box(); return [q.x + q.w / 2 + (wx - 20) * 6, q.y + q.h / 2 - (wy - 15) * 6]; };
const click = async (wx, wy) => { const [x, y] = await sc(wx, wy); await p.mouse.click(x, y); await w(150); };
const show = async (id) => p.$eval('#' + id, (e) => getComputedStyle(e).display);

await p.click('#startsk'); await p.click('#ppxy'); await w(300);
await p.click('[data-tool="rect"]'); await w(150); await click(5, 0); await click(10, 20); await w(300);
await p.$eval('#finish', (e) => e.click()); await w(900);

// Extrude keeps its Boolean row.
await p.$eval('#extrude', (e) => e.click()); await w(400);
ok('Extrude still shows the Boolean row', (await show('oprow')) !== 'none');
ok('Extrude shows no Coil note', (await show('coilnote')) === 'none');
await p.$eval('#dcancel', (e) => e && e.click()); await w(300);

// Revolve keeps it too.
await p.$eval('#revolve', (e) => e.click()); await w(400);
ok('Revolve shows the Boolean row', (await show('oprow')) !== 'none');
await p.$eval('#dcancel', (e) => e && e.click()); await w(300);

// Coil hides it and explains why, instead of letting a Cut click be silently ignored.
await p.$eval('#coil', (e) => e.click()); await w(500);
ok('Coil hides the Boolean row', (await show('oprow')) === 'none');
const note = await p.$eval('#coilnote', (e) => ({ display: getComputedStyle(e).display, text: e.textContent }));
ok('Coil shows the honest note instead', note.display !== 'none' && /New Solid only/.test(note.text) && /not built yet/.test(note.text), JSON.stringify(note).slice(0, 200));
await p.$eval('#dcancel', (e) => e && e.click()); await w(300);
// Sweep takes its direction from the path, so it must not offer Direction buttons that do nothing.
await p.$eval('#sweep', (e) => e.click()); await w(400);
ok('Sweep hides the Direction row', (await show('dirrow')) === 'none');
await p.$eval('#dcancel', (e) => e && e.click()); await w(300);
await p.$eval('#extrude', (e) => e.click()); await w(400);
ok('Extrude still shows the Direction row', (await show('dirrow')) !== 'none');
ok('the Boolean row comes back when the dialog returns to Extrude', (await show('oprow')) !== 'none' && (await show('coilnote')) === 'none');
await p.screenshot({ path: '/downloads/coil-boolean.png' });
await b.close(); console.log('DONE bad=' + bad); process.exit(bad);
