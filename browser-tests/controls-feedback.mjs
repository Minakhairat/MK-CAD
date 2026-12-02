// Controls that used to give no feedback: Undo with nothing to undo, and Save.
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage(); const DL = '/tmp/cf-dl'; fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const cdp = await p.createCDPSession(); await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }); await w(1200);
const msg = () => p.$eval('#msg', (e) => e.textContent);
await p.evaluate(() => document.getElementById('undo').click()); await w(400);
ok('Undo on an empty model says nothing to undo', /Nothing to undo/.test(await msg()));
await p.evaluate(() => document.getElementById('save').click()); await w(1200);
ok('Save downloads part.cadlite.json', fs.readdirSync(DL).includes('part.cadlite.json'));
ok('Save says what it did', /Saved part\.cadlite\.json/.test(await msg()));
// Edit, Suppress and Delete Feature stay disabled until a feature is selected; Delete used to leave a stale message.
const msg2 = () => p2.$eval('#msg', (e) => e.textContent);
const seed = JSON.stringify({ version: 1, features: [{ kind: 'extrude', depth: 20, sketch: [{ t: 'rect', a: { x: 0, y: 0 }, b: { x: 40, y: 30 } }] }], sketch: [] });
const p2 = await b.newPage(); await p2.setViewport({ width: 1400, height: 900 }); await p2.evaluateOnNewDocument((v) => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('cadlite', v); } }, seed);
await p2.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }); await w(1200);
for (const id of ['editft', 'supft', 'delft']) ok(id + ' is disabled until a feature is selected', await p2.evaluate((i) => document.getElementById(i).disabled, id));
const row = await p2.evaluateHandle(() => [...document.querySelectorAll('#tree .node')].find((e) => /^Extrusion1/.test(e.title)));
await row.asElement().click(); await w(400);
await p2.evaluate(() => document.getElementById('delft').click()); await w(1500);
ok('Delete Feature removes the feature and says so', /Deleted feature 1/.test(await msg2()) && JSON.parse(await p2.evaluate(() => window.__cad.serialize())).features.length === 0);
ok('no page errors', errs.length === 0);
await b.close(); process.exit(bad);
