// Duo step D1: two sheets, one order. No network: the test bench in tests/duo/ joins two sessions with a pretend link.
// Usage: node duo.js <order|rough|rules>
const { chromium } = require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const G=process.argv[2], ROOT=path.join(__dirname,'..');
let fail=0;const ok=(n,c,x='')=>{if(!c)fail++;console.log((c?'PASS ':'FAIL ')+n,c?'':x)};
const srv=http.createServer((q,r)=>{let f=path.join(ROOT,q.url.split('?')[0]);if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'cache-control':'no-store','content-type':{'.html':'text/html','.js':'text/javascript'}[path.extname(f)]||'text/plain'});r.end(d)})});
(async()=>{await new Promise(r=>srv.listen(0,r));const b=await chromium.launch();const p=await b.newPage({viewport:{width:1100,height:500}});
const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.goto(`http://localhost:${srv.address().port}/tests/duo/`);
const w=t=>p.waitForTimeout(t), ev=(f,a)=>p.evaluate(f,a);
const look=async()=>({h:await ev(()=>look('host')),g:await ev(()=>look('guest'))});
const same=async()=>{const {h,g}=await look();return h.order===g.order&&h.picture===g.picture};
const settle=async(ms=6000)=>{const t=Date.now();while(Date.now()-t<ms){if(await same()&&await ev(()=>look('host').stats.known===look('host').stats.painted&&look('guest').stats.known===look('guest').stats.painted))return true;await w(100)}return false};
const net=o=>ev(o=>Object.assign(net,o),o), fresh=()=>ev(()=>start());
const line=(x1,y1,x2,y2,n=20)=>Array.from({length:n+1},(_,i)=>[x1+(x2-x1)*i/n,y1+(y2-y1)*i/n]);
const RED='#e63946',BLUE='#3a86ff',rgb={[RED]:'230,57,70,255',[BLUE]:'58,134,255,255'};
if(G==='order'){
 await ev(l=>draw('host','#e63946',14,l),line(100,100,600,400));ok('a host stroke reaches the guest',await settle());let s=await look();ok('one stroke in the picture on both',s.h.order==='h0'&&s.g.order==='h0',JSON.stringify(s));
 await ev(l=>draw('guest','#3a86ff',14,l),line(100,400,600,100));ok('a guest stroke reaches the host',await settle());s=await look();ok('the host numbered it second',s.h.order==='h0,g0'&&s.g.order==='h0,g0',s.h.order+' / '+s.g.order);
 ok('where they cross, both show the later one on top',(await ev(()=>at('host',350,250)))===rgb[BLUE]&&(await ev(()=>at('guest',350,250)))===rgb[BLUE]);
 // both draw across each other at the same moment, on a slow link, many times
 await fresh();await net({delay:[20,160]});let agree=true,tops=new Set();
 for(let i=0;i<8;i++){const y=80+i*100;await ev(([a,b2])=>Promise.all([draw('host','#e63946',28,a,6),draw('guest','#3a86ff',28,b2,6)]),[line(100,y,1100,y+60,24),line(1100,y,100,y+60,24)]);}
 ok('crossing at the same moment: both end the same',await settle(9000));s=await look();ok('16 strokes, same order on both',s.h.order.split(',').length===16&&s.h.order===s.g.order,s.h.order+' / '+s.g.order);
 for(let i=0;i<8;i++){const y=80+i*100+30;const a=await ev(y=>at('host',600,y),y),c=await ev(y=>at('guest',600,y),y);if(a!==c)agree=false;tops.add(a)}ok('every crossing has the same color on top on both',agree&&[...tops].every(v=>v===rgb[RED]||v===rgb[BLUE]),[...tops].join(' '));
 await p.screenshot({path:process.env.OUT+'/duo-crossing.png'});
 ok('a new session starts empty and sends nothing',await ev(()=>{start();return look('host').order===''&&look('guest').order===''&&log.sent.length===0&&look('host').picture===look('guest').picture}));
}
if(G==='rough'){
 const scribble=async(n)=>{for(let i=0;i<n;i++){const y=60+i*40;await ev(([a,b2])=>Promise.all([draw('host','#e63946',14,a,3),draw('guest','#3a86ff',14,b2,3)]),[line(50,y,1150,y+200,30),line(1150,y,50,y+200,30)])}};
 await net({delay:[0,120],dup:0.6});await scribble(8);ok('every message sent twice at random: both end the same',await settle(9000));let s=await look();ok('no stroke counted twice',new Set(s.h.order.split(',')).size===16&&s.h.order===s.g.order,s.h.order);ok('doubles were noticed and ignored',s.h.stats.doubles+s.g.stats.doubles>0&&s.h.stats.refused===0&&s.g.stats.refused===0,JSON.stringify([s.h.stats,s.g.stats]));
 await fresh();await net({delay:[0,400],dup:0});await scribble(8);ok('messages arriving out of order: both end the same',await settle(12000));s=await look();ok('all 16 strokes there',s.h.order.split(',').length===16&&s.h.order===s.g.order,s.h.order+' / '+s.g.order);
 await fresh();await net({delay:[0,60],drop:0.25});await scribble(8);await net({drop:0.1});ok('a quarter of the messages lost: asked again until both end the same',await settle(25000));s=await look();ok('all 16 strokes there after repair',s.h.order.split(',').length===16&&s.h.order===s.g.order&&s.h.stats.askedAgain+s.g.stats.askedAgain>0,JSON.stringify([s.h.order,s.g.order,s.h.stats,s.g.stats]));
 // a stroke cut off halfway, and the link going down
 await fresh();await net({delay:[0,0],drop:0});await ev(l=>draw('host','#e63946',14,l),line(100,100,600,100));await settle();
 await ev(l=>draw('guest','#3a86ff',14,l,0,false),line(100,300,600,300));await w(200);ok('the host sees the unfinished stroke only as a preview',(await ev(()=>at('host',300,300)))==='0,0,0,0'&&(await ev(()=>at('host',300,300,'paintPreviews')))===rgb[BLUE]);
 await net({down:true});await ev(()=>{sides.host.s.close();sides.guest.s.close()});s=await look();
 ok('link lost: the host keeps the agreed picture, without the half stroke',s.h.order==='h0'&&(await ev(()=>at('host',300,300,'paintForSave')))==='0,0,0,0'&&(await ev(()=>at('host',300,100,'paintForSave')))===rgb[RED]);
 ok('link lost: the guest keeps its own stroke for saving',(await ev(()=>at('guest',300,300,'paintForSave')))===rgb[BLUE]&&(await ev(()=>at('guest',300,100,'paintForSave')))===rgb[RED]);
 ok('after closing, nothing is sent or accepted',await ev(()=>{const n=log.sent.length;const a=sides.host.s.begin('#e63946',14,10,10);const r=sides.host.s.receive(JSON.stringify({t:'b',id:'g9',c:'#3a86ff',w:14,x:5,y:5}));return a===false&&r===false&&log.sent.length===n}));
 // saving while a stroke is still waiting for its number
 await fresh();await net({down:false,delay:[600,600]});await ev(l=>draw('guest','#3a86ff',14,l),line(100,500,600,500));
 ok('save keeps my stroke even before it is numbered',(await ev(()=>at('guest',300,500)))==='0,0,0,0'&&(await ev(()=>at('guest',300,500,'paintForSave')))===rgb[BLUE]);ok('the other side does not save a stroke that is not agreed yet',(await ev(()=>at('host',300,500,'paintForSave')))==='0,0,0,0');await net({delay:[0,0]});ok('then both agree',await settle(5000)&&(await ev(()=>at('host',300,500)))===rgb[BLUE]);
}
if(G==='rules'){
 await ev(l=>draw('host','#e63946',14,l),line(100,100,600,100));await settle();const before=await look();
 // everything here must be refused: never drawn, never an error, and the picture stays as it was
 const bad=await ev(()=>{const g=sides.guest.s,h=sides.host.s,J=JSON.stringify,big=Array.from({length:82},(_,i)=>i);const tries={
  'not JSON':[g,'hello'],'a list':[g,'[1,2]'],'unknown kind':[g,J({t:'x',id:'h5'})],'free text':[g,J({t:'say',text:'hi'})],
  'too long':[g,J({t:'b',id:'h5',c:'#e63946',w:14,x:1,y:1,pad:'x'.repeat(3000)})],
  'my own letter used by the other side':[g,J({t:'b',id:'g5',c:'#e63946',w:14,x:1,y:1})],
  'bad color':[g,J({t:'b',id:'h5',c:'red',w:14,x:1,y:1})],'a url as color':[g,J({t:'b',id:'h5',c:'url(x)',w:14,x:1,y:1})],'width not offered':[g,J({t:'b',id:'h5',c:'#e63946',w:500,x:1,y:1})],
  'off the paper':[g,J({t:'b',id:'h5',c:'#e63946',w:14,x:-5,y:99999})],'not a number':[g,J({t:'b',id:'h5',c:'#e63946',w:14,x:'1',y:1})],
  'too many points at once':[g,J({t:'p',id:'h0',i:21,d:big})],'point off the paper':[g,J({t:'p',id:'h0',i:21,d:[5,5,-1,5]})],'odd number of values':[g,J({t:'p',id:'h0',i:21,d:[5,5,6]})],
  'a guest numbering strokes':[h,J({t:'c',id:'g0',n:0})],'a second place for one stroke':[g,J({t:'c',id:'h0',n:3})],'another stroke in a taken place':[g,J({t:'c',id:'h7',n:0})],'a place for a stroke of mine I never drew':[g,J({t:'c',id:'g44',n:1})],
  'asking for a stroke that is not mine to send':[h,J({t:'n',id:'g0'})],'a host asked by a host':[g,J({t:'q',n:0})],'a huge number':[h,J({t:'q',n:1e9})]};
  const out={};for(const k in tries){let r;try{r=tries[k][0].receive(tries[k][1])}catch(e){r='threw '+e.message}out[k]=r}return out});
 for(const k in bad)ok('refused: '+k,bad[k]===false,String(bad[k]));
 await w(300);const after=await look();ok('nothing of that was drawn',before.h.picture===after.h.picture&&before.g.picture===after.g.picture&&after.h.order==='h0'&&after.g.order==='h0');ok('and each refusal was counted',after.g.stats.refused+after.h.stats.refused===Object.keys(bad).length,JSON.stringify([after.h.stats,after.g.stats]));
 ok('my own crayon follows the same rules',await ev(()=>{const g=sides.guest.s;return g.begin('red',14,5,5)===false&&g.begin('#3a86ff',500,5,5)===false&&g.begin('#3a86ff',14,-5,5)===false}));
 // a stroke's number arriving before the stroke itself must not leave it half in, half out
 const early=await ev(()=>{start();net.down=true;const g=sides.guest.s,J=JSON.stringify;for(let i=0;i<40;i++){const id='h'+i,y=20+i*20;g.receive(J({t:'c',id,n:i}));g.receive(J({t:'b',id,c:'#e63946',w:14,x:100,y}));g.receive(J({t:'p',id,i:1,d:[600,y]}));g.receive(J({t:'e',id,k:2}))}
  const more=g.receive(J({t:'b',id:'h40',c:'#e63946',w:14,x:100,y:850}));const st=g.stats;net.down=false;return{painted:st.painted,known:st.known,more,order:g.numbered.length,preview:at('guest',300,20,'paintPreviews'),picture:at('guest',300,20)}});
 ok('number first, stroke after: all 40 are in the picture once',early.painted===40&&early.order===40&&early.picture==='230,57,70,255'&&early.preview==='0,0,0,0',JSON.stringify(early));ok('and the next stroke is still accepted',early.more===true);await fresh();
 const twice=await ev(()=>{start();net.down=true;const g=sides.guest.s,J=JSON.stringify;const a=g.receive(J({t:'c',id:'h0',n:0})),b2=g.receive(J({t:'c',id:'h0',n:1}));g.receive(J({t:'b',id:'h0',c:'#e63946',w:14,x:100,y:100}));g.receive(J({t:'e',id:'h0',k:1}));const r={a,b2,order:g.numbered.join(','),refused:g.stats.refused};net.down=false;return r});
 ok('refused: a second place for a stroke that has not arrived yet',twice.a===true&&twice.b2===false&&twice.order==='h0'&&twice.refused===1,JSON.stringify(twice));await fresh();
 // too much, too fast: the app must not freeze or grow without end
 const flood=await ev(()=>{const h=sides.host.s,J=JSON.stringify;let acc=0;const t=performance.now();for(let i=0;i<3000;i++){if(h.receive(J({t:'b',id:'g'+(100+i),c:'#3a86ff',w:14,x:5,y:5})))acc++;h.receive(J({t:'e',id:'g'+(100+i),k:1}))}return{acc,ms:performance.now()-t,known:h.stats.known}});
 ok('3000 strokes at once: only a few accepted, quickly',flood.acc<=60&&flood.ms<1500,JSON.stringify(flood));
 const long=await ev(()=>{start();const g=sides.guest.s;g.begin('#3a86ff',14,5,5);for(let i=0;i<8000;i++)g.point(5+i%1000,5+(i%7));g.end();return new Promise(r=>setTimeout(()=>r({order:look('host').order,same:look('host').picture===look('guest').picture,sent:log.sent.length,longest:Math.max(...log.sent.map(s=>s.length))}),600))});
 ok('an endless stroke stops at the limit and still matches',long.order==='g0'&&long.same,JSON.stringify(long));ok('no message is over the size limit',long.longest<=2000,long.longest);
 const only=await ev(()=>log.sent.every(s=>{const m=JSON.parse(s);return Object.keys(m).every(k=>'t id c w x y r i d k n'.split(' ').includes(k))&&['b','p','e','c','n','q'].includes(m.t)}));ok('messages carry only kind, id, color, width, points and numbers',only);
 {const rd=f=>fs.readFileSync(path.join(ROOT,'drawing-studio',f),'utf8'),sw=rd('sw.js');
 ok('the app does not load any Duo file yet',!/duo/i.test(rd('index.html'))&&!/duo/i.test(rd('app.js'))&&!/duo/i.test(rd('atelier.html'))&&!/duo/i.test(rd('atelier.js')));
 // the offline worker names Duo only to keep away from it: nothing of Duo is in its list of files
 ok('no Duo file is in the offline list',!/duo/i.test(sw.split('FILES')[1].split(';')[0])&&/pathname\.includes\('\/duo-'\)\s*\|\|[^;]*\) return;/.test(sw))}
 ok('the Duo file has no network code',!/fetch\(|XMLHttpRequest|WebSocket|RTCPeer|sendBeacon|EventSource|localStorage|indexedDB/.test(fs.readFileSync(path.join(ROOT,'drawing-studio/duo.js'),'utf8')));
}
ok('no page errors',!errs.length,errs.join('|'));await b.close();srv.close();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})().catch(e=>{console.log('CRASH',e.message.slice(0,400));process.exit(1)});
