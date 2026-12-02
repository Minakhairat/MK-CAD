import puppeteer from 'puppeteer-core'; import fs from 'node:fs';
const out=[];const log=(...a)=>{const t=a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ');out.push(t);console.log(t)};
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const url=process.argv[2];let fails=0;const ok=(name,c)=>{if(!c){fails++;log('ASSERT FAIL',name)}else log('ASSERT OK',name)};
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

let p=await mk();let a=api(p);
await p.click('#startsk');await p.click('#ppxy');await w(300);
const ext=async(d,op)=>{await p.$eval('#finish',e=>e.click());await w(800);const e1=await p.$$eval('button',bs=>bs.filter(x=>/Extrude/.test(x.textContent)).map(x=>x.id));await p.$eval('#'+e1[0],e=>e.click());await w(400);await p.$eval('#depth',(e,v)=>e.value=v,String(d));if(op)await p.$eval(`[data-op="${op}"]`,e=>e.click());await p.$eval('#dok',e=>e.click());await w(3500);};
const ent=()=>p.evaluate(()=>JSON.stringify(window.__cad.sketchNow().map(e=>e.pts?e.pts.map(q=>[+q.x.toFixed(3),+q.y.toFixed(3)]):e.t)));
const line=async(x1,y1,x2,y2)=>{await a.tool('line');await a.click(x1,y1);await a.click(x2,y2);await p.keyboard.press('Escape');await w(150)};
const circ=()=>p.evaluate(()=>JSON.stringify(window.__cad.sketchNow().map(e=>e.t==='circle'?['c',e.c.x,e.c.y,e.r]:e.t==='line'?['l',e.a.x,e.a.y,e.b.x,e.b.y]:[e.t])));
const fill=async(m)=>{for(const[k,v]of Object.entries(m)){await p.$eval('#'+k,(e,v)=>{e.value=v},String(v))}};
const setField=async(label,idx,val)=>{await p.evaluate((label,idx,val)=>{const ins=[...document.querySelectorAll('label')].filter(l=>l.firstChild&&l.firstChild.textContent===label).map(l=>l.querySelector('input'));const i=ins[idx];i.value=String(val);i.dispatchEvent(new Event('change'))},label,idx,val);await w(400)};
const S=()=>p.evaluate(()=>JSON.stringify(window.__cad.sketchNow().map(e=>e.t==='line'?['l',e.a.x,e.a.y,e.b.x,e.b.y]:e.t==='circle'?['c',+e.c.x.toFixed(4),+e.c.y.toFixed(4),+e.r.toFixed(4)]:[e.t])));
const D=async()=>{await w(1500);return p.evaluate(()=>JSON.stringify(window.__cad.dofMarks()))};


const typ=async(v)=>{await p.$eval('#dimin',(e,v)=>{e.value=v},String(v));await p.focus('#dimin');await p.keyboard.press('Enter');await w(300)};
const corner=async(x2,y2)=>{await a.tool('line');await a.click(0,0);await a.click(40,0);await p.keyboard.press('Escape');await a.tool('line');await a.click(0,0);await a.click(x2,y2);await p.keyboard.press('Escape');await w(150)};
const fresh=async(close)=>{if(close)await p.close();p=await mk();a=api(p);await p.click('#startsk');await p.click('#ppxy');await w(300)};
const square=async()=>{for(const [x1,y1,x2,y2] of [[0,0,40,0],[40,0,40,40],[40,40,0,40],[0,40,0,0]]){await a.tool('line');await a.click(x1,y1);await a.click(x2,y2);await p.keyboard.press('Escape');await w(150)}};
const corners=[[0,0],[40,0],[40,40],[0,40]];
await p.close();p=await mk();a=api(p);await p.click('#startsk');await p.click('#ppxy');await w(300);
const prm=async()=>{await p.click('#prmbtn');await w(300)};
const panel=()=>p.evaluate(()=>[...document.querySelectorAll('#prmbox input')].map(i=>i.value).join('|')+' // '+[...document.querySelectorAll('#prmbox span')].map(x=>x.textContent).join(',')+' // '+(document.querySelector('#prmbox div[style*="color"]')?.textContent||''));
const setIn=async(idx,v)=>{await p.evaluate((idx,v)=>{const i=[...document.querySelectorAll('#prmbox input')][idx];i.value=v;i.dispatchEvent(new Event('change',{bubbles:true}))},idx,v);await w(500)};
const addP=async()=>{await p.evaluate(()=>[...document.querySelectorAll('#prmbox button')].filter(b=>b.textContent==='Add parameter')[0].click());await w(400)};
const lens=()=>p.evaluate(()=>JSON.stringify(window.__cad.sketchNow().filter(e=>e.t==='line').map(e=>+Math.hypot(e.b.x-e.a.x,e.b.y-e.a.y).toFixed(4))));
const area=()=>p.evaluate(()=>{const L=window.__cad.sketchNow().filter(e=>e.t==='line');let s=0;for(const e of L)s+=e.a.x*e.b.y-e.b.x*e.a.y;return Math.abs(s/2)});
const dimLine=async(wx,wy,e)=>{await a.tool('dim');await a.click(wx,wy);await typ(e)};
const dia=()=>p.evaluate(()=>JSON.stringify(window.__cad.sketchNow().filter(e=>e.t==='circle').map(e=>+(e.r*2).toFixed(4))));
const S2=()=>p.evaluate(()=>JSON.stringify(window.__cad.sketchNow().map(e=>[e.a.x,e.a.y,e.b.x,e.b.y].map(v=>+v.toFixed(3)))));
await square();
await dimLine(20,0,'40');
await a.tool('cver');await a.click(0,20);await w(400);
await dimLine(0,20,'30');await w(1500);
{const m=await a.msg();const S=JSON.parse(await S2());const L=await lens();
 ok('left=30 on a square with bottom=40 and left vertical is accepted: '+m,/Dimension set/.test(m));
 const ls=JSON.parse(L);ok('bottom still 40 and left still 30 (lengths '+L+')',Math.abs(ls[0]-40)<1e-3&&Math.abs(ls[3]-30)<1e-3);
 let closed=true;for(let i=0;i<4;i++){const e=S[i],n=S[(i+1)%4];if(Math.hypot(e[2]-n[0],e[3]-n[1])>1e-6)closed=false}
 ok('the four corners still coincide: the profile is closed',closed);
 const lf=S[3];ok('the left line is still vertical',Math.abs(lf[0]-lf[2])<1e-6);}
// editing the same edge replaces its value (not a contradiction)
{const B=JSON.parse(await S2())[0];await dimLine((B[0]+B[2])/2,(B[1]+B[3])/2,'50');}await w(1500);ok('a second value on the same edge replaces the first: bottom is now 50 and left still 30',(await lens()).startsWith('[50')&&JSON.parse(await lens())[3]===30);
// a truly contradictory pair: Equal on bottom and left, bottom=40, then left=30 must be refused and change nothing
await fresh(true);await square();await a.tool('ceq');await a.click(20,0);await a.click(0,20);await w(1200);console.log('equal',await a.msg());
await dimLine(20,0,'40');await w(1200);const gA=await S2();console.log('after bottom 40',await a.msg(),await lens());
const Lf=JSON.parse(gA)[3];await dimLine((Lf[0]+Lf[2])/2,(Lf[1]+Lf[3])/2,'30');await w(1500);{const m=await a.msg();console.log('contradiction',m,await lens());ok('bottom=left (Equal) with bottom=40 then left=30 is refused: '+m.slice(0,110),/refused|conflict|contradict|cannot/i.test(m)&&(await S2())===gA);}
await b.close();process.exit(fails?1:0);
