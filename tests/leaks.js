// Milestone 3 checks: paint stays inside the lines, and the saved picture matches the screen.
// Usage: node leaks.js <pages|finish> <land|port>
const { chromium } = require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const [,,G,O]=process.argv, T=process.env.OUT, NEW=path.join(__dirname,'../drawing-studio');
let fail=0;const ok=(n,c,x='')=>{if(!c)fail++;console.log((c?'PASS ':'FAIL ')+n,c?'':x)};
const srv=http.createServer((q,r)=>{let f=path.join(NEW,q.url.split('?')[0]);if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'cache-control':'no-store','content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'}[path.extname(f)]||'application/json'});r.end(d)})});
(async()=>{await new Promise(r=>srv.listen(0,r));const U=`http://localhost:${srv.address().port}/`;
const b=await chromium.launch();const cx=await b.newContext({viewport:O==='port'?{width:800,height:1280}:{width:1280,height:800},serviceWorkers:'block'});
await cx.route(/fonts\./,r=>r.abort());await cx.addInitScript(()=>{try{speechSynthesis.speak=()=>{}}catch{}});
const errs=[];let p;const open=async()=>{p=await cx.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>errs.push(e.message));await p.goto(U);await p.waitForTimeout(300)};
const w=t=>p.waitForTimeout(t), askb=t=>p.click(`#askBtns button:has-text("${t}")`), asked=()=>p.isVisible('#ask');
const lesson=async(k,id)=>{await p.click(`#home [data-go=${k}]`);await p.click(`.lesson[data-id=${id}]`);await w(150)};
const box=()=>p.locator('#drawC').boundingBox();
const tap=async(x,y)=>{const q=await box();await p.mouse.click(q.x+x*q.width/1000,q.y+y*q.height/750);await w(60)};
const color=c=>p.click(`.swatch[data-color="${c}"]`), fill=async(x,y,c)=>{if(c)await color(c);await p.click('[data-tool=fill]');await tap(x,y)};
const px=(x,y,id='drawC')=>p.evaluate(([x,y,id])=>[...document.getElementById(id).getContext('2d').getImageData(Math.round(x*1.2),Math.round(y*1.2),1,1).data].join(),[x,y,id]);
const RGB={'#e63946':'230,57,70,255','#ff9f1c':'255,159,28,255','#ffd23f':'255,210,63,255','#9bd34a':'155,211,74,255','#2a9d4f':'42,157,79,255','#38c6d9':'56,198,217,255','#3a86ff':'58,134,255,255','#5e4ae3':'94,74,227,255','#a463f2':'164,99,242,255','#ff7b9c':'255,123,156,255','#8d5a3b':'141,90,59,255','#5c3a21':'92,58,33,255'};
const cols=Object.keys(RGB).slice(0,10);
// number of separate blank areas left on the page (found the way a child would: by filling them)
const blankAreas=()=>p.evaluate(()=>{const W=1200,H=900,d=document.getElementById('drawC').getContext('2d').getImageData(0,0,W,H).data,l=document.getElementById('lineC').getContext('2d').getImageData(0,0,W,H).data;
 const free=new Uint8Array(W*H);for(let i=0;i<W*H;i++)free[i]=!d[i*4+3]&&l[i*4+3]<=110?1:0;let n=0;const sizes=[];
 for(let s=0;s<W*H;s++){if(!free[s])continue;let c=0;const st=[s];free[s]=0;while(st.length){const q=st.pop();c++;const x=q%W;for(const t of[q-1,q+1,q-W,q+W]){if(t<0||t>=W*H||(t===q-1&&x===0)||(t===q+1&&x===W-1)||!free[t])continue;free[t]=0;st.push(t)}}if(c>60){n++;sizes.push(c)}}return{n,sizes}});
const saved=()=>p.evaluate(()=>new Promise(res=>{const q=indexedDB.open('doodle-studio',1);q.onsuccess=()=>{const g=q.result.transaction('art').objectStore('art').getAll();g.onsuccess=async()=>{const a=g.result.sort((x,y)=>y.id-x.id)[0];const c=document.createElement('canvas');c.width=1200;c.height=900;const x=c.getContext('2d');x.drawImage(await createImageBitmap(a.blob),0,0);window.__saved=x.getImageData(0,0,1200,900).data;q.result.close();res(g.result.length)}}}));
const spx=(x,y)=>p.evaluate(([x,y])=>{const i=(Math.round(y*1.2)*1200+Math.round(x*1.2))*4;return[...__saved.slice(i,i+3)].join()},[x,y]);
// around the sun's circle (middle 500,375, radius 130): what the pixels look like at radius r, on screen or in the saved picture
const ring=(r,where)=>p.evaluate(([r,where])=>{const W=1200,H=900;let src;if(where==='saved')src=__saved;else{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);x.drawImage(document.getElementById('guideC'),0,0);x.drawImage(document.getElementById('drawC'),0,0);src=x.getImageData(0,0,W,H).data}
 let white=0,dark=0;for(let a=0;a<360;a+=2){const X=Math.round((500+r*Math.cos(a*Math.PI/180))*1.2),Y=Math.round((375+r*Math.sin(a*Math.PI/180))*1.2),i=(Y*W+X)*4;if(src[i]>235&&src[i+1]>235&&src[i+2]>235)white++;if(src[i]<70&&src[i+1]<70&&src[i+2]<90)dark++}return{white,dark}},[r,where]);
const saveIt=async()=>{await p.click('#save');await p.waitForFunction(()=>{const e=document.getElementById('toast');return !e.hidden&&e.textContent.includes('Saved')},null,{timeout:15000});await w(300)};
const sunDone=async()=>{await lesson('learn','sun');for(let i=0;i<4;i++){await p.click('#nextStep');await w(40)}};
await open();
if(G==='pages'){
 const want={sun:3,rainbow:5,fish:10,house:14,flower:10,cat:6,butterfly:15,snail:2,rocket:11};
 for(const id of Object.keys(want)){await lesson('color',id);await fill(8,8,'#5c3a21');const r=await blankAreas();ok(`${id}: corner fill leaves ${want[id]} areas to color`,r.n===want[id],JSON.stringify(r));ok(`${id}: sky is painted`,(await px(8,8))===RGB['#5c3a21']);await p.click('#leave');await askb('No thanks');await p.click('#picker [data-home]')}
 // the three repaired pages: every neighbour takes its own color
 const pages={cat:[[368,205],[632,205],[500,330],[418,385],[582,385]],rainbow:[[500,283],[500,328],[500,373],[300,530],[700,530]],fish:[[350,420],[470,375],[550,375],[606,375],[478,262],[720,375]]};
 for(const [id,pts] of Object.entries(pages)){await lesson('color',id);await fill(8,8,'#5c3a21');for(let i=0;i<pts.length;i++)ok(`${id}: area ${i+1} is still blank after the sky`,(await px(...pts[i]))==='0,0,0,0');
  for(let i=0;i<pts.length;i++)await fill(...pts[i],cols[i]);let good=true,got=[];for(let i=0;i<pts.length;i++){const v=await px(...pts[i]);got.push(v);if(v!==RGB[cols[i]])good=false}ok(`${id}: each area keeps its own color`,good&&(await px(8,8))===RGB['#5c3a21'],got.join(' | '));
  await p.click('#undo');ok(`${id}: undo takes back the last color`,(await px(...pts[pts.length-1]))==='0,0,0,0');await p.screenshot({path:`${T}/${O}-${id}.png`});await p.click('#leave');await askb('No thanks');await p.click('#picker [data-home]')}
}
if(G==='finish'){
 // skip the tracing on Sunny Sun, then paint
 await lesson('learn','sun');await fill(500,300,'#3a86ff');ok('first step: no question yet',!await asked());await p.click('#undo');
 for(let i=0;i<4;i++){await p.click('#nextStep');await w(40)}
 await fill(500,300,'#3a86ff');ok('first paint asks how it should look',await asked()&&(await p.textContent('#askTitle'))==='How should it look?'&&await p.isVisible('#askImg'));await p.screenshot({path:`${T}/${O}-ask.png`});await askb('Use outlines');await w(150);
 ok('the paint she tapped goes in, inside the outline',(await px(500,300))===RGB['#3a86ff']&&(await px(30,30))==='0,0,0,0');
 await fill(30,30,'#ffd23f');ok('second paint asks nothing',!await asked()&&(await px(30,30))===RGB['#ffd23f']&&(await px(500,300))===RGB['#3a86ff']);
 let on=await ring(130,'screen'),inn=await ring(123,'screen'),out=await ring(137,'screen');ok('screen: whole outline, no white seam',on.dark===180&&inn.white===0&&out.white===0,JSON.stringify([on,inn,out]));
 await p.click('#undo');ok('undo takes the sky back',(await px(30,30))==='0,0,0,0'&&(await px(500,300))===RGB['#3a86ff']);await fill(30,30,'#ffd23f');await p.screenshot({path:`${T}/${O}-outlines.png`});
 await saveIt();await saved();on=await ring(130,'saved');inn=await ring(123,'saved');out=await ring(137,'saved');ok('saved: whole outline, no white seam',on.dark===180&&inn.white===0&&out.white===0,JSON.stringify([on,inn,out]));ok('saved: colors as on screen',(await spx(500,300))==='58,134,255'&&(await spx(30,30))==='255,210,63');
 // changing the look later shows it first and can be cancelled
 await p.click('#guideToggle');ok('eye asks before taking outlines away',await asked()&&(await p.textContent('#askTitle'))==='Change the look?'&&await p.isVisible('#askImg'));await p.screenshot({path:`${T}/${O}-change.png`});await askb('Keep it like now');on=await ring(130,'screen');ok('cancel keeps the outlines',on.dark===180);
 await p.click('#leave');await w(200);ok('nothing changed, so leaving asks nothing',!await asked());
 await p.click('.lesson[data-id=sun]');await w(150);
 // her own line crosses the outline and stays on top; closing and reopening keeps the look
 for(let i=0;i<4;i++){await p.click('#nextStep');await w(40)}await color('#e63946');await p.click('[data-tool=pencil]');{const q=await box();const m=(x,y)=>[q.x+x*q.width/1000,q.y+y*q.height/750];await p.mouse.move(...m(500,215));await p.mouse.down();await p.mouse.move(...m(500,245),{steps:6});await p.mouse.move(...m(500,275),{steps:6});await p.mouse.up()}
 await fill(500,330,'#9bd34a');await askb('Use outlines');await w(1500);const face=await px(500,330);await p.close();
 await open();ok('unfinished picture offered',await asked());await p.screenshot({path:`${T}/${O}-draft.png`});await askb('Keep going');await w(500);on=await ring(130,'screen');ok('resumed with outlines',on.dark>=170&&(await px(500,330))===face,JSON.stringify(on));
 await fill(700,100,'#38c6d9');ok('resumed: outlines hold paint, no new question',!await asked()&&(await px(700,100))===RGB['#38c6d9']&&(await px(500,330))===face);
 await saveIt();await saved();ok('saved: her line lies on top of the outline',(await spx(500,245))==='230,57,70');
 await p.click('#guideToggle');await askb('My lines only');await w(200);on=await ring(130,'screen');ok('switched: outlines gone from the screen',on.dark<10,JSON.stringify(on));await p.click('#leave');await w(200);ok('switching counts as a change',await asked());await askb('Save it');await p.waitForFunction(()=>!document.getElementById('toast').hidden,null,{timeout:15000});await w(300);await saved();on=await ring(130,'saved');ok('saved after switching: no outlines',on.dark<10,JSON.stringify(on));
 // saving partway, then moving a step, changes which outlines are in the picture: that must not be lost
 await p.click('.lesson[data-id=sun]');await w(150);await p.click('#nextStep');await p.click('#nextStep');await fill(500,300,'#ff9f1c');await askb('Use outlines');await w(150);await saveIt();
 await p.click('#leave');await w(200);ok('saved partway: leaving asks nothing',!await asked());await p.click('.lesson[data-id=sun]');await w(150);
 await p.click('#nextStep');await p.click('#nextStep');await fill(500,300,'#ff9f1c');await askb('Use outlines');await w(150);await saveIt();await p.click('#nextStep');await w(100);await p.click('#leave');await w(200);ok('a step later the picture has more outlines: leaving offers to keep it',await asked()&&(await p.textContent('#askTitle'))==='Keep your picture?');await askb('No thanks');
 await p.click('.lesson[data-id=sun]');await w(150);await p.click('#nextStep');await p.click('#nextStep');await fill(500,300,'#ff9f1c');await askb('Use outlines');await w(150);await saveIt();await p.click('#nextStep');await w(1400);await p.close();await open();ok('and it is kept if the app closes',await asked());await askb('Keep going');await w(400);ok('on the later step',(await p.textContent('#stepText')).startsWith('Give it a big smile'));await p.click('#leave');await askb('No thanks');await w(200);
 // choosing outlines is itself a change, even when the tap lands on a line and paints nothing
 await p.click('.lesson[data-id=sun]');await w(150);for(let i=0;i<4;i++){await p.click('#nextStep');await w(40)}await color('#e63946');await p.click('[data-tool=pencil]');{const q=await box();const m=(x,y)=>[q.x+x*q.width/1000,q.y+y*q.height/750];await p.mouse.move(...m(100,100));await p.mouse.down();await p.mouse.move(...m(160,130),{steps:5});await p.mouse.up()}await saveIt();
 await fill(500,245,'#3a86ff');await askb('Use outlines');await w(200);ok('tap on a line paints nothing',(await px(500,300))==='0,0,0,0');await p.click('#leave');await w(200);ok('but the chosen outlines count as a change',await asked()&&(await p.textContent('#askTitle'))==='Keep your picture?');await askb('No thanks');
 // outlines with no ink of her own are still a picture to keep
 await p.click('.lesson[data-id=sun]');await w(150);for(let i=0;i<4;i++){await p.click('#nextStep');await w(40)}await fill(500,300,'#3a86ff');await askb('Use outlines');await w(150);await p.click('#undo');await w(1400);await p.close();
 await open();ok('outlines alone are offered back after closing',await asked());await askb('Keep going');await w(400);on=await ring(130,'screen');ok('with the outlines and the finished step',on.dark===180&&(await p.textContent('#stepText')).startsWith('You did it'),JSON.stringify(on));await p.click('#leave');await askb('No thanks');await w(200);
 // "My lines only" from the start
 await p.click('.lesson[data-id=sun]');await w(150);for(let i=0;i<4;i++){await p.click('#nextStep');await w(40)}await fill(500,300,'#a463f2');await askb('My lines only');await w(150);
 ok('my lines only: nothing invisible holds the paint',(await px(500,300))===RGB['#a463f2']&&(await px(30,30))===RGB['#a463f2']);ok('my lines only: the screen shows no example',await p.evaluate(()=>{const d=document.getElementById('guideC').getContext('2d').getImageData(0,0,1200,900).data;for(let i=3;i<d.length;i+=4)if(d[i])return false;return true}));
 await saveIt();const n=await saved();ok('saved: plain color, as on screen',(await spx(500,245))==='164,99,242'&&n===8,(await spx(500,245))+' n='+n);
 await p.click('#leave');await p.click('#picker [data-home]');await p.click('[data-go=gallery]');await w(250);await p.locator('.artbtn').nth(7).click();await p.click('#viewEdit');await w(400);ok('outlined picture reopens',await p.evaluate(()=>{const d=document.getElementById('drawC').getContext('2d').getImageData(0,0,1200,900).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n})===1080000);
}
ok('no console errors',!errs.length,errs.join('|'));await b.close();srv.close();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})().catch(e=>{console.log('CRASH',e.message.slice(0,400));process.exit(1)});
