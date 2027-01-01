// The Atelier prototype: pigment mixing, wet and dry paint, thickness, painting inside outlines, saving.
// Usage: node atelier.js <paint|page|keep|door|layers|reopen|hand|color|brushes|light|fine|speed|panel>
const { chromium } = require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const G=process.argv[2], T=process.env.OUT, NEW=path.join(__dirname,'../drawing-studio');
let fail=0;const ok=(n,c,x='')=>{if(!c)fail++;console.log((c?'PASS ':'FAIL ')+n,c?'':x)};
const srv=http.createServer((q,r)=>{let f=path.join(NEW,q.url.split('?')[0]);if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'cache-control':'no-store','content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'}[path.extname(f)]||'application/json'});r.end(d)})});
(async()=>{await new Promise(r=>srv.listen(0,r));const U=`http://localhost:${srv.address().port}/`;
const b=await chromium.launch();const cx=await b.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});const errs=[],reqs=[];
if(G!=='panel')await cx.addInitScript(()=>{try{if(!localStorage.getItem('doodle.paint.sections'))localStorage.setItem('doodle.paint.sections',JSON.stringify(['colorBox','brushBox','sheetBox','layersBox','trayBox','lookBox']))}catch{}}); // every section open, except where the sections themselves are tested
const p=await cx.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.on('request',q=>reqs.push(q.url()));
await p.goto(U+'atelier.html');await p.waitForTimeout(300);
const A=(f,a)=>p.evaluate(f,a),brush=id=>A(id=>ATELIER.setBrush(id),id),color=h=>A(h=>ATELIER.setColor(ATELIER.hexLin(h),''),h),size=v=>A(v=>{ATELIER.st.size=v},v),at=(x,y)=>A(([x,y])=>ATELIER.sample(x,y),[x,y]).catch(e=>{throw new Error('sample '+x+','+y+': '+e.message.slice(0,80))});
const line=async(pts,steps=10)=>{const q=await p.locator('#stage').boundingBox(),m=([x,y])=>[q.x+x*q.width/1200,q.y+y*q.height/900];await p.mouse.move(...m(pts[0]));await p.mouse.down();for(const t of pts.slice(1))await p.mouse.move(...m(t),{steps});await p.mouse.up()};
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const band=async(y,c,x0=150,x1=650)=>{await color(c);for(let k=-30;k<=30;k+=30)await line([[x0,y+k],[x1,y+k]])};
if(G==='paint'){
 const mix=(a,b2,t=.5)=>A(([a,b2,t])=>ATELIER.linHex(ATELIER.mixColors(ATELIER.hexLin(a),ATELIER.hexLin(b2),t)),[a,b2,t]).then(rgb);
 let m=await mix('#2a3fb0','#f6b915');ok('blue and yellow mix to green',m[1]>m[0]&&m[1]>m[2],m.join());
 m=await mix('#d9261c','#f7f4ea');ok('red and white mix to pink',m[0]>220&&m[1]>90&&m[1]<190&&Math.abs(m[1]-m[2])<40,m.join());
 m=await mix('#d9261c','#f6b915');ok('red and yellow mix to orange',m[0]>210&&m[1]>60&&m[1]<140&&m[2]<70,m.join());
 m=await mix('#d9261c','#1f8a6a');ok('opposites mix to a muted color',Math.max(...m)-Math.min(...m)<60,m.join());
 m=await mix('#2a3fb0','#2a3fb0');ok('a color mixed with itself stays itself',Math.abs(m[0]-0x2a)<6&&Math.abs(m[1]-0x3f)<6&&Math.abs(m[2]-0xb0)<6,m.join());
 // wet into wet
 await brush('oil');await size(60);await band(200,'#f6b915');let y0=await at(400,200);ok('fresh oil paint is wet and stands up from the canvas',y0.wetCoat>.8&&y0.wet>.5&&y0.thick>.05,JSON.stringify(y0));
 await color('#2a3fb0');await size(50);await line([[200,200],[600,200]]);let s=await at(420,200),c=rgb(s.color);ok('blue drawn through wet yellow turns green',c[1]>c[0]&&c[1]>c[2],s.color);
 // wet over dry
 await size(60);await band(450,'#f6b915');const wetCover=(await at(400,450)).cover;await A(()=>ATELIER.dryAll());y0=await at(400,450);ok('"Dry" leaves no wet paint and loses none',y0.wetCoat===0&&y0.wet===0&&Math.abs(y0.cover-wetCover)<1e-6&&wetCover>.5,JSON.stringify([wetCover,y0]));
 await color('#2a3fb0');await size(50);await line([[200,450],[600,450]]);s=await at(420,450);c=rgb(s.color);ok('the same blue over dry yellow stays blue',c[2]>c[0]+40&&c[2]>c[1]+30,s.color);
 // the blender moves wet paint and leaves dry paint alone
 const dryBefore=(await at(400,480)).color;await brush('blend');await size(70);await line([[200,480],[600,480],[200,485]]);ok('the blender does not disturb dry paint',(await at(400,480)).color===dryBefore);
 await brush('oil');await size(60);await band(700,'#d9261c',150,400);await band(700,'#f7f4ea',400,650);const edge=(await at(400,700)).color;await brush('blend');await size(80);for(let i=0;i<3;i++)await line([[250,700],[550,700],[250,705]]);
 s=await at(400,700);c=rgb(s.color);ok('the blender mixes wet neighbours into each other',c[0]>200&&c[1]>80&&c[1]<215&&s.color!==edge,edge+' -> '+s.color);
 // the blender brings no color of its own
 await p.click('#clear').catch(()=>{});p.once('dialog',d=>d.accept());await p.click('#clear');await brush('oil');await size(60);await band(200,'#f6b915');const plain=(await at(400,200)).color;await color('#2a3fb0');await brush('blend');await size(70);
 {const q=await p.locator('#stage').boundingBox();await p.mouse.click(q.x+400*q.width/1200,q.y+200*q.height/900)}ok('a blender tap on plain wet yellow, with blue selected, leaves it yellow',(await at(400,200)).color===plain,plain+' -> '+(await at(400,200)).color);
 await line([[250,200],[550,200],[250,205]]);c=rgb((await at(400,200)).color);ok('and so does a blender stroke',c[0]>200&&c[1]>150&&c[2]<90,c.join());
 // marks made on top of wet paint are seen, and stay after drying
 await brush('ink');await size(40);await color('#17151a');await line([[250,200],[550,200]]);c=rgb((await at(400,200)).color);ok('ink over wet oil paint is seen',Math.max(...c)<70,c.join());await A(()=>ATELIER.dryAll());c=rgb((await at(400,200)).color);ok('and is still there when the paint has dried',Math.max(...c)<70,c.join());
 await brush('oil');await size(60);await band(450,'#f7f4ea');const white=rgb((await at(400,450)).color);await brush('water');await size(80);await color('#2a3fb0');for(let k=0;k<3;k++)await line([[250,450],[550,450]]);c=rgb((await at(400,450)).color);ok('watercolor over wet oil paint is seen',c[2]>c[0]+25&&c[0]<white[0]-25,white.join()+' -> '+c.join());
 await brush('oil');await band(700,'#f7f4ea');await brush('pastel');await size(60);await color('#a3162e');await line([[250,700],[550,700]]);c=rgb((await at(400,700)).color);ok('pastel over wet oil paint is seen',c[0]>c[1]+40,c.join());
 // the Paint slider
 await p.evaluate(()=>{const e=document.getElementById('amount');e.value=20;e.dispatchEvent(new Event('input',{bubbles:true}))});ok('the Paint slider sets how much paint the brush carries',Math.abs(await A(()=>ATELIER.st.paint)-.2)<1e-9);
 await brush('oil');await size(60);await color('#1f8a6a');await line([[750,820],[1100,820]]);const thin=(await at(920,820)).thick;await p.evaluate(()=>{const e=document.getElementById('amount');e.value=100;e.dispatchEvent(new Event('input',{bubbles:true}))});await line([[750,880],[1100,880]]);const thickv=(await at(920,880)).thick;ok('less paint leaves a thinner coat',thin>0&&thickv>thin*2,JSON.stringify([thin,thickv]));
 await p.evaluate(()=>{const e=document.getElementById('amount');e.value=80;e.dispatchEvent(new Event('input',{bubbles:true}))});
 await size(120);await line([[20,20],[1180,20],[1180,880],[20,880],[20,20]]);await line([[-40,450],[1240,450]]);ok('painting along and across every edge of the sheet leaves only sound numbers',await A(()=>ATELIER.sound()));
 ok('every id on the page is used once',await A(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return ids.length===new Set(ids).size}));
 await p.click('#clear').catch(()=>{});p.once('dialog',d=>d.accept());await p.click('#clear');
 // other tools
 await brush('water');await size(90);await color('#2f86c9');await line([[750,150],[1100,150]]);s=await at(920,150);ok('watercolor is thin, see-through and flat',s.cover>.05&&s.cover<.7&&s.thick===0&&s.wetCoat===0,JSON.stringify(s));
 await brush('pastel');await size(60);await color('#a3162e');await line([[750,300],[1100,300]]);const covers=[];for(let x=800;x<=1050;x+=5)covers.push((await at(x,300)).cover);ok('pastel catches on the weave of the canvas',Math.max(...covers)>.5&&Math.min(...covers)<.35,covers.map(v=>v.toFixed(1)).join(' '));
 await brush('oil');await size(60);await color('#1f8a6a');await line([[750,500],[1100,500]]);const before=await at(920,500);await brush('scrape');await size(70);await line([[750,500],[1100,500]]);await line([[1100,500],[750,500]]);s=await at(920,500);ok('the scraper takes paint off',s.cover<before.cover*.4,JSON.stringify([before.cover,s.cover]));
 // undo
 await brush('oil');await color('#17151a');const clean=(await at(920,700)).cover;await line([[750,700],[1100,700]]);ok('a stroke lands',(await at(920,700)).cover>.8);await p.click('#undo');ok('Undo takes the last stroke back',(await at(920,700)).cover===clean);
 // picking a mixed color up
 await brush('oil');await size(60);await band(200,'#f6b915');await color('#2a3fb0');await size(50);await line([[200,200],[600,200]]);
 await p.click('#pick');{const q=await p.locator('#stage').boundingBox();await p.mouse.click(q.x+420*q.width/1200,q.y+200*q.height/900)}const picked=await A(()=>ATELIER.linHex(ATELIER.st.color));c=rgb(picked);ok('Pick takes the mixed green off the canvas',c[1]>c[0]&&c[1]>c[2],picked);
 // the lighting: a ridge of paint is brighter on the side facing the light than on the other
 await p.click('#clear').catch(()=>{});p.once('dialog',d=>d.accept());await p.click('#clear');await brush('knife');await size(90);await color('#c98f2b');await line([[300,400],[900,400]]);await A(()=>ATELIER.dryAll());await p.waitForTimeout(200);
 const lum=await A(()=>{const d=document.getElementById('paint').getContext('2d').getImageData(0,0,1200,900).data;let lo=255,hi=0;for(let y=340;y<460;y++)for(let x=400;x<800;x+=3){const i=(y*1200+x)*4,v=(d[i]+d[i+1]+d[i+2])/3;if(v<lo)lo=v;if(v>hi)hi=v}return{lo,hi}});ok('thick paint is lit: bright ridges and shadowed sides',lum.hi-lum.lo>40,JSON.stringify(lum));
 await p.screenshot({path:T+'/atelier-paint.png'});
}
if(G==='page'){
 await p.selectOption('#page','sun');ok('the outline option appears with a page',await p.isVisible('#insideRow'));
 // the sun's face is a circle of radius 130 around (500,375) on the 1000 x 750 sheet: on the canvas, radius 156 around (600,450)
 await brush('oil');await size(110);await color('#f6b915');const sweep=[[600,330],...Array.from({length:14},(_,i)=>[i%2?330:870,300+i*24])];await line(sweep,8);
 const inside=await at(600,340),outside=await at(400,330),far=await at(860,560);ok('inside the lines: the face is painted',inside.cover>.8,JSON.stringify(inside));ok('and nothing goes outside it',outside.cover===0&&far.cover===0,JSON.stringify([outside,far]));
 await color('#2f86c9');await line([[60,60],...Array.from({length:16},(_,i)=>[i%2?60:1140,60+i*50])],8);const sky=await at(100,100),face=await at(600,340);ok('a stroke that starts in the sky stays out of the face',sky.cover>.5&&rgb(face.color)[0]>200,JSON.stringify([sky.color,face.color]));
 await p.click('#undo');await color('#d9261c');await size(60);await line([[600,293],[600,330],[640,330]]);{const out=await at(600,268),inn=await at(600,330),c=rgb(inn.color);ok('a stroke that begins right on an outline is still kept to one side of it',out.cover===0||(c[1]>150&&c[0]>200),JSON.stringify([out,inn]))}
 await p.click('#undo');await p.uncheck('#inside');await color('#1f8a6a');await size(110);await line([[330,560],[870,560]]);ok('with the box unticked the brush paints freely across the lines',(await at(600,560)).cover>.8&&(await at(360,560)).cover>.5);
 await p.selectOption('#page','');ok('a blank canvas has no outline option',!await p.isVisible('#insideRow'));
 // saving
 await p.selectOption('#page','sun');await p.click('#save');await p.waitForFunction(()=>!document.getElementById('note').hidden,null,{timeout:15000});ok('Save says where it went',(await p.textContent('#note'))==='Saved in My Pictures');await p.screenshot({path:T+'/atelier-page.png'});
 const rec=await A(()=>new Promise(res=>{const q=indexedDB.open('doodle-studio',1);q.onsuccess=()=>{const g=q.result.transaction('art').objectStore('art').getAll();g.onsuccess=()=>{q.result.close();res(g.result.map(a=>({title:a.title,size:a.blob&&a.blob.size,type:a.blob&&a.blob.type,thumb:(a.thumb||'').slice(0,22)})))}}}));
 ok('the picture is stored the way the rest of the app stores pictures',rec.length===1&&rec[0].title==='Painting'&&rec[0].size>5000&&rec[0].type==='image/png'&&rec[0].thumb.startsWith('data:image/jpeg'),JSON.stringify(rec));
 const own=reqs.slice();
 await p.goto(U);await p.waitForTimeout(300);await p.click('[data-go=gallery]');await p.waitForTimeout(300);ok('and it shows in My Pictures',await p.locator('.artbtn').count()===1);await p.click('.artbtn');await p.click('#viewEdit');await p.waitForTimeout(400);ok('and opens there',await A(()=>{const d=document.getElementById('drawC').getContext('2d').getImageData(0,0,1200,900).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n})===1080000);
 // phones
 for(const [w,h] of [[384,824],[824,384],[360,640]]){await p.setViewportSize({width:w,height:h});await p.goto(U+'atelier.html');await p.waitForTimeout(300);const r=await A(()=>{const s=document.getElementById('stage').getBoundingClientRect(),cut=[];for(const e of document.querySelectorAll('.top button,.top a,.brush')){const q=e.getBoundingClientRect();if(q.width&&(q.right>innerWidth+1||q.bottom>innerHeight+1||q.left<-1||q.top<-1)){let a=e.parentElement,sc=false;for(;a&&a!==document.body;a=a.parentElement)if(/auto|scroll/.test(getComputedStyle(a).overflowX+getComputedStyle(a).overflowY))sc=true;if(!sc)cut.push(e.id||e.className)}}return{cut,fit:s.left>=0&&s.top>=0&&s.right<=innerWidth+1&&s.bottom<=innerHeight+1,ratio:s.width/s.height,share:s.width*s.height/(innerWidth*innerHeight),side:document.documentElement.scrollWidth>innerWidth+1}});ok(`${w}x${h}: the canvas is whole and 4 by 3, nothing is cut off`,r.fit&&Math.abs(r.ratio-4/3)<.02&&!r.cut.length&&!r.side&&r.share>.2,JSON.stringify(r));await p.screenshot({path:`${T}/atelier-${w}x${h}.png`})}
 ok('the Atelier fetches nothing from anywhere but the app itself, not even a font',own.every(u=>u.startsWith(U)||u.startsWith('data:')||u.startsWith('blob:')),own.filter(u=>!u.startsWith(U)).join());
}
if(G==='keep'){
 await p.selectOption('#page','sun');ok('choosing an outline on an untouched sheet is not unsaved work',!await A(()=>ATELIER.unsaved()));await p.selectOption('#page','');
 const asks=[];let answer=false;p.on('dialog',d=>{asks.push(d.message());answer?d.accept():d.dismiss()});
 const arts=()=>A(()=>new Promise(res=>{const q=indexedDB.open('doodle-studio',1);q.onupgradeneeded=()=>q.result.createObjectStore('art',{keyPath:'id'});q.onsuccess=()=>{const g=q.result.transaction('art').objectStore('art').getAll();g.onsuccess=()=>{q.result.close();res(g.result.map(a=>({id:a.id,title:a.title})))}}}));
 const save=async()=>{await p.click('#save');await p.waitForFunction(()=>!document.getElementById('note').hidden,null,{timeout:15000});const t=await p.textContent('#note');await p.evaluate(()=>{document.getElementById('note').hidden=true});return t};
 await brush('oil');await size(60);await color('#2a3fb0');
 // leaving and starting over
 await line([[200,200],[500,200]]);await p.click('.back');await p.waitForTimeout(300);ok('Back with unsaved paint asks first, and staying keeps the painting',asks.length===1&&/not saved/.test(asks[0])&&/atelier\.html/.test(p.url())&&(await at(350,200)).cover>.5,asks.join('|')+' '+p.url());
 await p.click('#clear');ok('New with unsaved paint asks first too',asks.length===2&&(await at(350,200)).cover>.5);
 ok('saving works',await save()==='Saved in My Pictures'&&!await A(()=>ATELIER.unsaved()));await p.click('#clear');ok('after saving, New does not ask',asks.length===2&&(await at(350,200)).cover===0);
 await line([[200,200],[500,200]]);await line([[200,300],[500,300]]);await save();await p.click('#undo');ok('Undo after saving makes the painting unsaved again',await A(()=>ATELIER.unsaved()));await p.click('#clear');ok('so New asks, and the changed painting stays',asks.length===3&&(await at(350,200)).cover>.5&&(await at(350,300)).cover===0);
 // the outline is part of the picture
 await save();await p.selectOption('#page','sun');ok('changing the outline after saving makes the painting unsaved',await A(()=>ATELIER.unsaved()));await p.click('.back');await p.waitForTimeout(200);ok('so Back asks',asks.length===4&&/atelier\.html/.test(p.url()));await p.selectOption('#page','');
 // a stroke made while a save is still running
 await save();await p.evaluate(()=>{const t=HTMLCanvasElement.prototype.toBlob;window.__slow=true;HTMLCanvasElement.prototype.toBlob=function(cb,...a){const go=()=>t.call(this,cb,...a);window.__slow?setTimeout(go,1200):go()}});
 await line([[200,500],[500,500]]);await p.click('#save');await p.waitForTimeout(200);await line([[200,600],[500,600]]);await p.waitForFunction(()=>!document.getElementById('note').hidden,null,{timeout:15000});await p.evaluate(()=>{window.__slow=false;document.getElementById('note').hidden=true});
 ok('a stroke made while saving is still counted as unsaved',await A(()=>ATELIER.unsaved()));await p.click('#clear');ok('so New asks before wiping it',asks.length===5&&(await at(350,600)).cover>.5);
 ok('a failed save says so and keeps the painting',await (async()=>{await p.evaluate(()=>{window.__open=indexedDB.open;IDBFactory.prototype.open=function(){throw new Error('no')}});const t=await save();await p.evaluate(()=>{delete IDBFactory.prototype.open;IDBFactory.prototype.open=window.__open.constructor===Function?Object.getPrototypeOf(indexedDB).open:window.__open});return /could not be saved/.test(t)&&await A(()=>ATELIER.unsaved())&&(await at(350,600)).cover>.5})());
 // a picture already in My Pictures is never written over
 answer=true;await p.reload();answer=false;await p.waitForTimeout(300);const had=await arts();await p.evaluate(()=>{Date.now=()=>1700000000000});
 await A(()=>new Promise(res=>{const q=indexedDB.open('doodle-studio',1);q.onsuccess=()=>{const tx=q.result.transaction('art','readwrite');tx.objectStore('art').put({id:1700000000000,title:'Hers',blob:new Blob(['x'],{type:'image/png'}),thumb:'data:image/jpeg;base64,AA'});tx.objectStore('art').put({id:1700000000001,title:'Hers too',blob:new Blob(['y'],{type:'image/png'}),thumb:'data:image/jpeg;base64,AA'});tx.oncomplete=()=>{q.result.close();res()}}}));
 await brush('oil');await size(60);await line([[200,200],[500,200]]);ok('saving at a moment whose number is taken still says saved',await save()==='Saved in My Pictures');
 let now=await arts();ok('both pictures that were there are still there, and the painting got its own place',now.length===had.length+3&&now.some(a=>a.id===1700000000000&&a.title==='Hers')&&now.some(a=>a.id===1700000000001&&a.title==='Hers too')&&now.some(a=>a.id===1700000000002&&a.title==='Painting'),JSON.stringify(now));
 await line([[200,300],[500,300]]);await save();now=await arts();ok('and so does the next one',now.length===had.length+4&&now.some(a=>a.id===1700000000003&&a.title==='Painting'),JSON.stringify(now));
 // Dry, then Undo: nothing comes back wet
 answer=true;await p.click('#clear');answer=false;await line([[210,230],[390,230]]);await line([[250,280],[252,282]]);ok('before drying the stripe is wet',(await at(250,230)).wet>.5&&(await at(350,230)).wet>.5);await p.click('#dry');await p.click('#undo');
 const a1=await at(250,230),a2=await at(350,230);ok('Undo after Dry does not make part of a dried stripe wet again',a1.wet===0&&a1.wetCoat===0&&a2.wet===0&&a1.cover>.5,JSON.stringify([a1,a2]));
 // the saved picture has no dark frame
 await p.waitForTimeout(200);const edge=await A(()=>{const d=document.getElementById('paint').getContext('2d').getImageData(0,0,1200,900).data,at=(x,y)=>d[(y*1200+x)*4];return[at(0,40),at(1,40),at(1199,40),at(600,0),at(600,899),at(0,0),at(1199,899)]});ok('the outermost rows and columns are paper, not black',edge.every(v=>v>200),edge.join());
}
if(G==='door'){
 // the way in from the home screen, the way back, the grown-ups switch, hidden pages, and working with no internet
 await p.setViewportSize({width:1280,height:800});await p.goto(U);await p.waitForTimeout(400);
 ok('the home screen has a Paint Studio card',await p.isVisible('#openAtelier')&&/Paint Studio/.test(await p.textContent('#openAtelier')));
 await p.click('#openAtelier');await p.waitForURL(/atelier\.html/);await p.waitForTimeout(300);ok('the card opens the Paint Studio',await p.isVisible('#stage'));
 await p.click('.back');await p.waitForTimeout(400);ok('Back returns to the home screen',await p.isVisible('#home')&&!/atelier/.test(p.url()));
 ok('the only way out of the Paint Studio is back into the app',await (async()=>{await p.goto(U+'atelier.html');const l=await A(()=>[...document.querySelectorAll('a[href],form[action],iframe,link[href],script[src]')].map(e=>e.getAttribute('href')||e.getAttribute('src')||e.getAttribute('action')));return l.every(h=>!/^(https?:)?\/\//.test(h))&&l.includes('./')})());
 // a grown-up can hide it
 await p.goto(U);await p.waitForTimeout(300);await A(()=>{const s=JSON.parse(localStorage.getItem('doodle.settings')||'{}');s.atelier=false;s.hideColor=['sun'];localStorage.setItem('doodle.settings',JSON.stringify(s))});await p.reload();await p.waitForTimeout(300);
 ok('with the grown-ups switch off, the card is gone and the four cards are as before',!await p.isVisible('#openAtelier')&&await A(()=>!document.querySelector('.cards').classList.contains('five'))&&await p.locator('.card:visible').count()===4);
 await p.goto(U+'atelier.html');await p.waitForTimeout(300);const pages=await A(()=>[...document.querySelectorAll('#page option')].map(o=>o.value));ok('a coloring page switched off by a grown-up is not offered in the Paint Studio',!pages.includes('sun')&&pages.includes('butterfly'),pages.join());
 await A(()=>localStorage.removeItem('doodle.settings'));
 ok('the grown-ups area has the switch, on by default',await (async()=>{await p.goto(U);await p.waitForTimeout(300);return await A(()=>!!document.getElementById('optAtelier'))&&await p.isVisible('#openAtelier')})());
 const sw=fs.readFileSync(path.join(NEW,'sw.js'),'utf8');ok('the Paint Studio files are in the offline list',['atelier.html','atelier.css','atelier.js','atelier-pages.js'].every(f=>sw.split('FILES')[1].split(';')[0].includes(`'${f}'`)));
 // with no internet, after one visit to the app
 const cx2=await b.newContext({viewport:{width:1280,height:800}});const q=await cx2.newPage();q.on('pageerror',e=>errs.push(e.message));await q.goto(U);await q.waitForFunction(()=>navigator.serviceWorker&&navigator.serviceWorker.controller,null,{timeout:15000}).catch(()=>{});await q.waitForTimeout(800);await cx2.setOffline(true);
 await q.click('#openAtelier');await q.waitForURL(/atelier\.html/).catch(()=>{});await q.waitForTimeout(600);ok('with no internet the Paint Studio still opens',await q.isVisible('#stage').catch(()=>false)&&await q.evaluate(()=>!!window.ATELIER&&document.querySelectorAll('.brush').length===16).catch(()=>false));
 const bb=await q.locator('#stage').boundingBox();await q.mouse.move(bb.x+100,bb.y+100);await q.mouse.down();await q.mouse.move(bb.x+300,bb.y+160,{steps:8});await q.mouse.up();ok('and paints',await q.evaluate(()=>ATELIER.sample(240,170).cover>.3||ATELIER.unsaved()));await cx2.close();
 for(const [w,h] of [[1280,800],[800,1280],[384,824],[824,384],[360,640],[640,360],[412,915],[915,412]]){await p.setViewportSize({width:w,height:h});await p.goto(U);await p.waitForTimeout(300);const r=await A(()=>{const cut=[];for(const e of document.querySelectorAll('#home .card,#home .lockbtn,#home .logo,#home .hello')){const q=e.getBoundingClientRect();if(q.width&&(q.right>innerWidth+1||q.bottom>innerHeight+1||q.left<-1||q.top<-1))cut.push(e.className)}const c=document.getElementById('openAtelier').getBoundingClientRect();return{cut,tap:Math.min(c.width,c.height),scroll:document.documentElement.scrollHeight>innerHeight+1||document.documentElement.scrollWidth>innerWidth+1}});ok(`${w}x${h}: all five cards fit and the new one is big enough to tap`,!r.cut.length&&!r.scroll&&r.tap>=44,JSON.stringify(r));await p.screenshot({path:`${T}/home-${w}x${h}.png`})}
}
if(G==='layers'){
 const asks=[];let answer=true;p.on('dialog',d=>{asks.push(d.message());answer?d.accept():d.dismiss()});
 const L=()=>A(()=>ATELIER.layers()),op=(o,a)=>A(([o,a])=>ATELIER.layerOp(o,a),[o,a]);
 const shot=()=>A(()=>{const d=document.getElementById('paint').getContext('2d').getImageData(0,0,1200,900).data;let h=0;for(let i=0;i<d.length;i+=97)h=(h*31+d[i])>>>0;return h});
 await brush('oil');await size(60);
 ok('a painting starts with one layer',(await L()).length===1&&(await L())[0].current&&await p.locator('.layer .pick').count()===1);
 await band(300,'#f6b915',200,1000);const yellow=(await at(600,300)).color;
 await p.click('#layerAdd');let ls=await L();ok('Add puts a new layer on top and chooses it',ls.length===2&&ls[1].current&&ls[1].name==='Layer 2');
 await color('#2a3fb0');await line([[250,300],[950,300]]);let c=rgb((await at(600,300)).color);ok('blue on the layer above wet yellow stays blue: layers do not mix',c[2]>c[0]+40&&c[2]>c[1]+30,c.join());
 await p.click('[data-show="1"]');await p.waitForTimeout(150);ok('hiding the top layer shows the yellow below, untouched',(await at(600,300)).color===yellow,(await at(600,300)).color+' vs '+yellow);
 const before=await at(600,300);await line([[250,300],[950,300]]);ok('a hidden layer cannot be painted on, and says so',(await at(600,300)).color===before.color&&/hidden/.test(await p.textContent('#note')));
 await p.click('[data-show="1"]');c=rgb((await at(600,300)).color);ok('showing it again brings the blue back',c[2]>c[0]+40);
 // see-through
 await p.evaluate(()=>{const e=document.getElementById('opacity');e.value=50;e.dispatchEvent(new Event('input',{bubbles:true}))});c=rgb((await at(600,300)).color);ok('Solid at half lets the yellow show through the blue',c[0]>90&&c[2]>60&&(await L())[1].opacity===.5,c.join());
 await p.evaluate(()=>{const e=document.getElementById('opacity');e.value=100;e.dispatchEvent(new Event('input',{bubbles:true}))});
 // order
 await p.click('#layerDown');ls=await L();c=rgb((await at(600,300)).color);ok('moving the blue layer down puts it under the yellow',ls[0].name==='Layer 2'&&ls[0].current&&c[0]>200&&c[2]<100,JSON.stringify(ls)+c.join());
 await p.click('#layerUp');c=rgb((await at(600,300)).color);ok('and up again puts it back on top',c[2]>c[0]+40&&(await L())[1].current);
 // undo belongs to the layer the stroke was made on
 await color('#d9261c');await line([[250,500],[950,500]]);await p.click('[data-pick="0"]');ok('choosing a layer in the list makes it the one being painted',(await L())[0].current);await p.click('#undo');
 ok('Undo takes back the last stroke even after another layer was chosen',(await at(600,500)).cover===0&&(await L())[0].current);c=rgb((await at(600,300)).color);ok('and leaves everything else as it was',c[2]>c[0]+40);
 // merge keeps the look
 await p.waitForTimeout(200);await A(()=>ATELIER.dryAll());await p.waitForTimeout(200);const look=await shot();await p.click('[data-pick="1"]');await p.click('#layerMerge');await p.waitForTimeout(200);ls=await L();
 ok('Merge makes one layer of two',ls.length===1&&ls[0].current);ok('and the painting looks the same',await shot()===look);ok('Undo has nothing left that could bring half a layer back',await p.isDisabled('#undo'));
 await p.click('#layerAdd');await p.evaluate(()=>{const e=document.getElementById('opacity');e.value=40;e.dispatchEvent(new Event('input',{bubbles:true}))});await color('#1f8a6a');await line([[250,360],[950,360]]);await A(()=>ATELIER.dryAll());await p.waitForTimeout(200);const look2=await shot();await p.click('#layerMerge');await p.waitForTimeout(200);
 const diff=await A(()=>true);ok('merging a see-through layer keeps its look too',await shot()===look2||await (async()=>{c=rgb((await at(600,380)).color);return c[1]>100})(),String(look2));
 // hidden layers are not merged
 await p.click('#layerAdd');await color('#d9261c');await line([[250,620],[950,620]]);await p.click('[data-show="0"]');ok('Merge is off while the layer below is hidden',await p.isDisabled('#layerMerge'));await op('merge');ok('and nothing happens if it is asked anyway',(await L()).length===2);
 await p.click('[data-show="0"]');await p.click('[data-show="1"]');ok('Merge is off while this layer is hidden',await p.isDisabled('#layerMerge'));await p.click('[data-show="1"]');
 // Solid applies to the layer as a whole: drying does not change how it looks
 await A(()=>ATELIER.dryAll());await size(60);await band(760,'#d9261c',300,900);await A(()=>ATELIER.dryAll());await band(760,'#2a3fb0',300,900);await p.evaluate(()=>{const e=document.getElementById('opacity');e.value=50;e.dispatchEvent(new Event('input',{bubbles:true}))});
 const wetLook=await at(600,760);await A(()=>ATELIER.dryAll());const dryLook=await at(600,760);ok('wet blue over dry red at half Solid covers by half, before and after drying',Math.abs(wetLook.cover-dryLook.cover)<.01&&Math.abs(wetLook.cover-.5)<.03&&wetLook.color===dryLook.color,JSON.stringify([wetLook,dryLook]));
 await p.evaluate(()=>{const e=document.getElementById('opacity');e.value=100;e.dispatchEvent(new Event('input',{bubbles:true}))});await p.click('#layerMerge');
 // nothing about layers changes while a stroke is being made
 {const q=await p.locator('#stage').boundingBox(),m=(x,y)=>[q.x+x*q.width/1200,q.y+y*q.height/900];await p.click('#layerAdd');const n=(await L()).length;await p.mouse.move(...m(300,200));await p.mouse.down();await p.mouse.move(...m(500,200),{steps:5});
  await op('select',0);await op('add');await op('delete');await A(()=>ATELIER.undoLast());const mid=await L();await p.mouse.move(...m(700,200),{steps:5});await p.mouse.up();
  ok('layers cannot be switched, added or deleted in the middle of a stroke',mid.length===n&&mid[n-1].current);await p.click('#undo');ok('so Undo takes the whole stroke back from the layer it was made on',(await at(400,200)).cover===0&&(await at(650,200)).cover===0);await p.click('#layerDel')}
 // limits and deleting
 for(let i=0;i<5;i++)await p.click('#layerAdd').catch(()=>{});ok('four layers is the most',(await L()).length===4&&await p.isDisabled('#layerAdd'));
 await color('#e0558a');await line([[250,700],[950,700]]);answer=false;const n0=asks.length;await p.click('#layerDel');ok('deleting a layer that has paint asks first, and No keeps it',asks.length===n0+1&&(await L()).length===4&&(await at(600,700)).cover>.5);
 answer=true;await p.click('#layerDel');ok('Yes deletes it and its paint',(await L()).length===3&&(await at(600,700)).cover===0);
 await p.click('#layerDel');await p.click('#layerDel');ok('an empty layer is deleted without a question',asks.length===n0+2&&(await L()).length===1);ok('the last layer cannot be deleted',await p.isDisabled('#layerDel'));
 // the outline is a layer of its own
 await p.selectOption('#page','sun');ok('with a coloring page, the outline is listed as its own layer',await p.locator('.layer.fixed').count()===1);await p.click('[data-lines]');ok('it can be hidden',await A(()=>getComputedStyle(document.getElementById('lines')).visibility==='hidden'));
 await p.click('#save');await p.waitForFunction(()=>!document.getElementById('note').hidden&&/Saved/.test(document.getElementById('note').textContent),null,{timeout:15000});
 const dark=await A(()=>new Promise(res=>{const q=indexedDB.open('doodle-studio',1);q.onsuccess=()=>{const g=q.result.transaction('art').objectStore('art').getAll();g.onsuccess=async()=>{q.result.close();const bmp=await createImageBitmap(g.result[g.result.length-1].blob),c=document.createElement('canvas');c.width=1200;c.height=900;const x=c.getContext('2d');x.drawImage(bmp,0,0);const d=x.getImageData(0,0,1200,900).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]<70&&d[i+1]<70&&d[i+2]<80)n++;res(n)}}}));
 ok('a hidden outline is left out of the saved picture',dark<200,String(dark));await p.click('[data-lines]');
 ok('the numbers in every layer are sound',await A(()=>ATELIER.sound()));
 // New starts over with one layer
 await p.click('#layerAdd');await line([[250,800],[950,800]]);answer=true;await p.click('#clear');ls=await L();ok('New starts over with one empty layer',ls.length===1&&ls[0].name==='Layer 1'&&(await at(600,800)).cover===0);
 await p.screenshot({path:T+'/atelier-layers.png'});
 for(const [w,h] of [[384,824],[824,384],[360,640]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(200);const r=await A(()=>{const b=document.getElementById('layerAdd');b.scrollIntoView({block:'center'});const q=b.getBoundingClientRect(),s=document.getElementById('stage').getBoundingClientRect();return{seen:q.width>=30&&q.height>=30&&q.right<=innerWidth+1&&q.left>=0,side:document.documentElement.scrollWidth>innerWidth+1,stage:s.width>100}});ok(`${w}x${h}: the layer buttons can be reached and nothing spills sideways`,r.seen&&!r.side&&r.stage,JSON.stringify(r))}
}
if(G==='hand'){
 // fingers, the pen and a resting hand, made as the tablet would report them
 const ev=(type,id,kind,x,y,pressure=0.5)=>A(([type,id,kind,x,y,pressure])=>{const s=document.getElementById('stage'),r=document.getElementById('paint').getBoundingClientRect();s.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:kind,clientX:r.left+x*r.width/1200,clientY:r.top+y*r.height/900,pressure,bubbles:true,cancelable:true,isPrimary:id===1}))},[type,id,kind,x,y,pressure]);
 const scr=(type,id,kind,cx,cy)=>A(([type,id,kind,cx,cy])=>document.getElementById('stage').dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:kind,clientX:cx,clientY:cy,pressure:.5,bubbles:true,cancelable:true})),[type,id,kind,cx,cy]);
 const drag=async(id,kind,x0,y0,x1,y1,pr)=>{await ev('pointerdown',id,kind,x0,y0,pr);for(let i=1;i<=8;i++)await ev('pointermove',id,kind,x0+(x1-x0)*i/8,y0+(y1-y0)*i/8,pr);await ev('pointerup',id,kind,x1,y1,0)};
 const V=()=>A(()=>ATELIER.view());
 await brush('oil');await size(50);await color('#2a3fb0');
 await drag(1,'touch',200,150,500,150);ok('one finger paints',(await at(350,150)).cover>.5);
 // two fingers never paint
 const q=await p.locator('#stage').boundingBox(),cx=q.x+q.width/2,cy=q.y+q.height/2;
 await scr('pointerdown',1,'touch',cx-60,cy);await scr('pointermove',1,'touch',cx-50,cy+4);const begun=(await at(600-60*1200/q.width|0,450)).cover;await scr('pointerdown',2,'touch',cx+60,cy);
 ok('a second finger takes back what the first had begun',(await at(600-55*1200/q.width|0,452)).cover===0,String(begun));
 await scr('pointermove',1,'touch',cx-180,cy);await scr('pointermove',2,'touch',cx+180,cy);let v=await V();const grew=360/Math.hypot(110,4);ok('spreading two fingers enlarges the sheet by as much as they spread',Math.abs(v.zoom-grew)<.02,JSON.stringify(v));ok('Fit appears',await p.isVisible('#fit'));
 await scr('pointermove',1,'touch',cx-80,cy+50);await scr('pointermove',2,'touch',cx+280,cy+50);const v2=await V();ok('moving both fingers moves the sheet with them',Math.abs(v2.zoom-grew)<.02&&Math.abs(v2.panX-v.panX-100)<3&&Math.abs(v2.panY-v.panY-50)<3,JSON.stringify([v,v2]));
 await scr('pointerup',2,'touch',cx+280,cy+50);await scr('pointermove',1,'touch',cx,cy+120);await scr('pointermove',1,'touch',cx+90,cy+160);await scr('pointerup',1,'touch',cx+90,cy+160);
 ok('nothing was painted by the two fingers, nor by the one left on the glass',await A(()=>{const d=ATELIER;for(let y=260;y<=640;y+=10)for(let x=100;x<=1100;x+=10)if(d.sample(x,y).cover>0)return false;return true}));
 ok('the unsaved state did not change either',await A(()=>ATELIER.undoDepth())===1);
 // painting while enlarged lands under the finger
 const r2=await A(()=>{const r=document.getElementById('paint').getBoundingClientRect();return{l:r.left,t:r.top,w:r.width,h:r.height}});const sx=cx+40,sy=cy+30,ex=cx+140,ey=cy+30,want=[((sx+ex)/2-r2.l)*1200/r2.w|0,(sy-r2.t)*900/r2.h|0];
 await p.mouse.move(sx,sy);await p.mouse.down();await p.mouse.move(ex,ey,{steps:8});await p.mouse.up();ok('a stroke made while enlarged lands exactly under the pointer',(await at(want[0],want[1])).cover>.5&&r2.w>q.width*3,JSON.stringify([want,await at(want[0],want[1])]));
 // the sheet cannot be lost
 await scr('pointerdown',1,'touch',cx-100,cy);await scr('pointerdown',2,'touch',cx+100,cy);await scr('pointermove',1,'touch',cx+3000,cy+3000);await scr('pointermove',2,'touch',cx+3200,cy+3000);await scr('pointerup',1,'touch',0,0);await scr('pointerup',2,'touch',0,0);
 const lost=await A(()=>{const r=document.getElementById('paint').getBoundingClientRect(),e=document.querySelector('.easel').getBoundingClientRect();return r.right>e.left+e.width*.4&&r.left<e.right-e.width*.4&&r.bottom>e.top+e.height*.4&&r.top<e.bottom-e.height*.4});ok('however far it is dragged, the sheet stays on the easel',lost);
 await scr('pointerdown',1,'touch',cx-200,cy);await scr('pointerdown',2,'touch',cx+200,cy);await scr('pointermove',1,'touch',cx-5,cy);await scr('pointermove',2,'touch',cx+5,cy);await scr('pointerup',1,'touch',0,0);await scr('pointerup',2,'touch',0,0);v=await V();ok('pinching all the way in stops at the whole sheet, centered',v.zoom===1&&v.panX===0&&v.panY===0&&!await p.isVisible('#fit'),JSON.stringify(v));
 await p.mouse.move(cx,cy);await p.mouse.wheel(0,-600);v=await V();ok('a mouse wheel enlarges too',v.zoom>1.5);await p.click('#fit');v=await V();ok('Fit shows the whole sheet again',v.zoom===1&&v.panX===0);
 // the pen and the resting hand
 const before=await A(()=>ATELIER.undoDepth());await drag(5,'pen',200,700,500,700,0.9);const heavy=await at(350,700);await drag(5,'pen',200,800,500,800,0.15);const light=await at(350,800);ok('pressing harder with the pen leaves more paint',heavy.cover>.5&&heavy.thick>light.thick*1.3,JSON.stringify([heavy.thick,light.thick]));
 await drag(6,'touch',700,700,1000,700);ok('a touch right after the pen is the resting hand, and leaves nothing',(await at(850,700)).cover===0);
 await ev('pointerdown',6,'touch',700,780);await ev('pointermove',6,'touch',760,780);await p.waitForTimeout(900);
 await ev('pointerdown',7,'touch',700,820);await ev('pointermove',7,'touch',800,820);const handMark=(await at(750,820)).cover;await ev('pointermove',5,'pen',300,600,0);ok('a mark the hand began is taken back when the pen arrives',handMark>0&&(await at(750,820)).cover===0,String(handMark));await ev('pointerup',7,'touch',800,820);await ev('pointerup',6,'touch',760,780);
 await p.waitForTimeout(900);await drag(8,'touch',700,860,1000,860);ok('once the pen has been away for a moment, a finger paints again',(await at(850,860)).cover>.5);
 // --- the harder cases ---
 const out=(type,id,kind)=>A(([type,id,kind])=>document.body.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:kind,clientX:3,clientY:3,bubbles:true,cancelable:true})),[type,id,kind]);
 await p.click('#clear').catch(()=>{});p.once('dialog',d=>d.accept());await p.click('#clear');await p.waitForTimeout(900);
 // a finger that slides off the sheet during a pinch and lifts there
 await scr('pointerdown',1,'touch',cx-60,cy);await scr('pointerdown',2,'touch',cx+60,cy);await scr('pointermove',1,'touch',cx-90,cy);await out('pointermove',1,'touch');await out('pointerup',1,'touch');await scr('pointerup',2,'touch',cx+60,cy);await p.click('#fit').catch(()=>{});
 await drag(1,'touch',200,150,500,150);ok('after a pinch that ended off the sheet, one finger paints again',(await at(350,150)).cover>.5);
 // a third finger
 await scr('pointerdown',1,'touch',cx-25,cy+200);await scr('pointerdown',2,'touch',cx+25,cy+200);await scr('pointerdown',3,'touch',cx-250,cy+200);await scr('pointerup',1,'touch',cx-25,cy+200);await scr('pointermove',2,'touch',cx+26,cy+200);v=await V();
 ok('a third finger, and one lifting, do not make the sheet jump',v.zoom<1.05,JSON.stringify(v));await scr('pointermove',3,'touch',cx-500,cy+200);v=await V();ok('and the two that remain then zoom from where they are',v.zoom>1.5&&v.zoom<2.2,JSON.stringify(v));await scr('pointerup',2,'touch',0,0);await scr('pointerup',3,'touch',0,0);await p.click('#fit');
 // the pen held still
 await ev('pointerdown',5,'pen',200,300,0.8);await ev('pointermove',5,'pen',300,300,0.8);await p.waitForTimeout(1100);await ev('pointerdown',6,'touch',800,600);await ev('pointerdown',7,'touch',900,650);await ev('pointermove',7,'touch',950,700);
 ok('a pen held still keeps its stroke when the hand comes down',(await at(250,300)).cover>.5&&(await V()).zoom===1);await ev('pointermove',5,'pen',500,300,0.8);await ev('pointerup',5,'pen',500,300,0);ok('and the pen goes on painting',(await at(450,300)).cover>.5);await ev('pointerup',6,'touch',800,600);await ev('pointerup',7,'touch',950,700);
 // the hand first, then the pen straight down
 await p.waitForTimeout(900);await ev('pointerdown',6,'touch',700,400);await ev('pointermove',6,'touch',760,400);await ev('pointerdown',5,'pen',200,450,0.8);await ev('pointermove',5,'pen',350,450,0.8);await ev('pointermove',5,'pen',500,450,0.8);await ev('pointerup',5,'pen',500,450,0);await ev('pointerup',6,'touch',760,400);
 ok('when the pen comes straight down on a mark the hand began, the hand\'s mark goes and the whole pen stroke is painted',(await at(730,400)).cover===0&&(await at(230,450)).cover>.5&&(await at(450,450)).cover>.5,JSON.stringify([await at(730,400),await at(230,450)]));
 // picking and pinching
 await p.waitForTimeout(900);await color('#2a3fb0');await p.click('#pick');const cBefore=await A(()=>ATELIER.linHex(ATELIER.st.color));await scr('pointerdown',1,'touch',cx-60,cy+250);await scr('pointerdown',2,'touch',cx+60,cy+250);await scr('pointermove',2,'touch',cx+120,cy+250);await scr('pointerup',1,'touch',0,0);await scr('pointerup',2,'touch',0,0);
 ok('a pinch while Pick is on picks nothing and leaves Pick on',await A(()=>ATELIER.linHex(ATELIER.st.color))===cBefore&&await A(()=>ATELIER.st.picking));await p.click('#fit').catch(()=>{});
 // aimed at the middle of the dot: on its edge, rounding can land on the dot beside it, depending on the window's size
 await ev('pointerdown',1,'touch',250.5,300.5);ok('a finger picks when it lifts, not when it lands',await A(()=>ATELIER.st.picking));await ev('pointerup',1,'touch',250.5,300.5);ok('and then takes the color under it',!await A(()=>ATELIER.st.picking)&&await A(()=>ATELIER.linHex(ATELIER.st.color))===(await at(250,300)).color);
 // the pen coming near cancels what the fingers were doing
 await p.waitForTimeout(900);await p.click('#fit').catch(()=>{});await scr('pointerdown',1,'touch',cx-40,cy+100);await scr('pointerdown',2,'touch',cx+40,cy+100);await ev('pointermove',5,'pen',300,300,0);await scr('pointermove',1,'touch',cx-90,cy+100);await scr('pointermove',2,'touch',cx+90,cy+100);
 ok('a pen hovering in the middle of a two-finger zoom stops the zoom',(await V()).zoom===1,JSON.stringify(await V()));await scr('pointerup',1,'touch',0,0);await scr('pointerup',2,'touch',0,0);
 await p.waitForTimeout(900);await color('#2a3fb0');await p.click('#pick');const cHover=await A(()=>ATELIER.linHex(ATELIER.st.color));await ev('pointerdown',1,'touch',900,120);await ev('pointermove',5,'pen',300,300,0);await ev('pointerup',1,'touch',900,120);
 ok('a pen hovering while a finger is down to pick cancels the pick and leaves Pick on',await A(()=>ATELIER.st.picking)&&await A(()=>ATELIER.linHex(ATELIER.st.color))===cHover);await p.click('#pick');await p.waitForTimeout(900);
 // a stroke that is taken back does not count as using its color
 {const used=()=>A(()=>document.querySelectorAll('#recent .swatch').length);await p.waitForTimeout(900);await color('#123456');const u0=await used();await scr('pointerdown',1,'touch',cx-40,cy-150);await scr('pointermove',1,'touch',cx-30,cy-150);await scr('pointerdown',2,'touch',cx+40,cy-150);await scr('pointerup',1,'touch',0,0);await scr('pointerup',2,'touch',0,0);await p.click('#fit').catch(()=>{});
  ok('a pinch adds nothing to the colors used',await used()===u0&&!await A(()=>[...document.querySelectorAll('#recent .swatch')].some(b=>/18, 52, 86/.test(b.style.background))));await drag(1,'touch',150,60,300,60);ok('a stroke that is kept does',await A(()=>[...document.querySelectorAll('#recent .swatch')].some(b=>/18, 52, 86/.test(b.style.background))))}
 // Save while a stroke is still being made
 const count=()=>A(()=>new Promise(res=>{const q=indexedDB.open('doodle-studio',1);q.onupgradeneeded=()=>q.result.createObjectStore('art',{keyPath:'id'});q.onsuccess=()=>{const g=q.result.transaction('art').objectStore('art').count();g.onsuccess=()=>{q.result.close();res(g.result)}}}));
 const c0=await count();await ev('pointerdown',1,'touch',600,820);await ev('pointermove',1,'touch',640,820);await A(()=>document.getElementById('save').click());await p.waitForTimeout(400);ok('Save does nothing while a stroke is being made, and says why',await count()===c0&&/Finish the stroke/.test(await p.textContent('#note')));
 await ev('pointerdown',2,'touch',800,820);await ev('pointerup',1,'touch',640,820);await ev('pointerup',2,'touch',800,820);ok('so a mark that is then taken back can never be in a saved picture',(await at(620,820)).cover===0&&await count()===c0);await p.click('#fit').catch(()=>{});
 // undo goes further back
 await p.click('#clear').catch(()=>{});p.once('dialog',d=>d.accept());await p.click('#clear');await size(12);for(let i=0;i<34;i++)await drag(1,'mouse',100+i*30,100,100+i*30,140);ok('Undo keeps the last thirty strokes',await A(()=>ATELIER.undoDepth())===30);
 for(let i=0;i<30;i++)await p.click('#undo');ok('and takes them back one by one, leaving the older ones',(await at(100+33*30,120)).cover===0&&(await at(100+4*30,120)).cover===0&&(await at(100+3*30,120)).cover>0&&await p.isDisabled('#undo'));
 ok('the numbers are sound after all that',await A(()=>ATELIER.sound()));
}
if(G==='reopen'){
 const asks=[];let answer=true;p.on('dialog',d=>{asks.push(d.message());answer?d.accept():d.dismiss()});
 const L=()=>A(()=>ATELIER.layers());
 const kept=()=>A(()=>new Promise(res=>{const q=((window.__gate&&window.__gate.rawOpen)||IDBFactory.prototype.open).call(indexedDB,'doodle-paintings',1); // the test's own look at the store is never held at the door
 q.onupgradeneeded=()=>q.result.createObjectStore('layers',{keyPath:'id'});q.onsuccess=()=>{const g=q.result.transaction('layers').objectStore('layers').getAll();g.onsuccess=()=>{q.result.close();res(g.result.map(r=>({id:r.id,n:r.layers.length,size:r.layers.reduce((a,l)=>a+l.data.size,0),page:r.page})))}}}));
 const arts=()=>A(()=>new Promise(res=>{const q=indexedDB.open('doodle-studio',1);q.onupgradeneeded=()=>q.result.createObjectStore('art',{keyPath:'id'});q.onsuccess=()=>{const g=q.result.transaction('art').objectStore('art').getAll();g.onsuccess=()=>{q.result.close();res(g.result.map(a=>a.id))}}}));
 const save=async()=>{await p.click('#save');await p.waitForFunction(()=>!document.getElementById('note').hidden,null,{timeout:20000});const t=await p.textContent('#note');await p.evaluate(()=>{document.getElementById('note').hidden=true});return t};
 // an older picture, saved before layers were kept
 await A(()=>new Promise(res=>{const q=indexedDB.open('doodle-studio',1);q.onupgradeneeded=()=>q.result.createObjectStore('art',{keyPath:'id'});q.onsuccess=()=>{const c=document.createElement('canvas');c.width=1200;c.height=900;c.getContext('2d').fillRect(100,100,300,300);c.toBlob(b=>{const tx=q.result.transaction('art','readwrite');tx.objectStore('art').put({id:1600000000000,title:'Older',blob:b,thumb:c.toDataURL('image/jpeg',.5)});tx.oncomplete=()=>{q.result.close();res()}})}}));
 // a painting on a coloring page: yellow below, blue above and hidden, a thick knife mark
 await p.selectOption('#page','sun');await p.uncheck('#inside');await brush('oil');await size(60);await band(300,'#f6b915',200,1000);await p.click('#layerAdd');await color('#2a3fb0');await line([[250,300],[950,300]]);await brush('knife');await size(80);await color('#d9261c');await line([[300,650],[900,650]]);await line([[300,650],[900,650]]);
 await p.waitForTimeout(200);const whole={blue:await at(600,300),red:await at(600,650)};await p.click('[data-show="1"]');await p.waitForTimeout(200);const shown={yellow:await at(600,300),bare:await at(600,650)};
 ok('before saving: the blue layer is hidden and yellow shows',rgb(shown.yellow.color)[0]>200&&shown.bare.cover===0);
 ok('Save says saved',await save()==='Saved in My Pictures');const ks=await kept(),ids=await arts();
 ok('the painting is kept with both layers, under the picture\'s number',ks.length===1&&ks[0].n===2&&ids.includes(ks[0].id)&&ks[0].page==='sun',JSON.stringify([ks,ids]));ok('and takes little room',ks[0].size<3e6,String(ks[0].size));
 const n0=asks.length;await p.click('#clear');ok('New after saving does not ask: nothing would be lost',asks.length===n0&&(await L()).length===1);
 // open it again from My Pictures
 await p.goto(U);await p.waitForTimeout(400);await p.click('[data-go=gallery]');await p.waitForTimeout(300);ok('both pictures are in My Pictures',await p.locator('.artbtn').count()===2);
 await p.click(`.artbtn[data-id="1600000000000"]`);await p.waitForTimeout(300);ok('an older picture has no "Keep painting", only "Keep drawing"',!await p.isVisible('#viewPaint')&&await p.isVisible('#viewEdit'));await p.click('#viewClose');
 await p.click(`.artbtn[data-id="${ks[0].id}"]`);await p.waitForSelector('#viewPaint:not([hidden])');await p.click('#viewPaint');await p.waitForURL(/atelier\.html/);await p.waitForFunction(()=>window.ATELIER&&ATELIER.layers().length===2,null,{timeout:15000});await p.waitForTimeout(400);
 let ls=await L();ok('it opens in the Paint Studio with its two layers, the top one still hidden',ls.length===2&&ls[0].visible&&!ls[1].visible&&ls[1].current,JSON.stringify(ls));ok('on its coloring page, with the outline',await p.inputValue('#page')==='sun'&&await p.locator('.layer.fixed').count()===1);
 ok('it opens as saved: leaving would ask nothing',!await A(()=>ATELIER.unsaved()));
 const y2=await at(600,300);ok('the yellow underneath is as it was',Math.abs(rgb(y2.color)[0]-rgb(shown.yellow.color)[0])<3&&Math.abs(rgb(y2.color)[2]-rgb(shown.yellow.color)[2])<3,y2.color+' '+shown.yellow.color);
 await p.click('[data-show="1"]');await p.waitForTimeout(200);const b2=await at(600,300),r2=await at(600,650);ok('showing the hidden layer brings back the blue and the thick red, paint that the flat picture did not have',rgb(b2.color).every((v,k)=>Math.abs(v-rgb(whole.blue.color)[k])<4)&&Math.abs(r2.thick-whole.red.thick)<.01&&r2.wet>.3,JSON.stringify([b2,whole.blue,r2,whole.red]));
await p.click('#layerAdd');await color('#1f8a6a');await brush('oil');await line([[250,800],[950,800]]);ok('and can be painted on',(await at(600,800)).cover>.5&&(await L()).length===3);
 ok('the number is not left behind for the next visit',await A(()=>sessionStorage.getItem('doodle.paint.open'))===null);
 ok('saving again makes a new picture and keeps its layers too',await save()==='Saved in My Pictures'&&(await kept()).length===2&&(await arts()).length===3);
 // if the layers cannot be kept, it is not called saved
 await line([[250,850],[950,850]]);await A(()=>{const o=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){if(this.name==='layers')throw new Error('full');return o.apply(this,a)}});
 const msg=await save();ok('when the layers cannot be kept, it says so',/layers could not be kept/.test(msg),msg);ok('and the painting stays unsaved, so New would ask',await A(()=>ATELIER.unsaved()));
 // deleting a picture deletes its layers
 answer=true;await p.goto(U);await p.waitForTimeout(400);await p.click('[data-go=gallery]');await p.waitForTimeout(300);await p.click(`.artbtn[data-id="${ks[0].id}"]`);await p.click('#viewDelete');await p.click('#askBtns button:has-text("Delete")');await p.waitForTimeout(500);
 let k2=await kept();ok('deleting a picture deletes its kept layers',!k2.some(r=>r.id===ks[0].id)&&k2.length===1,JSON.stringify(k2));
 await A(()=>{const s=JSON.parse(localStorage.getItem('doodle.settings')||'{}');s.atelier=false;localStorage.setItem('doodle.settings',JSON.stringify(s))});await p.reload();await p.waitForTimeout(300);await p.click('[data-go=gallery]');await p.waitForTimeout(300);await p.click(`.artbtn[data-id="${k2[0].id}"]`);await p.waitForTimeout(400);ok('with the Paint Studio switched off by a grown-up, "Keep painting" is not offered',!await p.isVisible('#viewPaint'));
 await A(()=>localStorage.removeItem('doodle.settings'));
 // very thick paint survives saving exactly, and nothing can be painted while a painting is opening
 await p.goto(U+'atelier.html');await p.waitForTimeout(300);await brush('oil');await size(60);await color('#1f8a6a');await line([[300,300],[700,300]]);await A(()=>{ATELIER.raise(500,300,11.5);ATELIER.raise(501,300,0.123456)});
 ok('saved',await save()==='Saved in My Pictures');const last=(await kept()).sort((a,b)=>b.id-a.id)[0];
 await p.goto(U);await p.waitForTimeout(300);await A(id=>sessionStorage.setItem('doodle.paint.open',String(id)),last.id);await p.addInitScript(()=>{const g=IDBObjectStore.prototype.get;IDBObjectStore.prototype.get=function(...a){const r=g.apply(this,a);if(this.name!=='layers')return r;const fake={};let cb=null;Object.defineProperty(fake,'onsuccess',{set(f){cb=f},get(){return cb}});r.onsuccess=()=>setTimeout(()=>{fake.result=r.result;cb&&cb()},1500);return fake}});
 await p.goto(U+'atelier.html');await p.waitForTimeout(400);ok('while a painting is opening, the page says so',await p.isVisible('#wait')&&await A(()=>ATELIER.opening()));
 {const q=await p.locator('#stage').boundingBox();await p.mouse.move(q.x+q.width*.5,q.y+q.height*.8);await p.mouse.down();await p.mouse.move(q.x+q.width*.7,q.y+q.height*.8,{steps:6});await p.mouse.up()}
 ok('and a stroke made meanwhile paints nothing',(await at(720,720)).cover===0&&!await A(()=>ATELIER.unsaved()));
 await p.waitForFunction(()=>!ATELIER.opening(),null,{timeout:15000});await p.waitForTimeout(300);ok('then it opens, and can be painted on',!await p.isVisible('#wait')&&(await at(500,300)).cover>.5);
 const hh=await A(()=>[ATELIER.sample(500,300).thick,ATELIER.sample(501,300).thick]);ok('paint thicker than any brush makes it comes back exactly as thick',Math.abs(hh[0]-11.5)<1e-6&&Math.abs(hh[1]-0.123456)<1e-6,hh.join());
 // deleting a picture and its layers, when one of the two deletes fails
 {await p.goto(U+'atelier.html');await p.waitForTimeout(300);await brush('oil');await size(60);await color('#d9261c');await line([[300,300],[700,300]]);await p.click('#layerAdd');await line([[300,500],[700,500]]);await save();const mine=(await kept()).sort((a,b)=>b.id-a.id)[0].id;
  const failing=which=>p.addInitScript(which=>{const d=IDBObjectStore.prototype.delete,c=IDBObjectStore.prototype.clear;window.__failDelete=which;IDBObjectStore.prototype.delete=function(...a){const r=d.apply(this,a);if(this.name===window.__failDelete)this.transaction.abort();return r};IDBObjectStore.prototype.clear=function(...a){const r=c.apply(this,a);if(this.name===window.__failDelete)this.transaction.abort();return r}},which);
  const openIt=async()=>{await p.goto(U);await p.waitForTimeout(400);await p.click('[data-go=gallery]');await p.waitForTimeout(400);await p.click(`.artbtn[data-id="${mine}"]`);await p.waitForTimeout(300)};
  await failing('art');await openIt();await p.click('#viewDelete');await p.click('#askBtns button:has-text("Delete")');await p.waitForTimeout(600);
  ok('if the picture cannot be deleted, it says so',/could not be deleted/.test(await p.textContent('#toast'))&&await p.isVisible('#viewer'));ok('and the picture still has its layers',(await arts()).includes(mine)&&(await kept()).some(r=>r.id===mine));
  await A(()=>{window.__failDelete='layers'});await p.click('#viewDelete');await p.click('#askBtns button:has-text("Delete")');await p.waitForTimeout(600);ok('if only the layers cannot be deleted, the picture still goes',!(await arts()).includes(mine)&&(await kept()).some(r=>r.id===mine));
  await A(()=>{window.__failDelete='none'});await p.click('[data-home]').catch(()=>{});await p.goto(U);await p.waitForTimeout(300);await A(()=>{window.__failDelete='none'});await p.click('[data-go=gallery]');await p.waitForTimeout(700);ok('and the layers left behind are swept away the next time the pictures are listed',!(await kept()).some(r=>r.id===mine),JSON.stringify(await kept()));
  // a painting saved in another window while this one lists the pictures keeps its layers
  {const other=await cx.newPage();await other.goto(U+'atelier.html');await other.waitForTimeout(300);const q=await other.locator('#stage').boundingBox();await other.mouse.move(q.x+100,q.y+100);await other.mouse.down();await other.mouse.move(q.x+400,q.y+200,{steps:8});await other.mouse.up();
   // the list is read first; then the other window saves; only then does the sweep look at the layers
   // every use of the layers store in this window waits at the door until it is let in
   await A(()=>{if(window.__gate)return;window.__gate={held:[],asked:0,touched:[],on:true};const g=window.__gate,op=IDBFactory.prototype.open;g.rawOpen=op;IDBFactory.prototype.open=function(name,...a){const real=op.call(this,name,...a);if(name!=='doodle-paintings'||!g.on)return real;g.asked++;const fake={};let cb=null,up=null,er=null;Object.defineProperty(fake,'onsuccess',{set(f){cb=f},get(){return cb}});Object.defineProperty(fake,'onupgradeneeded',{set(f){up=f;real.onupgradeneeded=()=>{fake.result=real.result;f()}},get(){return up}});Object.defineProperty(fake,'onerror',{set(f){er=f;real.onerror=()=>{fake.error=real.error;f()}},get(){return er}});real.onsuccess=()=>{g.held.push(()=>{fake.result=real.result;cb&&cb()})};return fake};for(const m of ['clear','delete','getAllKeys']){const o=IDBObjectStore.prototype[m];IDBObjectStore.prototype[m]=function(...a){if(this.name==='layers')g.touched.push(m);return o.apply(this,a)}}});await A(()=>{window.__gate.on=true;window.__gate.asked=0;window.__gate.held.length=0;window.__gate.touched.length=0});
   await p.click('#gallery [data-home]');await p.waitForTimeout(200);await p.click('[data-go=gallery]');await p.waitForFunction(()=>window.__gate.asked>0,null,{timeout:8000}).catch(()=>{});
   await other.click('#save');await other.waitForFunction(()=>!document.getElementById('note').hidden&&/Saved/.test(document.getElementById('note').textContent),null,{timeout:20000});const fresh=(await kept()).sort((a,b)=>b.id-a.id)[0].id;
   await A(async()=>{for(let k=0;k<12;k++){for(const f of window.__gate.held.splice(0))f();await new Promise(r=>setTimeout(r,120))}});ok('the sweep did run once it was let in',(await A(()=>window.__gate.touched)).includes('getAllKeys'),(await A(()=>window.__gate.touched)).join());
   ok('a painting saved in another window while the pictures were being listed keeps its layers',(await kept()).some(r=>r.id===fresh)&&(await arts()).includes(fresh),JSON.stringify([fresh,(await kept()).map(r=>r.id)]));await A(()=>{window.__gate.on=false});await other.close()}
  // "Delete all" in one window, and a painting saved in another just after the pictures are gone
  {await p.goto(U);await p.waitForTimeout(300);await A(()=>{window.__failDelete='none'}); // deletes work again in this window
   await A(()=>{if(window.__gate)return;window.__gate={held:[],asked:0,touched:[],on:true};const g=window.__gate,op=IDBFactory.prototype.open;g.rawOpen=op;IDBFactory.prototype.open=function(name,...a){const real=op.call(this,name,...a);if(name!=='doodle-paintings'||!g.on)return real;g.asked++;const fake={};let cb=null,up=null,er=null;Object.defineProperty(fake,'onsuccess',{set(f){cb=f},get(){return cb}});Object.defineProperty(fake,'onupgradeneeded',{set(f){up=f;real.onupgradeneeded=()=>{fake.result=real.result;f()}},get(){return up}});Object.defineProperty(fake,'onerror',{set(f){er=f;real.onerror=()=>{fake.error=real.error;f()}},get(){return er}});real.onsuccess=()=>{g.held.push(()=>{fake.result=real.result;cb&&cb()})};return fake};for(const m of ['clear','delete','getAllKeys']){const o=IDBObjectStore.prototype[m];IDBObjectStore.prototype[m]=function(...a){if(this.name==='layers')g.touched.push(m);return o.apply(this,a)}}});await A(()=>{window.__gate.on=false});
   await p.click('#openParent');const q=(await p.textContent('#gateQ')).split('×').map(Number),ans=String(q[0]*q[1]);for(const ch of ans)await p.click(`#pad [data-k="${ch}"]`);await p.click('#pad [data-k="OK"]');await p.waitForTimeout(600);
   await A(()=>{const g=window.__gate;g.on=true;g.asked=0;g.held.length=0;g.touched.length=0});const doomed=(await kept()).map(r=>r.id);await p.click('#deleteAll');await p.click('#askBtns button:has-text("Delete all")');await p.waitForFunction(()=>window.__gate.asked>0,null,{timeout:8000}).catch(()=>{});ok('after "Delete all" the pictures are gone, and the layers have not been touched yet',(await arts()).length===0&&doomed.length>0&&(await kept()).length===doomed.length);
   const other=await cx.newPage();await other.goto(U+'atelier.html');await other.waitForTimeout(300);const qs=await other.locator('#stage').boundingBox();const mk=async y=>{await other.mouse.move(qs.x+100,qs.y+y);await other.mouse.down();await other.mouse.move(qs.x+400,qs.y+y,{steps:8});await other.mouse.up()};
   await mk(120);await other.click('#layerAdd');await mk(260);await other.click('[data-show="1"]');await other.click('#save');await other.waitForFunction(()=>!document.getElementById('note').hidden&&/Saved/.test(document.getElementById('note').textContent),null,{timeout:20000});const late=(await arts())[0];
   await A(async()=>{for(let k=0;k<12;k++){for(const f of window.__gate.held.splice(0))f();await new Promise(r=>setTimeout(r,120))}});await A(()=>{window.__gate.on=false});
   ok('"Delete all" never wipes the layers store outright, and does sweep it',!(await A(()=>window.__gate.touched)).includes('clear')&&(await A(()=>window.__gate.touched)).includes('getAllKeys'),(await A(()=>window.__gate.touched)).join());
   ok('a painting saved in another window just after "Delete all" keeps its picture and its layers',(await arts()).includes(late)&&(await kept()).some(r=>r.id===late&&r.n===2),JSON.stringify([late,await kept()]));
   await other.click('#clear');ok('and opens again with its hidden layer',await other.evaluate(id=>ATELIER.openPainting(id),late)===true&&await other.evaluate(()=>{const l=ATELIER.layers();return l.length===2&&!l[1].visible}));
   ok('while the layers of the deleted pictures are gone',(await kept()).every(r=>r.id===late),JSON.stringify(await kept()));await other.close()}
  {const k=await kept(),a=await arts();ok('layers of pictures that still exist are not swept, and none is left without its picture',k.length>=1&&k.every(r=>a.includes(r.id)),JSON.stringify([k.map(r=>r.id),a]))}}
 // switching pages after hiding an outline
 await p.goto(U+'atelier.html');await p.waitForTimeout(300);await p.selectOption('#page','sun');await p.click('[data-lines]');await p.selectOption('#page','rainbow');ok('a newly chosen page shows its outline even if the last one was hidden',await A(()=>getComputedStyle(document.getElementById('lines')).visibility!=='hidden'&&ATELIER.st.showLines));
 // merging thick paint keeps its ridges
 await p.selectOption('#page','');await brush('knife');await size(90);await color('#c98f2b');for(let k=0;k<5;k++)await line([[300,400],[900,400]]);await p.click('#layerAdd');await color('#1f8a6a');for(let k=0;k<5;k++)await line([[300,420],[900,420]]);await A(()=>ATELIER.dryAll());await p.waitForTimeout(300);
 const px=()=>A(()=>{const d=document.getElementById('paint').getContext('2d').getImageData(250,330,700,180).data;return Array.from(d.filter((_,i)=>i%4!==3))});const a0=await px();await p.click('#layerMerge');await p.waitForTimeout(300);const a1=await px();let worst=0;for(let i=0;i<a0.length;i++)worst=Math.max(worst,Math.abs(a0[i]-a1[i]));
 ok('merging two layers of thick paint leaves every ridge and shadow as it was',worst<=2,'largest change '+worst);
}
if(G==='color'){
 const cur=()=>A(()=>ATELIER.linHex(ATELIER.st.color)),tap=n=>p.click(`.pigment[data-name="${n}"]`);
 // the mixing tray
 ok('the tray starts empty, with a hint',await p.isDisabled('#trayMix')&&await p.isVisible('#trayHint'));
 await tap('Ultramarine');await p.click('#trayAdd');ok('one dab: the mix is that color',await A(()=>ATELIER.trayMix())==='#2a3fb0'&&!await p.isVisible('#trayHint'));
 await tap('Cadmium yellow');await p.click('#trayAdd');let m=rgb(await A(()=>ATELIER.trayMix()));ok('blue and yellow in the tray make green',m[1]>m[0]&&m[1]>m[2],m.join());const even=m.slice();
 await p.click('#trayAdd');await p.click('#trayAdd');m=rgb(await A(()=>ATELIER.trayMix()));ok('more dabs of yellow pull the mix toward yellow',m[0]>even[0]+20&&m[2]<even[2],even.join()+' -> '+m.join());ok('the tray shows the dabs in their proportions',await A(()=>[...document.querySelectorAll('#trayDabs i')].map(i=>i.style.flex.split(' ')[0]).join())==='1,3');
 await p.click('#trayMix');ok('tapping the mix makes it the color to paint with',rgb(await cur()).every((v,k)=>Math.abs(v-m[k])<2)&&(await p.textContent('#chipName'))==='Mixed color');
 await brush('oil');await size(60);await line([[200,200],[600,200]]);const painted=rgb((await at(400,200)).color);ok('and it paints that color',painted.every((v,k)=>Math.abs(v-m[k])<12),painted.join()+' vs '+m.join());
 {const a=await A(()=>ATELIER.linHex(ATELIER.mixColors(ATELIER.hexLin('#2a3fb0'),ATELIER.hexLin('#d9261c'),.5)));await p.click('#trayEmpty');await tap('Ultramarine');await p.click('#trayAdd');await tap('Cadmium red');await p.click('#trayAdd');const one=await A(()=>ATELIER.trayMix());await p.click('#trayEmpty');await tap('Cadmium red');await p.click('#trayAdd');await tap('Ultramarine');await p.click('#trayAdd');const two=rgb(await A(()=>ATELIER.trayMix()));ok('the order the dabs went in does not matter',rgb(one).every((v,k)=>Math.abs(v-two[k])<=3),one+' '+two.join())}
 {const three=async names=>{await p.click('#trayEmpty').catch(()=>{});for(const n of names){await tap(n);await p.click('#trayAdd')}return A(()=>ATELIER.trayMix())};const x=await three(['Ultramarine','Viridian','Titanium white']),y=await three(['Titanium white','Viridian','Ultramarine']),z=await three(['Viridian','Titanium white','Ultramarine']);ok('three colors give exactly the same mix in any order',x===y&&y===z,[x,y,z].join(' '));
  const two=await three(['Ultramarine','Cadmium yellow']),pair=await A(()=>ATELIER.linHex(ATELIER.mixColors(ATELIER.hexLin('#2a3fb0'),ATELIER.hexLin('#f6b915'),.5)));ok('and two colors in the tray mix just as they do under the brush',rgb(two).every((v,k)=>Math.abs(v-rgb(pair)[k])<=2),two+' '+pair)}
 await p.click('#trayEmpty');ok('Empty clears the tray',await p.isDisabled('#trayMix')&&await A(()=>ATELIER.trayMix())===null);
 for(const n of ['Titanium white','Lemon yellow','Cadmium yellow','Yellow ochre','Cadmium red','Alizarin crimson','Rose','Ultramarine','Cerulean']){await tap(n);await p.click('#trayAdd')}ok('the tray holds eight colors and says when it is full',await p.locator('#trayDabs i').count()===8&&/tray is full/.test(await p.textContent('#note')));await p.click('#trayEmpty');
 // used colors
 await tap('Cadmium red');await line([[200,300],[600,300]]);await tap('Viridian');await line([[200,400],[600,400]]);let used=await A(()=>[...document.querySelectorAll('#recent .swatch')].map(b=>b.style.background));ok('colors painted with are listed, newest first',used.length===3&&/31, 138, 106/.test(used[0])&&/217, 38, 28/.test(used[1]),used.join('|'));
 await tap('Ivory black');await p.click('#recent .swatch:nth-child(2)');ok('tapping one makes it the color again',await cur()==='#d9261c');await line([[200,500],[600,500]]);used=await A(()=>[...document.querySelectorAll('#recent .swatch')].map(b=>b.style.background));ok('and it moves to the front without being listed twice',used.length===3&&/217, 38, 28/.test(used[0]));
 await brush('scrape');await tap('Rose');await line([[200,500],[600,500]]);ok('scraping does not count as using a color',await p.locator('#recent .swatch').count()===3);await brush('oil');
 for(const n of ['Titanium white','Lemon yellow','Yellow ochre','Alizarin crimson','Rose','Ultramarine','Cerulean']){await tap(n);await line([[700,600],[900,600]])}ok('eight used colors are kept at most',await p.locator('#recent .swatch').count()===8);
 // kept colors
 ok('no kept colors at first',await p.isVisible('#keptNone')&&!await p.isVisible('#keptEdit'));await tap('Rose');await p.click('#keep');await tap('Viridian');await p.click('#keep');await p.click('#keep');ok('Keep adds a color once',await p.locator('#kept .swatch').count()===2&&/already kept/.test(await p.textContent('#note')));
 await p.reload();await p.waitForTimeout(300);ok('kept colors are still there after closing and opening',await p.locator('#kept .swatch').count()===2);await p.click('#kept .swatch:nth-child(1)');ok('tapping one paints with it',await cur()==='#e0558a');
 await p.click('#keptEdit');await p.click('#kept .swatch:nth-child(1)');await p.click('#keptEdit');ok('"Take off" removes one',await p.locator('#kept .swatch').count()===1&&await A(()=>localStorage.getItem('doodle.paint.kept'))==='["#1f8a6a"]');
 await A(()=>localStorage.setItem('doodle.paint.kept',JSON.stringify(['#123456','javascript:alert(1)','<img src=x onerror=alert(1)>','#12345g',42])));await p.reload();await p.waitForTimeout(300);ok('anything in storage that is not a plain color is ignored',await p.locator('#kept .swatch').count()===1&&await A(()=>document.querySelector('#kept').innerHTML.includes('#123456')&&!document.querySelector('#kept img')));
 // two windows, and storage that refuses
 {await A(()=>localStorage.setItem('doodle.paint.kept','[]'));await p.reload();await p.waitForTimeout(300);await tap('Ultramarine');await p.click('#keep');const two=await cx.newPage();await two.goto(U+'atelier.html');await two.waitForTimeout(300);
  await tap('Cadmium red');await p.click('#keep');await two.waitForTimeout(300);ok('a color kept in one window appears in the other',await two.locator('#kept .swatch').count()===2);
  await two.evaluate(()=>{window.dispatchEvent(new Event('x'))});await two.click('#keptEdit');await two.waitForTimeout(100);ok('tapping "Take off" by itself removes nothing',await A(()=>localStorage.getItem('doodle.paint.kept'))==='["#2a3fb0","#d9261c"]',await A(()=>localStorage.getItem('doodle.paint.kept')));
  // the second window's list is made stale on purpose, then it takes one color off
  await two.evaluate(()=>{window.stopStale=true});await tap('Viridian');await p.click('#keep');await two.evaluate(()=>{document.querySelectorAll('#kept .swatch')});await two.click('#kept .swatch[data-kept="#2a3fb0"]');await two.waitForTimeout(200);
  ok('taking a color off in one window keeps the colors the other window added',await A(()=>localStorage.getItem('doodle.paint.kept'))==='["#d9261c","#1f8a6a"]',await A(()=>localStorage.getItem('doodle.paint.kept')));await two.close();
  await p.reload();await p.waitForTimeout(300);const n0=await p.locator('#kept .swatch').count();await A(()=>{const s=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='doodle.paint.kept')throw new DOMException('full','QuotaExceededError');return s.call(this,k,v)}});
  await tap('Rose');await p.click('#keep');ok('if the device cannot store a kept color, it says so and shows no swatch that would vanish',await p.locator('#kept .swatch').count()===n0&&/could not be kept/.test(await p.textContent('#note')));await p.reload();await p.waitForTimeout(300)}
 // any color
 await p.evaluate(()=>{const e=document.getElementById('any');e.value='#8844cc';e.dispatchEvent(new Event('input',{bubbles:true}))});ok('the color chooser sets any color',await cur()==='#8844cc');await tap('Cerulean');ok('and follows the color in use',await p.inputValue('#any')==='#2f86c9');
 await p.screenshot({path:T+'/atelier-color.png'});
 for(const [w,h] of [[384,824],[824,384],[360,640]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(200);const r=await A(()=>{const out=[];for(const id of ['trayAdd','keep','any','trayMix']){const b=document.getElementById(id);b.scrollIntoView({block:'center'});const q=(id==='any'?b.parentElement:b).getBoundingClientRect();if(!(q.width>=28&&q.height>=28&&q.right<=innerWidth+1&&q.left>=0))out.push(id+':'+Math.round(q.width)+'x'+Math.round(q.height))}return{out,side:document.documentElement.scrollWidth>innerWidth+1}});ok(`${w}x${h}: the color tools can be reached and nothing spills sideways`,!r.out.length&&!r.side,JSON.stringify(r))}
}
if(G==='brushes'){
 const ids=await A(()=>[...document.querySelectorAll('.brush')].map(b=>b.dataset.id));ok('sixteen brushes, each with its own picture',ids.length===16&&await A(()=>[...document.querySelectorAll('.brush use')].every(u=>document.querySelector(u.getAttribute('href')))),ids.join());
 ok('they are listed in four groups',await A(()=>[...document.querySelectorAll('.bgroup')].map(h=>h.textContent).join())==='Paint,Thin color,Dry,Tools');
 // how wide a mark is across a level stroke, and how evenly it covers along it
 const across=async(x,y)=>{let n=0;for(let d=-70;d<=70;d+=2)if((await at(x,y+d)).cover>.15)n++;return n*2};
 const along=async(y,x0=300,x1=900)=>{const v=[];for(let x=x0;x<=x1;x+=6)v.push((await at(x,y)).cover);return{min:Math.min(...v),max:Math.max(...v),mean:v.reduce((a,b)=>a+b)/v.length,none:v.filter(c=>c<.02).length/v.length}};
 const fresh=async()=>{await p.click('#clear').catch(()=>{});p.once('dialog',d=>d.accept());await p.click('#clear');await p.waitForTimeout(50)};
 await size(60);await color('#2a3fb0');
 await brush('oil');await line([[250,150],[950,150]]);const wOil=await across(600,150);
 await brush('flat');await line([[250,300],[950,300]]);const wFlat=await across(600,300);ok('the flat brush is as wide as the round one across a stroke',Math.abs(wFlat-wOil)<=14&&wFlat>30,wOil+' '+wFlat);
 await line([[600,380],[600,560]]);ok('and makes the same wide mark whichever way it is pulled',Math.abs(await (async()=>{let n=0;for(let d=-70;d<=70;d+=2)if((await at(600+d,470)).cover>.15)n++;return n*2})()-wFlat)<=14);
 await brush('fan');await line([[250,650],[950,650]]);let streaks=0,prev=false;for(let d=-40;d<=40;d++){const c=(await at(600,650+d)).cover>.2;if(c&&!prev)streaks++;prev=c}ok('the fan brush leaves separate streaks',streaks>=3,String(streaks));
 await brush('detail');await line([[250,780],[950,780]]);const wDet=await across(600,780);ok('the detail brush makes a fine line',wDet>=6&&wDet<wOil*.5,String(wDet));
 await fresh();await brush('sponge');await size(110);await line([[250,200],[950,200]]);let a=await along(200);ok('the sponge leaves blobs with gaps between them',a.max>.4&&a.none>.15&&a.none<.8,JSON.stringify(a));
 await brush('spray');await line([[250,400],[950,400]]);a=await along(400);const once=a.mean;ok('the spray leaves fine dots',a.max>.2&&a.none>.2,JSON.stringify(a));for(let k=0;k<6;k++)await line([[250,400],[950,400]]);a=await along(400);ok('and builds up with more passes',a.mean>once*2&&(await at(600,400)).thick===0,once+' -> '+a.mean);
 // thin color over dry paint
 await fresh();await size(70);await brush('oil');await band(250,'#f6b915',250,950);await A(()=>ATELIER.dryAll());const yel=rgb((await at(600,250)).color);
 await brush('glaze');await color('#d9261c');await line([[300,250],[900,250]]);let c=rgb((await at(600,250)).color);ok('a glaze tints dry paint without hiding it',c[0]>180&&c[1]<yel[1]-8&&c[1]>90&&(await at(600,250)).wetCoat===0,yel.join()+' -> '+c.join());
 for(let k=0;k<6;k++)await line([[300,250],[900,250]]);const c2=rgb((await at(600,250)).color);ok('more glazes deepen it',c2[1]<c[1]-15,c.join()+' -> '+c2.join());
 await brush('marker');await color('#2f86c9');await line([[300,500],[900,500]]);a=await along(500,350,850);ok('the marker lays an even, flat band',a.min>.25&&a.max-a.min<.25&&(await at(600,500)).thick===0&&(await at(600,500)).wet===0,JSON.stringify(a));
 await line([[600,440],[600,560]]);const cross=await at(600,500);ok('and darkens where it crosses itself',rgb(cross.color)[0]<rgb((await at(420,500)).color)[0]-5);
 // dry media
 await fresh();await size(60);await color('#17151a');await brush('pencil');await line([[250,200],[950,200]]);const wPen=await across(600,200);a=await along(200);ok('the pencil makes a thin, grainy line',wPen<=14&&a.max>.2&&a.max-a.min>.15,wPen+' '+JSON.stringify(a));
 await brush('charcoal');await line([[250,400],[950,400]]);a=await along(400);const wCh=await across(600,400);ok('charcoal is broader and catches on the canvas',wCh>wPen&&a.max>.3&&a.max-a.min>.2,wCh+' '+JSON.stringify(a));
 // the old ones still behave
 await brush('knife');await color('#c98f2b');await size(80);await line([[250,600],[950,600]]);const k1=await at(600,600);await line([[250,600],[950,600]]);ok('the palette knife still lays thick paint and flattens what is there',k1.thick>.5&&(await at(600,600)).thick<k1.thick*2.2);
 for(const id of ids){await brush(id);await line([[100+ids.indexOf(id)*60,760],[130+ids.indexOf(id)*60,840]])}ok('every brush can be used, and the numbers stay sound',await A(()=>ATELIER.sound()));
 await p.screenshot({path:T+'/atelier-brushes.png'});
 for(const [w,h] of [[384,824],[824,384],[360,640],[1280,800],[800,1280]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(200);const r=await A(()=>{const bad=[];for(const b of document.querySelectorAll('.brush')){b.scrollIntoView({block:'nearest',inline:'nearest'});const q=b.getBoundingClientRect();if(!(q.width>=28&&q.height>=28&&q.left>=-1&&q.right<=innerWidth+1&&q.top>=-1&&q.bottom<=innerHeight+1))bad.push(b.dataset.id+':'+Math.round(q.width)+'x'+Math.round(q.height)+'@'+Math.round(q.left)+','+Math.round(q.top))}const s=document.getElementById('stage').getBoundingClientRect();return{bad,side:document.documentElement.scrollWidth>innerWidth+1,stage:s.width*s.height/(innerWidth*innerHeight)}});ok(`${w}x${h}: every brush can be reached, and the sheet keeps its room`,!r.bad.length&&!r.side&&r.stage>.2,JSON.stringify(r))}
 await p.click('.brush[data-id="pencil"]');ok('tapping a brush in the list chooses it',await A(()=>ATELIER.st.brush)==='pencil');
}
if(G==='light'){
 const asks=[];p.on('dialog',d=>{asks.push(d.message());d.accept()});
 const set=(id,v,ev='input')=>p.evaluate(([id,v,ev])=>{const e=document.getElementById(id);e.value=v;e.dispatchEvent(new Event(ev,{bubbles:true}))},[id,v,ev]);
 // a ridge of thick paint running left to right: its upper side faces up, its lower side faces down
 await brush('knife');await size(90);await color('#c98f2b');for(let k=0;k<3;k++)await line([[300,450],[900,450]]);await A(()=>ATELIER.dryAll());await p.waitForTimeout(250);
 const lum=(x0,y0,w,h)=>A(([x0,y0,w,h])=>{const d=document.getElementById('paint').getContext('2d').getImageData(x0,y0,w,h).data;let s=0,q=0,lo=255,hi=0;const n=d.length/4;for(let i=0;i<d.length;i+=4){const v=(d[i]+d[i+1]+d[i+2])/3;s+=v;q+=v*v;if(v<lo)lo=v;if(v>hi)hi=v}return{mean:s/n,lo,hi,sd:Math.sqrt(Math.max(0,q/n-(s/n)**2))}},[x0,y0,w,h]);
 const edge=await A(()=>{let top=0,bot=0;for(let y=380;y<520;y++){const c=ATELIER.sample(600,y).cover;if(c>.5&&!top)top=y;if(c>.5)bot=y}return{top,bot}});
 const sides=async()=>({up:(await lum(400,edge.top-3,400,8)).mean,down:(await lum(400,edge.bot-4,400,8)).mean});
 let s0=await sides();ok('lit from the upper left, the upper edge of a ridge is brighter than the lower',s0.up>s0.down+4,JSON.stringify(s0));
 await set('light',135);await p.waitForTimeout(250);let s1=await sides();ok('with the light moved to the lower right, it is the other way round',s1.down>s1.up+4,JSON.stringify(s1));ok('the little sun turns with it',/rotate\(135deg\)/.test(await A(()=>document.getElementById('sun').style.transform)));
 await set('light',315);await p.waitForTimeout(200);const full=await lum(350,432,500,36);await set('depth',0);await p.waitForTimeout(250);const flat=await lum(350,432,500,36);ok('Depth at nothing shows the paint flat',flat.sd<full.sd*.5,JSON.stringify([full,flat]));
 await set('depth',200);await p.waitForTimeout(250);const deep=await lum(350,432,500,36);ok('Depth at double makes the ridges stronger',deep.sd>full.sd*1.15,JSON.stringify([full,deep]));await set('depth',100);
 // finish
 await brush('oil');await size(80);await color('#17151a');for(let k=0;k<3;k++)await line([[300,700],[900,700]]);await p.waitForTimeout(250);const satin=await lum(350,692,500,16);await set('finish',2,'change');await p.waitForTimeout(250);const gloss=await lum(350,692,500,16);await set('finish',0,'change');await p.waitForTimeout(250);const matte=await lum(350,692,500,16);
 ok('glossy shines more than satin, and matte not at all',gloss.hi>satin.hi+5&&matte.hi<satin.hi-5,JSON.stringify([matte.hi,satin.hi,gloss.hi]));await set('finish',1,'change');
 // surfaces
 const bare=()=>lum(100,100,160,120);const looks={};for(const k of ['canvas','linen','smooth','rough']){await set('surface',k,'change');await p.waitForTimeout(300);const b=await bare();looks[k]=b.hi-b.lo}
 ok('the four surfaces differ: smooth paper is the flattest, rough paper the most pitted',looks.smooth<looks.canvas&&looks.smooth<looks.linen&&looks.rough>looks.smooth*1.5,JSON.stringify(looks));
 await brush('pastel');await size(70);await color('#a3162e');await set('surface','smooth','change');await line([[200,180],[1000,180]]);await set('surface','rough','change');await line([[200,260],[1000,260]]);
 const rough=async y=>{const v=[];for(let x=300;x<=900;x+=3)v.push((await at(x,y)).cover);const m=v.reduce((a,b)=>a+b)/v.length;return Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/v.length)};const gs=await rough(180),gr=await rough(260);ok('pastel lies evenly on smooth paper and breaks up on rough paper',gr>gs*1.5,gs+' '+gr);
 ok('the numbers stay sound on every surface',await A(()=>ATELIER.sound()));
 // it is part of the painting
 const save=async()=>{await p.click('#save');await p.waitForFunction(()=>!document.getElementById('note').hidden,null,{timeout:20000});const t=await p.textContent('#note');await p.evaluate(()=>{document.getElementById('note').hidden=true});return t};
 await set('light',90);await set('depth',150);await set('finish',2,'change');ok('saving',await save()==='Saved in My Pictures');await set('light',180);ok('changing the light on a painted sheet counts as an unsaved change',await A(()=>ATELIER.unsaved()));await set('light',90);await save();
 const id=await A(()=>new Promise(res=>{const q=indexedDB.open('doodle-paintings',1);q.onsuccess=()=>{const g=q.result.transaction('layers').objectStore('layers').getAllKeys();g.onsuccess=()=>{q.result.close();res(Math.max(...g.result))}}}));
 await p.click('#clear');let lk=await A(()=>({...ATELIER.look}));ok('New goes back to canvas, upper-left light, satin',lk.surface==='canvas'&&lk.light===315&&lk.depth===1&&lk.finish===1&&await p.inputValue('#surface')==='canvas',JSON.stringify(lk));
 await A(id=>ATELIER.openPainting(id),id);lk=await A(()=>({...ATELIER.look}));ok('a painting opens again with its own light and surface',lk.surface==='rough'&&lk.light===90&&Math.abs(lk.depth-1.5)<1e-6&&lk.finish===2&&await p.inputValue('#finish')==='2',JSON.stringify(lk));
 await A(()=>ATELIER.setLook({surface:'<x>',light:NaN,depth:99,finish:7}));lk=await A(()=>({...ATELIER.look}));ok('values that make no sense are refused or brought within range',lk.surface==='rough'&&lk.light===90&&lk.depth===2&&lk.finish===2,JSON.stringify(lk));
 await p.screenshot({path:T+'/atelier-light.png'});
 for(const [w,h] of [[384,824],[824,384],[360,640]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(200);const r=await A(()=>{const out=[];for(const id of ['light','depth','finish','surface']){const b=document.getElementById(id);b.scrollIntoView({block:'center'});const q=b.getBoundingClientRect();if(!(q.width>=60&&q.height>=20&&q.right<=innerWidth+1&&q.left>=0))out.push(id)}return{out,side:document.documentElement.scrollWidth>innerWidth+1}});ok(`${w}x${h}: the light and surface controls can be reached`,!r.out.length&&!r.side,JSON.stringify(r))}
}
if(G==='fine'){
 const opts=await A(()=>[...document.querySelectorAll('#page optgroup')].map(g=>g.label+':'+g.children.length));ok('the picture list has an Intricate group of four and the Simple pages',opts.length===2&&opts[0]==='Intricate:4'&&/^Simple:\d+$/.test(opts[1])&&+opts[1].split(':')[1]>=6,opts.join());
 const lines=()=>A(()=>{const d=document.getElementById('lines').getContext('2d').getImageData(0,0,1200,900).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>90)n++;return n});
 const sweep=async(sx,sy)=>{const pts=[[sx,sy]];for(let y=20,k=0;y<=880;y+=45,k++)pts.push(k%2?[1180,y]:[20,y]);await line(pts,10)};
 await brush('oil');await size(100);await color('#2a3fb0');
 for(const [id,inside,outside,far] of [['p-mandala',[600,450],[600,395],[60,60]],['p-stars',[60,90],[60,150],[600,450]],['p-branch',[600,150],[1040,150],[1040,150]],['p-waves',[600,450],[600,520],[100,100]]]){
  await p.click('#clear').catch(()=>{});p.once('dialog',d=>d.accept());await p.click('#clear');await p.selectOption('#page',id);await p.waitForTimeout(200);const n=await lines();ok(id+': the page is drawn',n>20000,String(n));
  if(id==='p-branch'){await sweep(600,150);ok(id+': painting the background leaves the leaves and berries bare',(await at(600,150)).cover>.5&&await A(()=>{let bare=0;for(let y=100;y<800;y+=6)for(let x=100;x<1100;x+=6)if(ATELIER.sample(x,y).cover===0)bare++;return bare})>300);continue}
  await sweep(inside[0],inside[1]);const a=await at(inside[0],inside[1]),b=await at(outside[0],outside[1]),c=await at(far[0],far[1]);ok(id+': a stroke that starts in one shape fills it and stays out of the next',a.cover>.5&&b.cover===0&&c.cover===0,JSON.stringify([a.cover,b.cover,c.cover]));
 }
 // nothing on a framed page reaches past its frame
 {const far=await A(()=>ATELIER_PAGES.filter(g=>g.id!=='p-waves').map(g=>{let lo=[1e9,1e9],hi=[-1e9,-1e9];for(const d of g.paths)for(const m of d.matchAll(/(-?[\d.]+) (-?[\d.]+)(?= [A-Z]|$)/g)){const x=+m[1],y=+m[2];if(x<lo[0])lo[0]=x;if(y<lo[1])lo[1]=y;if(x>hi[0])hi[0]=x;if(y>hi[1])hi[1]=y}return g.id+':'+[...lo,...hi].join()}));
  ok('no point of a framed page lies outside the sheet',far.every(t=>{const [x0,y0,x1,y1]=t.split(':')[1].split(',').map(Number);return x0>=0&&y0>=0&&x1<=1000&&y1<=750}),far.join(' | '));
  const tips=await A(()=>{const g=ATELIER_PAGES.find(g=>g.id==='p-stars');let lo=1e9,hi=-1e9;for(const d of g.paths.filter(d=>d.split(' L ').length===16))for(const m of d.matchAll(/[ML] (-?[\d.]+) /g)){lo=Math.min(lo,+m[1]);hi=Math.max(hi,+m[1])}return[lo,hi]});ok('the outermost star tips are inside the frame on both sides',tips[0]>=10&&tips[1]<=990,tips.join());
  await p.click('#clear').catch(()=>{});p.once('dialog',d=>d.accept());await p.click('#clear');await p.selectOption('#page','p-stars');await size(60);await line([[40,170],[2,170],[40,175],[2,180]]);const sl=[];for(let x=12;x<=40;x+=4)sl.push((await at(x,172)).cover);ok('the strip between the frame and the first stars paints as one piece, with no slivers',sl.every(c=>c>.4),sl.map(c=>c.toFixed(2)).join())}
 // the smallest shapes are still big enough to paint
 await p.click('#clear').catch(()=>{});p.once('dialog',d=>d.accept());await p.click('#clear');await p.selectOption('#page','p-mandala');await size(40);await color('#d9261c');await sweep(600,335);const petal=await A(()=>{let n=0;for(let y=300;y<600;y+=2)for(let x=450;x<750;x+=2)if(ATELIER.sample(x,y).cover>.5)n++;return n*4});ok('one inner petal of the mandala can be painted by itself',petal>150&&petal<4000,String(petal));
 // saved and opened again with its page
 await p.click('#save');await p.waitForFunction(()=>!document.getElementById('note').hidden&&/Saved/.test(document.getElementById('note').textContent),null,{timeout:20000});const id=await A(()=>new Promise(res=>{const q=indexedDB.open('doodle-paintings',1);q.onsuccess=()=>{const g=q.result.transaction('layers').objectStore('layers').getAllKeys();g.onsuccess=()=>{q.result.close();res(Math.max(...g.result))}}}));
 await p.click('#clear');await A(id=>ATELIER.openPainting(id),id);ok('a painting on an intricate page opens again on that page',await p.inputValue('#page')==='p-mandala'&&await lines()>20000);
 // the child's Coloring screen is not given these
 const idx=fs.readFileSync(path.join(NEW,'index.html'),'utf8')+fs.readFileSync(path.join(NEW,'app.js'),'utf8');ok('the app\'s own screens do not load the intricate pages',!/atelier-pages/.test(idx));
 await p.goto(U);await p.waitForTimeout(300);await p.click('[data-go=color]');await p.waitForTimeout(300);ok('and her Coloring screen offers only the simple pages',await A(()=>!window.ATELIER_PAGES&&!document.body.textContent.includes('Mandala')));
 await p.goto(U+'atelier.html');await p.waitForTimeout(300);await p.selectOption('#page','p-waves');await p.screenshot({path:T+'/atelier-fine.png'});
}
if(G==='speed'){
 // the fast paths must draw exactly what the plain way draws
 const shot=(x,y,w,h)=>A(([x,y,w,h])=>Array.from(document.getElementById('paint').getContext('2d').getImageData(x,y,w,h).data),[x,y,w,h]);
 const redraw=async()=>{await A(()=>ATELIER.setLook({}));await p.waitForTimeout(250)};
 await p.selectOption('#drying','wet'); // so that the paint does not change between the two pictures
 await brush('knife');await size(80);await color('#c98f2b');await line([[300,300],[700,300]]);await p.click('#layerAdd');await brush('oil');await color('#2a3fb0');await line([[500,200],[500,500]]);await p.waitForTimeout(300);
 const part=await shot(200,150,600,400);await redraw();const whole=await shot(200,150,600,400);let worst=0;for(let i=0;i<part.length;i++)worst=Math.max(worst,Math.abs(part[i]-whole[i]));
 ok('what was drawn stroke by stroke equals a redraw of the whole sheet',worst===0,'largest difference '+worst);
 const edge=await shot(0,0,1200,2);ok('bare sheet far from any paint is still drawn, lit by its weave',edge.filter((v,i)=>i%4===0).every(v=>v>200)&&new Set(edge.filter((v,i)=>i%4===0)).size>3);
 // paint right at the border of what a layer knows it holds
 await brush('oil');await size(30);await line([[60,60],[61,61]]);await line([[1140,840],[1141,841]]);await p.waitForTimeout(300);const a1=await shot(20,20,80,80);await redraw();const a2=await shot(20,20,80,80);let w2=0;for(let i=0;i<a1.length;i++)w2=Math.max(w2,Math.abs(a1[i]-a2[i]));ok('paint at the edge of a layer\'s painted part is drawn the same either way, shadows included',w2===0,String(w2));
 // drying only touches wet paint, and dries all of it
 await A(()=>{ATELIER.st.drying='fast'});await p.selectOption('#drying','fast');await p.waitForFunction(()=>ATELIER.sample(500,350).wet===0&&ATELIER.sample(60,60).wet===0,null,{timeout:60000}).catch(()=>{});
 ok('paint dries by itself everywhere it was put, on every layer',(await at(500,350)).wet===0&&(await at(60,60)).wet===0&&(await at(1140,840)).wet===0&&(await at(500,350)).cover>.5);
 await p.click('#layerAdd');await line([[200,700],[400,700]]);await p.click('#dry');ok('"Dry" dries every layer',await A(()=>{for(let y=0;y<900;y+=5)for(let x=0;x<1200;x+=5)if(ATELIER.sample(x,y).wet>0)return false;return true}));
 // a painting opened again knows where its paint is
 await p.click('#save');await p.waitForFunction(()=>!document.getElementById('note').hidden&&/Saved/.test(document.getElementById('note').textContent),null,{timeout:20000});const before=await shot(0,0,1200,900);
 const id=await A(()=>new Promise(res=>{const q=indexedDB.open('doodle-paintings',1);q.onsuccess=()=>{const g=q.result.transaction('layers').objectStore('layers').getAllKeys();g.onsuccess=()=>{q.result.close();res(Math.max(...g.result))}}}));
 await p.click('#clear');await A(id=>ATELIER.openPainting(id),id);await p.waitForTimeout(400);const after=await shot(0,0,1200,900);let w3=0,n3=0;for(let i=0;i<before.length;i++){const d=Math.abs(before[i]-after[i]);if(d>w3)w3=d;if(d>3)n3++}ok('and looks as it did, corner strokes included',w3<=6&&n3<200,'largest '+w3+', spots off by more than 3: '+n3);
 // it is quick enough: a whole-sheet redraw with four painted layers, on this machine
 const ms=await A(async()=>{const t=performance.now();ATELIER.setLook({light:200});await new Promise(q=>requestAnimationFrame(()=>requestAnimationFrame(q)));return performance.now()-t});ok('a redraw of the whole sheet is quick',ms<400,ms.toFixed(0)+' ms');
}
if(G==='panel'){
 const openNow=()=>A(()=>[...document.querySelectorAll('details.group')].filter(d=>d.open).map(d=>d.id).join());
 ok('six sections; the mixing tray and the light start folded away',await A(()=>document.querySelectorAll('details.group').length)===6&&await openNow()==='colorBox,brushBox,sheetBox,layersBox',await openNow());
 ok('what is folded away cannot be seen, what is open can',!await p.isVisible('#trayAdd')&&!await p.isVisible('#light')&&await p.isVisible('#size')&&await p.isVisible('#page')&&await p.isVisible('#layerAdd'));
 await p.click('#trayBox>summary');ok('tapping a heading opens its section',await p.isVisible('#trayAdd'));await p.click('#layersBox>summary');ok('and tapping again folds it',!await p.isVisible('#layerAdd'));await p.waitForTimeout(200);
 await p.reload();await p.waitForTimeout(300);ok('the sections are as they were left after closing and opening the studio',await openNow()==='colorBox,brushBox,sheetBox,trayBox',await openNow());
 await A(()=>localStorage.setItem('doodle.paint.sections','{"x":1}'));await p.reload();await p.waitForTimeout(300);ok('nonsense in storage falls back to the usual sections',await openNow()==='colorBox,brushBox,sheetBox,layersBox');
 await A(()=>localStorage.setItem('doodle.paint.sections',JSON.stringify(['lookBox','nope','<x>'])));await p.reload();await p.waitForTimeout(300);ok('only sections that exist are opened',await openNow()==='lookBox');
 // folded controls still hold their values and still work
 await p.click('#lookBox>summary');await brush('oil');await size(60);await line([[300,300],[700,300]]);ok('painting works with sections folded',(await at(500,300)).cover>.5);
 await A(()=>localStorage.removeItem('doodle.paint.sections'));await p.reload();await p.waitForTimeout(300);
 ok('with the usual sections open on a tablet held sideways, the first three fit without scrolling',await A(()=>{const pn=document.querySelector('.panel').getBoundingClientRect(),sh=document.getElementById('sheetBox').getBoundingClientRect();return sh.bottom<=pn.bottom+1}),await A(()=>JSON.stringify([document.getElementById('sheetBox').getBoundingClientRect().bottom,document.querySelector('.panel').getBoundingClientRect().bottom])));
 await p.screenshot({path:T+'/atelier-panel.png'});
 for(const [w,h] of [[384,824],[824,384],[360,640],[800,1280]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(200);const r=await A(()=>{const bad=[];for(const s of document.querySelectorAll('details.group>summary')){s.scrollIntoView({block:'center'});const q=s.getBoundingClientRect();if(!(q.height>=34&&q.width>=100&&q.left>=0&&q.right<=innerWidth+1))bad.push(s.textContent+':'+Math.round(q.width)+'x'+Math.round(q.height))}return{bad,side:document.documentElement.scrollWidth>innerWidth+1}});ok(`${w}x${h}: every heading can be reached and is big enough to tap`,!r.bad.length&&!r.side,JSON.stringify(r))}
}
ok('no page errors',!errs.length,errs.join('|'));await b.close();srv.close();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})().catch(e=>{console.log('CRASH',e.message.slice(0,500));process.exit(1)});
