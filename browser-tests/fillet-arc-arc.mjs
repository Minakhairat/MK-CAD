import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const out=[];const log=(...a)=>{const t=a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ');out.push(t);console.log(t)};
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const url=process.argv[2];let bad=0;const ok=(n,c)=>{console.log(c?'ASSERT OK':'ASSERT FAIL',n);if(!c)bad=1;};
const w=(t=300)=>new Promise(r=>setTimeout(r,t));
const mk=async()=>{const p=await b.newPage();await p.setViewport({width:1280,height:800});p.on('pageerror',e=>log('PAGEERR',e.message.slice(0,200)));await p.goto(url,{waitUntil:'networkidle0'});await p.evaluate(()=>localStorage.clear());await p.goto(url,{waitUntil:'networkidle0'});await w(1000);return p};
const api=(p)=>{const o={};o.box=async()=>p.$eval('#sk',e=>{const q=e.getBoundingClientRect();return {x:q.x,y:q.y,w:q.width,h:q.height}});
o.sc=async(wx,wy)=>{const q=await o.box();return [q.x+q.w/2+(wx-20)*6,q.y+q.h/2-(wy-15)*6]};
o.tool=async(t)=>{await p.click(`[data-tool="${t}"]`);await w(150)};
o.click=async(wx,wy)=>{const [x,y]=await o.sc(wx,wy);await p.mouse.click(x,y);await w(150)};
o.msg=()=>p.$eval('#msg',e=>e.textContent);
o.S=()=>p.evaluate(()=>window.__cad.sketchNow().map(e=>{const r=v=>+v.toFixed(3);return e.t==='circle'?['circle',r(e.c.x),r(e.c.y),r(e.r)]:e.t==='rect'?['rect',r(e.a.x),r(e.a.y),r(e.b.x),r(e.b.y)]:[e.t,r(e.a.x),r(e.a.y),r(e.b.x),r(e.b.y)]}));
o.C=()=>p.evaluate(()=>JSON.stringify(window.__cad.consNow()));
o.vol=()=>p.evaluate(()=>window.__cad.volumes());
o.txt=(re)=>p.evaluate((re)=>{const m=document.body.innerText.match(new RegExp(re));return m?m[0]:null},re);
return o};
let cdpDir='/tmp/dl5';fs.mkdirSync(cdpDir,{recursive:true});
const save=async(p,name)=>{const cdp=await p.target().createCDPSession();await cdp.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:cdpDir});for(const f of fs.readdirSync(cdpDir))fs.unlinkSync(cdpDir+'/'+f);await p.click('#save');await w(1200);const f=fs.readdirSync(cdpDir)[0];fs.copyFileSync(cdpDir+'/'+f,'/tmp/'+name);return '/tmp/'+name};
const open=async(file)=>{const p=await mk();await (await p.$('#file')).uploadFile(file);await w(1800);return p};

const ext=async(d,op)=>{await p.$eval('#finish',e=>e.click());await w(800);const e1=await p.$$eval('button',bs=>bs.filter(x=>/Extrude/.test(x.textContent)).map(x=>x.id));await p.$eval('#'+e1[0],e=>e.click());await w(400);await p.$eval('#depth',(e,v)=>e.value=v,String(d));if(op)await p.$eval(`[data-op="${op}"]`,e=>e.click());await p.$eval('#dok',e=>e.click());await w(3500);};
const ent=()=>p.evaluate(()=>JSON.stringify(window.__cad.sketchNow().map(e=>e.pts?e.pts.map(q=>[+q.x.toFixed(3),+q.y.toFixed(3)]):e.t)));
const line=async(x1,y1,x2,y2)=>{await a.tool('line');await a.click(x1,y1);await a.click(x2,y2);await p.keyboard.press('Escape');await w(150)};
const circ=()=>p.evaluate(()=>JSON.stringify(window.__cad.sketchNow().map(e=>e.t==='circle'?['c',e.c.x,e.c.y,e.r]:e.t==='line'?['l',e.a.x,e.a.y,e.b.x,e.b.y]:[e.t])));
const fill=async(m)=>{for(const[k,v]of Object.entries(m)){await p.$eval('#'+k,(e,v)=>{e.value=v},String(v))}};
const setField=async(label,idx,val)=>{await p.evaluate((label,idx,val)=>{const ins=[...document.querySelectorAll('label')].filter(l=>l.firstChild&&l.firstChild.textContent===label).map(l=>l.querySelector('input'));const i=ins[idx];i.value=String(val);i.dispatchEvent(new Event('change'))},label,idx,val);await w(400)};
const S=()=>p.evaluate(()=>JSON.stringify(window.__cad.sketchNow().map(e=>e.t==='line'?['l',e.a.x,e.a.y,e.b.x,e.b.y]:e.t==='circle'?['c',+e.c.x.toFixed(4),+e.c.y.toFixed(4),+e.r.toFixed(4)]:[e.t])));
const D=async()=>{await w(1500);return p.evaluate(()=>JSON.stringify(window.__cad.dofMarks()))};




let p=await mk();let a=api(p);
await p.click('#startsk');await p.click('#ppxy');await w(300);
const arcsF=()=>p.evaluate(()=>window.__cad.sketchNow().filter(e=>e.t==='arc').map(e=>({a:e.a,b:e.b,m:e.m})));
const typ=async(v)=>{await p.$eval('#dimin',(e,v)=>{e.value=v},String(v));await p.focus('#dimin');await p.keyboard.press('Enter');await w(1200)};
const key=async(k)=>{await p.keyboard.down('Control');await p.keyboard.press(k);await p.keyboard.up('Control');await w(600)};
const c3=(a,b,m)=>{const d=2*(a.x*(m.y-b.y)+m.x*(b.y-a.y)+b.x*(a.y-m.y));const a2=a.x*a.x+a.y*a.y,m2=m.x*m.x+m.y*m.y,b2=b.x*b.x+b.y*b.y;const c={x:(a2*(m.y-b.y)+m2*(b.y-a.y)+b2*(a.y-m.y))/d,y:(a2*(b.x-m.x)+m2*(a.x-b.x)+b2*(m.x-a.x))/d};return {c,r:Math.hypot(a.x-c.x,a.y-c.y)}};
const d=(P,Q)=>Math.hypot(P.x-Q.x,P.y-Q.y);
// arc 1: (10,0) -> (0,10) via (10,10) ; arc 2 meets at (10,0): (10,0)->(20,10) via (10,10)? use (20,0)-centred
await a.tool('arc');await a.click(10,0);await a.click(0,10);await a.click(10,10);await p.keyboard.press('Escape');await w(300);
await a.tool('arc');await a.click(10,0);await a.click(20,10);await a.click(10,10);await p.keyboard.press('Escape');await w(300);
const before=JSON.stringify(await arcsF());console.log('before',before);
await a.tool('sfil');await a.click(10,0);await w(300);
const boxShown=await p.$eval('#dimbox',e=>getComputedStyle(e).display!=='none');ok('radius box appears at an arc-arc corner',boxShown);
await typ(2);console.log('msg',await a.msg());
const A=await arcsF();console.log('after',JSON.stringify(A));
ok('3 arcs after fillet',A.length===3);
const ks=A.map(q=>c3(q.a,q.b,q.m));
ok('fillet radius 2 (got '+ks[2].r.toFixed(4)+')',Math.abs(ks[2].r-2)<1e-3);
const dc1=d(ks[2].c,ks[0].c),dc2=d(ks[2].c,ks[1].c);console.log('centre distances',dc1,dc2,'radii',ks[0].r,ks[1].r);
ok('fillet tangent to arc 1 and arc 2',Math.abs(dc1-(ks[0].r+2))<1e-3||Math.abs(dc1-(ks[0].r-2))<1e-3);
ok('fillet tangent to arc 2',Math.abs(dc2-(ks[1].r+2))<1e-3||Math.abs(dc2-(ks[1].r-2))<1e-3);
const J=(x,y)=>Math.min(d(x.a,y.a),d(x.a,y.b),d(x.b,y.a),d(x.b,y.b));
ok('fillet end joins arc 1 and arc 2',J(A[2],A[0])<1e-6&&J(A[2],A[1])<1e-6);
await key('z');ok('Undo restores the two original arcs exactly',JSON.stringify(await arcsF())===before);
await key('y');ok('Redo re-applies the fillet',(await arcsF()).length===3);
// The Fillet tooltip must not claim arc-arc is missing: it works (the checks above), so the text has to say so.
const tip = await p.$eval('[data-tool="sfil"]', (e) => e.dataset.tt || e.getAttribute('title') || '');
console.log('fillet tooltip', tip.slice(0, 120));
ok('the Fillet tooltip no longer says arc-arc is not built', !/not built/i.test(tip));
ok('the Fillet tooltip names the two-arc case', /two arcs/i.test(tip));
await b.close();process.exit(bad);
