// The app on a phone screen, upright and sideways. Usage: node phone.js <width> <height>
const { chromium } = require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const [,,Wd,Ht]=process.argv, T=process.env.OUT, NEW=path.join(__dirname,'../drawing-studio'), tag=Wd+'x'+Ht;
let fail=0;const ok=(n,c,x='')=>{if(!c)fail++;console.log((c?'PASS ':'FAIL ')+n,c?'':x)};
const srv=http.createServer((q,r)=>{let f=path.join(NEW,q.url.split('?')[0]);if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'cache-control':'no-store','content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'}[path.extname(f)]||'application/json'});r.end(d)})});
(async()=>{await new Promise(r=>srv.listen(0,r));const U=`http://localhost:${srv.address().port}/`;
const b=await chromium.launch();const cx=await b.newContext({viewport:{width:+Wd,height:+Ht},deviceScaleFactor:2,hasTouch:true,isMobile:true,serviceWorkers:'block'});
await cx.route(/fonts\./,r=>r.abort());await cx.addInitScript(()=>{try{speechSynthesis.speak=()=>{}}catch{}});
const errs=[];const p=await cx.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>errs.push(e.message));await p.goto(U);await p.waitForTimeout(300);
const w=t=>p.waitForTimeout(t), shot=n=>p.screenshot({path:`${T}/phone-${tag}-${n}.png`});
// every control that is showing must be whole, inside the screen (or inside a strip that scrolls), big enough to tap, and not under another
const look=(scope)=>p.evaluate(scope=>{const out={cut:[],tiny:[],covered:[],sideways:document.documentElement.scrollWidth>innerWidth+1};
 const scrolls=e=>{for(let a=e.parentElement;a&&a!==document.body;a=a.parentElement){const s=getComputedStyle(a);if(/auto|scroll/.test(s.overflowX+s.overflowY)&&(a.scrollHeight>a.clientHeight+1||a.scrollWidth>a.clientWidth+1))return true}return false};
 for(const e of document.querySelectorAll(scope+' button, '+scope+' .swatch, '+scope+' #stepText, '+scope+' h2, '+scope+' h3')){if(!e.offsetWidth||e.disabled)continue;const r=e.getBoundingClientRect(),name=(e.id||e.dataset.tool||e.dataset.route||e.dataset.go||e.className||e.tagName).toString().slice(0,18);
  const off=r.right>innerWidth+1||r.bottom>innerHeight+1||r.left<-1||r.top<-1;if(off&&!scrolls(e)){out.cut.push(name);continue}if(off)continue;
  if(e.matches('button,.swatch')&&(r.width<30||r.height<30))out.tiny.push(name+' '+Math.round(r.width)+'x'+Math.round(r.height));
  if(e.matches('button,.swatch')){const t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(t&&t!==e&&!e.contains(t)&&!t.contains(e))out.covered.push(name+' under '+(t.id||t.className||t.tagName).toString().slice(0,14))}}
 return out},scope);
const fine=async(name,scope)=>{const r=await look(scope);ok(name+': nothing cut off, covered or too small, and no sideways scrolling',!r.cut.length&&!r.tiny.length&&!r.covered.length&&!r.sideways,JSON.stringify(r))};
const paperShare=async()=>{const q=await p.locator('#paper').boundingBox();return{q,share:q.width*q.height/(+Wd*+Ht),fit:q.x>=0&&q.y>=0&&q.x+q.width<=+Wd+1&&q.y+q.height<=+Ht+1,ratio:q.width/q.height}};
await fine('home','#home');await shot('home');
await p.click('#home [data-go=learn]');await w(200);await fine('lessons','#picker');
await p.click('.lesson[data-id=butterfly]');await w(200);await fine('how to draw it','#routes');await shot('routes');
await p.click('#routes [data-route=try]');await w(400);await fine('Let me try','#studio');await shot('try');
let ps=await paperShare();ok('the paper is whole, 4 by 3, and uses a fair share of the screen',ps.fit&&Math.abs(ps.ratio-4/3)<0.02&&ps.share>0.25,JSON.stringify(ps));
ok('the words are readable',await p.evaluate(()=>parseFloat(getComputedStyle(document.getElementById('stepText')).fontSize)>=14));
ok('words and buttons in the step bar do not overlap',await p.evaluate(()=>{const a=document.getElementById('stepText').getBoundingClientRect();return[...document.querySelectorAll('#stepsBar button')].filter(e=>e.offsetWidth).every(e=>{const r=e.getBoundingClientRect();return r.left>=a.right-1||r.right<=a.left+1||r.top>=a.bottom-1||r.bottom<=a.top+1})}));
// the line appears under the finger, at the paper's corners too
{const q=ps.q,pts=[[0.1,0.1],[0.9,0.1],[0.9,0.9],[0.1,0.9],[0.5,0.5]];let good=true,why='';await p.click('.swatch[data-color="#2b2840"]');await p.click('[data-size="28"]');
 for(const [fx,fy] of pts){const x=q.x+q.width*fx,y=q.y+q.height*fy;await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+1,y);await p.mouse.up();const hit=await p.evaluate(([fx,fy])=>{const c=document.getElementById('drawC'),d=c.getContext('2d').getImageData(Math.round(fx*1200)-2,Math.round(fy*900)-2,5,5).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>200)n++;return n},[fx,fy]);if(hit<20){good=false;why+=`${fx},${fy}:${hit} `}}
 ok('a line lands exactly under the finger, corners included',good,why)}
await p.click('#nextStep');await p.click('#nextStep');await p.click('#nextStep');await w(200);ok('the question dialog fits',!(await look('#ask')).cut.length&&await p.isVisible('#ask'));await shot('ask');await p.click('#askBtns button:has-text("Skip")');
for(let i=0;i<3;i++)await p.click('#nextStep');await w(300);await fine('Let me try, finished','#studio');
await p.click('#save');await p.waitForSelector('#ask:not([hidden])',{timeout:15000});await fine('saved dialog','#ask');await p.click('#askBtns button:has-text("Not now")');
await p.click('#leave');await w(200);await p.click('.lesson[data-id=sun]');await w(300);await fine('guided lesson','#studio');await shot('guided');
for(let i=0;i<4;i++)await p.click('#nextStep');{const q=await p.locator('#drawC').boundingBox();await p.click('[data-tool=fill]');await p.mouse.click(q.x+q.width*.5,q.y+q.height*.4)}await w(300);await fine('outlines dialog with its picture','#ask');await shot('outlines-ask');await p.click('#askBtns button:has-text("Use outlines")');await w(200);
await p.click('#leave');await p.click('#askBtns button:has-text("No thanks")');await p.click('#picker [data-home]');
await p.click('#home [data-go=color]');await p.click('.lesson[data-id=cat]');await w(300);await fine('coloring','#studio');await shot('coloring');await p.click('#leave');await p.click('#picker [data-home]');
await p.click('#home [data-go=free]');await w(300);await fine('free draw','#studio');ps=await paperShare();ok('free draw: the paper is whole and 4 by 3',ps.fit&&Math.abs(ps.ratio-4/3)<0.02,JSON.stringify(ps));
// turning the phone: the same page re-fits
await p.setViewportSize({width:+Ht,height:+Wd});await w(400);await fine('after turning the phone','#studio');ps=await p.evaluate(()=>{const q=document.getElementById('paper').getBoundingClientRect();return{fit:q.left>=0&&q.top>=0&&q.right<=innerWidth+1&&q.bottom<=innerHeight+1,ratio:q.width/q.height}});ok('after turning: the paper is whole and 4 by 3',ps.fit&&Math.abs(ps.ratio-4/3)<0.02,JSON.stringify(ps));await shot('turned');
await p.setViewportSize({width:+Wd,height:+Ht});await w(300);await p.click('#leave');await w(200);
await p.click('#home [data-go=gallery]');await w(300);await fine('my pictures','#gallery');await p.click('.artbtn');await w(300);ok('a saved picture opens and its buttons fit',!(await look('.overlay:not([hidden])')).cut.length);await shot('view');
ok('no page errors',!errs.length,errs.join('|'));await b.close();srv.close();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})().catch(e=>{console.log('CRASH',e.message.slice(0,400));process.exit(1)});
