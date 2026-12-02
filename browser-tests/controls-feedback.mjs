// Controls that used to give no feedback: Undo with nothing to undo, and Save.
import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const url = process.argv[2]; let bad = 0; const ok = (n, c) => { console.log(c ? 'ASSERT OK' : 'ASSERT FAIL', n); if (!c) bad = 1; };
const w = (t = 300) => new Promise((r) => setTimeout(r, t));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage(); const DL = '/tmp/cf-dl'; fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
const cdp = await p.createCDPSession(); await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(url, { waitUntil: 'networkidle0' }); await p.evaluate(() => localStorage.clear()); await p.goto(url, { waitUntil: 'networkidle0' }); await w(600);
const msg = () => p.$eval('#msg', (e) => e.textContent);
await p.evaluate(() => document.getElementById('undo').click()); await w(400);
ok('Undo on an empty model says nothing to undo', /Nothing to undo/.test(await msg()));
await p.evaluate(() => document.getElementById('save').click()); await w(1200);
ok('Save downloads part.cadlite.json', fs.readdirSync(DL).includes('part.cadlite.json'));
ok('Save says what it did', /Saved part\.cadlite\.json/.test(await msg()));
ok('no page errors', errs.length === 0);
await b.close(); process.exit(bad);
