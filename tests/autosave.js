// Pull request #1 checks (needs the auto-save code). Usage: node autosave.js <free|learn|color|blank> <port>
const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const S=process.env.OUT, OLD=process.env.OLD, NEW=path.join(__dirname,'../drawing-studio');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];let f=u.startsWith('/old/')?path.join(OLD,u.slice(5)):path.join(NEW,u.replace(/^\/new\//,''));if(u.endsWith('/'))f=path.join(f,'index.html');fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'}[path.extname(f)]||'application/json'});r.end(d)})}).listen(+process.argv[3]);
let fail=0; const ok=(n,c,x='')=>{console.log((c?'PASS ':'FAIL ')+n,x);if(!c)fail++};
const G=process.argv[2];
(async()=>{
 const b=await chromium.launch(); const cx=await b.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
 await cx.route(/fonts\./,r=>r.abort());
 const errs=[]; let p;
 const open=async(v='new')=>{p=await cx.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>errs.push(e.message));await p.goto('http://localhost:'+process.argv[3]+'/'+v+'/');await p.waitForTimeout(500)};
 const pt=async(x,y)=>{const q=await p.locator('#paper').boundingBox();return[q.x+x*q.width/1000,q.y+y*q.height/750]};
 const stroke=async(y=300)=>{await p.mouse.move(...await pt(200,y));await p.mouse.down();await p.mouse.move(...await pt(400,y+40),{steps:8});await p.mouse.move(...await pt(700,y),{steps:8});await p.mouse.up()};
 const sum=()=>p.evaluate(()=>{const d=document.getElementById('drawC').getContext('2d').getImageData(0,0,1200,900).data;let h=0;for(let i=0;i<d.length;i++)h=(h*31+d[i])|0;return h});
 const asked=()=>p.isVisible('#ask'); const btn=t=>p.click(`#askBtns button:has-text("${t}")`);
 const count=async()=>{await p.click('[data-go=gallery]');await p.waitForTimeout(250);const n=await p.locator('.artbtn').count();await p.click('#gallery [data-home]');return n};
 if(G==='free'){
 await open('old');await p.click('[data-go=free]');await stroke();await p.click('#save');await p.waitForTimeout(500);await p.close();
 await open(); ok('no question when nothing unfinished',!await asked()); ok('old-version picture still there',await count()===1);
 await p.click('[data-go=gallery]');await p.waitForTimeout(200);await p.click('.artbtn');await p.click('#viewEdit');await p.waitForTimeout(300);ok('old-version picture opens',(await sum())!==0);
 await p.close();await open();ok('opening without drawing leaves no draft',!await asked());
 // free
 await p.click('[data-go=free]');await stroke();await p.waitForTimeout(1300);let h=await sum();await p.close();
 await open();ok('free: asked after close',await asked());await p.screenshot({path:S+'/draft-ask.png'});await btn('Keep going');await p.waitForTimeout(400);ok('free: identical pixels',h===await sum());
 await p.close();await open();ok('still kept if closed again',await asked());await btn('Keep going');await p.waitForTimeout(300);
 await p.click('#leave');ok('leaving asks to save',await asked());await btn('No thanks');await p.waitForTimeout(400);await p.close();await open();ok('discarded stays discarded',!await asked());
 // discard while a write is due
 await p.click('[data-go=free]');await stroke();await p.waitForTimeout(690);await p.click('#leave');await btn('No thanks');await p.waitForTimeout(1200);await p.close();await open();ok('discard beats a pending write',!await asked());
 // quick close through tab hide
 await p.click('[data-go=free]');await stroke();await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});await p.waitForTimeout(250);await p.close();await open();ok('kept when app hidden straight after drawing',await asked());
 await btn('Put it in');await p.waitForTimeout(600);ok('put in gallery',await count()===2);await p.close();await open();ok('not asked again after that',!await asked());
 ok('gallery total',await count()===2);
 } if(G==='learn'){ await open();
 await p.click('[data-go=learn]');await p.click('.lesson[data-id=cat]');await p.waitForTimeout(200);await stroke();await p.click('#nextStep');await p.click('#nextStep');await p.waitForTimeout(1300);await p.close();
 await open();await btn('Keep going');await p.waitForTimeout(300);ok('learn: same step',(await p.textContent('#stepText'))==='Draw two big eyes.',await p.textContent('#stepText'));
 for(let i=0;i<3;i++)await p.click('#nextStep');await p.waitForTimeout(1300);await p.close();await open();await btn('Keep going');await p.waitForTimeout(300);ok('learn: finished state',(await p.textContent('#stepText')).startsWith('You did it'));
 await p.click('#leave');await btn('Save it');await p.waitForTimeout(600);ok('learn: back to lessons',(await p.textContent('#pickerTitle'))==='Learn to Draw');await p.close();await open();ok('saved leaves no draft',!await asked());
 } if(G==='color'){ await open();
 await p.click('[data-go=color]');await p.click('.lesson[data-id=fish]');await p.waitForTimeout(200);await p.mouse.click(...await pt(50,50));await p.waitForTimeout(300);await p.waitForTimeout(500);h=await sum();await p.close();await open();ok('color: asked',await asked());await p.screenshot({path:S+'/draft-color.png'});await btn('Keep going');await p.waitForTimeout(400);ok('color: identical',h===await sum()&&(await p.textContent('#studioTitle'))==='Little Fish');
 await p.click('#save');await p.waitForTimeout(600);await p.close();await open();ok('save clears draft',!await asked());
 } if(G==='blank'){ await open();
 await p.click('[data-go=free]');await stroke();await p.waitForTimeout(1000);await p.click('#undo');await p.waitForTimeout(1200);await p.close();await open();ok('blank page not offered',!await asked());
 }
 ok('no page errors',!errs.length,errs.join('|'));
 await b.close();srv.close();console.log(fail?fail+' FAILED':'ALL PASS');
})().catch(e=>{console.log('CRASH',e.message);process.exit(1)});
