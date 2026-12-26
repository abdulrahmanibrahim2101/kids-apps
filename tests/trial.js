// Duo step D2b: the grown-ups' connection test. Two browser windows, a local copy of the pairing service
// with a pretend store, and a real WebRTC link between the windows. Usage: node trial.js <flow|refuse|edge|slow>
const { chromium } = require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const G=process.argv[2], ROOT=path.join(__dirname,'..'), T=process.env.OUT;
let fail=0;const ok=(n,c,x='')=>{if(!c)fail++;console.log((c?'PASS ':'FAIL ')+n,c?'':x)};
function memory(){const m=new Map(),live=k=>{const e=m.get(k);if(e&&e.exp<=Date.now()){m.delete(k);return null}return e||null};
 const run=(c,...a)=>{a=a.map(String);if(c==='GET'){const e=live(a[0]);return e?e.v:null}if(c==='SET'){const nx=a.includes('NX'),i=a.indexOf('EX');if(nx&&live(a[0]))return null;m.set(a[0],{v:a[1],exp:i<0?Infinity:Date.now()+a[i+1]*1000});return'OK'}
  if(c==='DEL'){let n=0;for(const k of a)if(live(k)){m.delete(k);n++}return n}if(c==='INCR'){const e=live(a[0]);const v=(e?+e.v:0)+1;m.set(a[0],{v:String(v),exp:e?e.exp:Infinity});return v}
  if(c==='EXPIRE'){const e=live(a[0]);if(!e)return 0;if(a[2]==='NX'&&e.exp!==Infinity)return 0;e.exp=Date.now()+a[1]*1000;return 1}if(c==='TTL'){const e=live(a[0]);return!e?-2:e.exp===Infinity?-1:Math.ceil((e.exp-Date.now())/1000)}throw new Error(c)};
 return{keys:p=>[...m.keys()].filter(k=>live(k)&&k.startsWith(p)),async cmd(c,...a){return run(c,...a)},async multi(l){return l.map(x=>run(...x))}}}
(async()=>{
 const app=http.createServer((q,r)=>{let f=path.join(ROOT,'drawing-studio',q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'cache-control':'no-store','content-type':{'.html':'text/html','.js':'text/javascript'}[path.extname(f)]||'text/plain'});r.end(d)})});
 await new Promise(r=>app.listen(0,r));const APP=`http://localhost:${app.address().port}`;
 process.env.DUO_ALLOWED_ORIGIN=APP;const handler=require(path.join(ROOT,'duo-service/api/duo.js')),{createCore}=require(path.join(ROOT,'duo-service/lib/core.js'));
 const store=memory(),core=createCore({store,salt:'t'}),seen=[];
 let hop=0; // every request counts as a different source here; the limits have their own tests in service.js
 const svc=http.createServer((q,r)=>{seen.push({method:q.method,url:q.url});q.headers['x-real-ip']='10.1.'+((hop>>8)&255)+'.'+(hop++&255);handler(q,r,core)});await new Promise(r=>svc.listen(0,r));const SVC=`http://localhost:${svc.address().port}/api/duo`;
 const b=await chromium.launch({args:['--disable-features=WebRtcHideLocalIpsWithMdns']});const errs=[];
 // a device: its own browser context, counting every link object it makes and everything it sends
 const device=async(service=SVC,tamper=null,hook=null,clock=false)=>{const cx=await b.newContext({viewport:{width:412,height:915}});
  await cx.addInitScript(()=>{window.__rtc=0;window.__sent=[];const R=window.RTCPeerConnection;window.RTCPeerConnection=function(...a){window.__rtc++;return new R(...a)};window.RTCPeerConnection.prototype=R.prototype;window.RTCPeerConnection.generateCertificate=(...a)=>{window.__cert=(window.__cert||0)+1;return R.generateCertificate(...a)};const s=RTCDataChannel.prototype.send;RTCDataChannel.prototype.send=function(d){window.__sent.push(String(d));return s.call(this,d)}});
  await cx.route('**/duo-config.js',r=>r.fulfill({contentType:'text/javascript',body:`window.DOODLE_DUO={service:'',stun:[]};`}));
  const calls=[];if(service)await cx.route(service,async r=>{const body=JSON.parse(r.request().postData()||'{}');calls.push(body);const act=hook?await hook(body):null;if(act&&act.status)return r.fulfill({status:act.status,contentType:'application/json',headers:{'access-control-allow-origin':APP},body:'{}'}).catch(()=>{});if(!tamper&&!(act&&act.after))return r.continue().catch(()=>{});const res=await r.fetch();let j=await res.json();j=(tamper&&tamper(body,j))||j;if(act&&act.after)await act.after;r.fulfill({response:res,body:JSON.stringify(j)}).catch(()=>{})});
  const p=await cx.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errs.push(e.message));const reqs=[];p.on('request',q=>reqs.push(q.url()));if(clock)await p.clock.install();await p.goto(APP+'/duo-trial.html');await p.waitForTimeout(200);if(service)await p.fill('#svc',service);
  return{p,cx,calls,reqs,text:id=>p.textContent('#'+id),n:()=>p.evaluate(()=>({rtc:window.__rtc,cert:window.__cert||0,sent:window.__sent}))}};
 // every case starts from an empty store: a case that closes its windows right after Stop can cut its own cleanup short,
 // and what it leaves must not be counted against the next case
 const pair=async(o={})=>{const old=[...store.keys('duo:inv:'),...store.keys('duo:tok:'),...store.keys('duo:code:')];if(old.length)await store.cmd('DEL',...old);const h=await device(SVC,o.tamperHost,o.hookHost,o.clockHost),j=await device(SVC,o.tamperJoin,o.hookJoin);await h.p.check('#agree');await h.p.click('#host');await h.p.waitForSelector('#codeShow:not([hidden])');const code=(await h.text('codeShow')).trim();
  await j.p.check('#agree');await j.p.fill('#code',o.code||code);await j.p.click('#join');return{h,j,code}};
 const words=async d=>{await d.p.waitForSelector('#check:not([hidden])');return(await d.text('words')).trim()};
 const until=(d,re)=>d.p.waitForFunction(re=>new RegExp(re).test(document.getElementById('status').textContent),re,{timeout:15000}).then(()=>true,()=>false);
 // the cleanup request is on its way when the screen changes: give it up to three seconds to land
 const emptied=async()=>{for(let i=0;i<30;i++){if(!store.keys('duo:inv:').length&&!store.keys('duo:tok:').length)return true;await new Promise(r=>setTimeout(r,100))}return false};
 if(G==='flow'){
  { const d=await device('');await d.p.check('#agree');await d.p.waitForTimeout(400);const n=await d.n();ok('opened directly, with no service address typed: there is no Start and no Join',!await d.p.isVisible('#choose'));ok('and nothing is made or sent',n.rtc===0&&n.cert===0&&d.reqs.every(u=>u.startsWith(APP)),d.reqs.join());
   await d.p.fill('#svc','http://example.com/api/duo');await d.p.waitForTimeout(200);ok('an address that is not https is not accepted',!await d.p.isVisible('#choose'));
   await d.p.fill('#svc',SVC);await d.p.uncheck('#agree');ok('the address alone, without "I understand", is not enough',!await d.p.isVisible('#choose'));
   await d.p.reload();await d.p.waitForTimeout(200);ok('the address is not kept: after a reload it has to be typed again',await d.p.inputValue('#svc')===''&&!await d.p.isVisible('#choose'));await d.cx.close() }
  { const d=await device();await d.p.waitForTimeout(600);const n=await d.n();ok('before a grown-up taps anything: no request, no key, no link object',n.rtc===0&&n.cert===0&&d.calls.length===0&&d.reqs.every(u=>u.startsWith(APP))&&!await d.p.isVisible('#choose'),JSON.stringify([n,d.reqs]));
   await d.p.check('#agree');await d.p.waitForTimeout(300);ok('agreeing alone sends nothing either',d.calls.length===0&&(await d.n()).cert===0&&await d.p.isVisible('#choose'));await d.cx.close() }
  const {h,j,code}=await pair();ok('the host gets a 6-digit code',/^\d{6}$/.test(code));
  const wh=await words(h),wj=await words(j);ok('both devices show the same three check words',wh===wj&&wh.split('·').length===3,wh+' / '+wj);await h.p.screenshot({path:T+'/trial-words.png'});
  ok('no link object and no connection details before approval',(await h.n()).rtc===0&&(await j.n()).rtc===0&&![...h.calls,...j.calls].some(c=>c.do==='offer'));
  await h.p.click('#same');await h.p.waitForTimeout(2500);ok('one approval alone connects nothing',(await h.n()).rtc===0&&(await j.n()).rtc===0&&![...h.calls,...j.calls].some(c=>c.do==='offer')&&/Waiting for the other grown-up/.test(await h.text('status')),await h.text('status'));
  await j.p.click('#same');ok('after both approve, both say connected',await until(h,'^Connected')&&await until(j,'^Connected'),await h.text('status')+' | '+await j.text('status'));
  await h.p.waitForFunction(()=>/10 of 10 pings/.test(document.getElementById('result').textContent),null,{timeout:15000}).catch(()=>{});const res=await h.text('result');ok('time to connect and delay are shown',/Time to connect: [\d.]+ s/.test(res)&&/about \d+ ms/.test(res),res);await h.p.screenshot({path:T+'/trial-connected.png'});
  const sent=[...(await h.n()).sent,...(await j.n()).sent];ok('only numbered pings ever travel on the link',sent.length>=10&&sent.every(s=>/^\{"t":"p(i|o)ng","n":\d\}$/.test(s)),sent.slice(0,3).join());
  ok('after connecting, the service holds nothing about the pairing',store.keys('duo:inv:').length===0&&store.keys('duo:tok:').length===0,store.keys('duo:').join());
  ok('every service request is a POST with nothing in the web address',seen.every(s=>(s.method==='POST'||s.method==='OPTIONS')&&s.url==='/api/duo'),JSON.stringify(seen.slice(0,3)));
  ok('the code and tokens never appear in any web address',[...h.reqs,...j.reqs].every(u=>!u.includes(code)&&!/[0-9a-f]{32}/.test(u)));
  ok('requests carry only what pairing needs',[...h.calls,...j.calls].every(c=>Object.keys(c).every(k=>['do','commit','code','key','nonce','token','sdp'].includes(k))));
  await h.p.click('#stop');ok('Stop closes the link at once, and the other side is told',await until(h,'^Stopped')&&await until(j,'closed from the other side'),await j.text('status'));
  const calls=h.calls.length;await h.p.waitForTimeout(1500);ok('after Stop nothing more is asked of the service',h.calls.length===calls);
  await h.p.click('#again');ok('Start again returns to the beginning',await h.p.isVisible('#choose')&&!await h.p.isVisible('#run'));
 }
 if(G==='refuse'){
  { const {h,j}=await pair({code:'000000'});ok('a wrong code is refused with a plain message',await until(j,'That code did not work'));ok('and makes no link object',(await j.n()).rtc===0);await h.p.click('#stop');await h.cx.close();await j.cx.close() }
  { const {h,j}=await pair();await words(h);await words(j);await h.p.click('#same');await j.p.click('#differ');ok('"They are different" stops both sides',await until(j,'^Stopped')&&await until(h,'other side stopped'),await h.text('status'));
    ok('no link object was made and no connection details were sent',(await h.n()).rtc===0&&(await j.n()).rtc===0&&![...h.calls,...j.calls].some(c=>c.do==='offer'));ok('and the service wiped the pairing',await emptied());await h.cx.close();await j.cx.close() }
  { const third=await device();const {h,j,code}=await pair();await words(j);await third.p.check('#agree');await third.p.fill('#code',code);await third.p.click('#join');ok('a third device with the same code is refused',await until(third,'That code did not work'));await h.p.click('#stop');for(const d of[h,j,third])await d.cx.close() }
  { // a service that swaps the host's key must be caught by the joiner
    const {h,j}=await pair({tamperJoin:(req,res)=>{if(req.do==='poll'&&res.key&&res.nonce)return{...res,key:res.key.replace(/[0-9A-F]{2}$/,'00')==res.key?res.key.replace(/[0-9A-F]{2}$/,'11'):res.key.replace(/[0-9A-F]{2}$/,'00')}}});
    ok('a swapped host key is caught before any words are shown',await until(j,'did not match'));ok('and no link object is made',(await j.n()).rtc===0);await h.p.click('#stop');await h.cx.close();await j.cx.close() }
  { // connection details that carry a different key than the one approved
    const {h,j}=await pair({tamperJoin:(req,res)=>{if(req.do==='poll'&&res.sdp)return{...res,sdp:res.sdp.replace(/(a=fingerprint:sha-256 )([0-9A-F]{2})/,(m,a,x)=>a+(x==='00'?'11':'00'))}}});
    await words(h);await words(j);await h.p.click('#same');await j.p.click('#same');ok('connection details with another key are refused',await until(j,'did not match'));ok('the joiner never opened a link',(await j.n()).rtc===0);await h.p.click('#stop');await h.cx.close();await j.cx.close() }
  { const {h,j}=await pair();await words(h);await h.p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
    ok('going to the background stops pairing',await until(h,'went to the background'));await j.p.waitForTimeout(2500);ok('and the service wiped it, so the other side stops too',await emptied()&&await until(j,'other side stopped'),await j.text('status'));await h.cx.close();await j.cx.close() }
  const sw=fs.readFileSync(path.join(ROOT,'drawing-studio/sw.js'),'utf8'),idx=fs.readFileSync(path.join(ROOT,'drawing-studio/index.html'),'utf8')+fs.readFileSync(path.join(ROOT,'drawing-studio/app.js'),'utf8');
  ok('the offline worker leaves Duo pages and requests alone',/pathname\.includes\('\/duo-'\)/.test(sw)&&!/duo-(trial|link|config)/.test(sw.split('FILES')[1].split(';')[0]));
  ok('the app she uses does not link to or load the test page',!/duo-trial|duo-link|duo-config/.test(idx));
  ok('no service address is published',/service: ''/.test(fs.readFileSync(path.join(ROOT,'drawing-studio/duo-config.js'),'utf8')));
  ok('the test page does not read a service address from the app settings',!/cfg\.service/.test(fs.readFileSync(path.join(ROOT,'drawing-studio/duo-trial.js'),'utf8')));
 }
 const gate=()=>{let open;const g={held:true,wait:new Promise(r=>open=r),open:()=>{g.held=false;open()}};return g};
 const live=()=>store.keys('duo:inv:').length+store.keys('duo:tok:').length; // the bare code stays reserved until it runs out, pointing at nothing
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 if(G==='edge'){
  // Stop while the first request is still on its way
  { const g=gate(),h=await device(SVC,null,b=>b.do==='invite'?{after:g.wait}:null);await h.p.check('#agree');await h.p.click('#host');await sleep(500);await h.p.click('#stop');ok('Stop before the code arrives: the page stops',await until(h,'^Stopped'));g.open();await sleep(1200);
    ok('and the invitation that then arrives is cancelled at once',h.calls.some(c=>c.do==='cancel')&&await emptied(),JSON.stringify([h.calls.map(c=>c.do),store.keys('duo:')]));ok('and is never shown or polled',!await h.p.isVisible('#codeShow')&&!h.calls.some(c=>c.do==='poll'));await h.cx.close() }
  { const g=gate(),{h,j}=await pair({hookJoin:b=>b.do==='claim'?{after:g.wait}:null});await sleep(500);await j.p.click('#stop');g.open();await sleep(1500);ok('Stop while joining: the claim that then arrives is cancelled, and the pairing is wiped',j.calls.some(c=>c.do==='cancel')&&await emptied(),JSON.stringify([j.calls.map(c=>c.do),store.keys('duo:')]));ok('and the host is told it is over',await until(h,'other side stopped'));await h.cx.close();await j.cx.close() }
  // a service error is not taken as "already cleaned"
  { let bad=false;const {h,j}=await pair({hookJoin:b=>bad&&b.do==='poll'?{status:503}:null});await words(j);bad=true;ok('a service error ends the pairing with a plain message',await until(j,'could not be reached'));bad=false;await sleep(1200);
    ok('and this device still asks the service to delete the pairing',j.calls[j.calls.length-1].do==='cancel'&&await emptied(),JSON.stringify([j.calls.slice(-2).map(c=>c.do),store.keys('duo:')]));await h.p.click('#stop').catch(()=>{});await h.cx.close();await j.cx.close() }
  // approval takes its turn: never two ordinary requests at once
  { let g=null;const flying=[];let now=0,most=0;const hook=async b=>{if(b.do==='cancel')return null;now++;most=Math.max(most,now);flying.push(b.do);if(g&&b.do==='poll'){const w=g.wait;return{after:w.then(()=>{now--})}}return{after:sleep(30).then(()=>{now--})}};
    const {h,j}=await pair({hookHost:hook});await words(h);await words(j);g=gate();await sleep(1500);const before=h.calls.filter(c=>c.do==='approve').length;await h.p.click('#same');await sleep(900);
    ok('with a poll still on its way, "They match" does not send the approval yet',before===0&&h.calls.filter(c=>c.do==='approve').length===0,h.calls.map(c=>c.do).slice(-4).join());ok('but the screen already says you approved',/You approved/.test(await h.text('status')));
    const G0=g;g=null;G0.open();await sleep(1500);ok('once the poll is back, the approval goes out',h.calls.filter(c=>c.do==='approve').length===1);ok('and there was never more than one ordinary request on its way',most===1,String(most));await h.p.click('#stop');await h.cx.close();await j.cx.close() }
  { let g=null;const {h,j}=await pair({hookHost:b=>g&&b.do==='poll'?{after:g.wait}:null});await words(h);await words(j);g=gate();await sleep(1500);await h.p.click('#same');await h.p.click('#stop');const G0=g;g=null;G0.open();await sleep(1500);
    ok('an approval still waiting its turn is dropped by Stop',!h.calls.some(c=>c.do==='approve')&&await emptied(),h.calls.map(c=>c.do).slice(-4).join());await h.cx.close();await j.cx.close() }
  // the code runs out
  { const h=await device(SVC,null,null,true);await h.p.check('#agree');await h.p.click('#host');await h.p.waitForSelector('#codeShow:not([hidden])');await sleep(600);const polls=h.calls.filter(c=>c.do==='poll').length;await h.p.clock.fastForward(601000);
    ok('code ran out, nobody joined: the page says so',await until(h,'time ran out'),await h.text('status'));ok('after one last look',h.calls.filter(c=>c.do==='poll').length>polls&&!await h.p.isVisible('#codeShow'));await sleep(600);ok('and the invitation is cancelled',h.calls[h.calls.length-1].do==='cancel'&&await emptied(),store.keys('duo:').join());await h.cx.close() }
  { let g=null;const h=await device(SVC,null,b=>g&&b.do==='poll'?{after:g.wait}:null,true),j=await device();await h.p.check('#agree');await h.p.click('#host');await h.p.waitForSelector('#codeShow:not([hidden])');const code=(await h.text('codeShow')).trim();
    g=gate();await sleep(300);await j.p.check('#agree');await j.p.fill('#code',code);await j.p.click('#join');await until(j,'^Joined');await h.p.clock.fastForward(601000);await sleep(300);ok('at the last second the code is no longer shown',!await h.p.isVisible('#codeShow'),await h.text('status'));
    const G0=g;g=null;G0.open();ok('a partner who joined in the last second is not thrown out: the host checks once more and goes on to the words',await h.p.waitForSelector('#check:not([hidden])',{timeout:15000}).then(()=>true,()=>false),await h.text('status'));ok('and the joiner sees the same words',await words(h)===await words(j));await h.p.click('#stop');await h.cx.close();await j.cx.close() }
  // a request that never comes back cannot keep a dead code on the screen
  { let stall=false;const h=await device(SVC,null,b=>stall&&b.do==='poll'?{after:new Promise(()=>{})}:null,true);await h.p.check('#agree');await h.p.click('#host');await h.p.waitForSelector('#codeShow:not([hidden])');stall=true;await sleep(5000);
    await h.p.clock.fastForward(601000);await sleep(300);await h.p.clock.fastForward(30000);await sleep(300);await h.p.clock.fastForward(30000);ok('a stalled request does not keep the code on the screen past its time',await h.p.waitForSelector('#again:not([hidden])',{timeout:8000}).then(()=>true,()=>false)&&!await h.p.isVisible('#codeShow'),await h.text('status'));
    stall=false;await sleep(800);ok('and the invitation is cancelled',h.calls[h.calls.length-1].do==='cancel'&&await emptied(),h.calls.map(c=>c.do).slice(-3).join()+' '+store.keys('duo:').join());await h.cx.close() }
  // the last "finished" message to the service fails
  { const {h,j}=await pair({hookHost:b=>b.do==='done'?{status:503}:null});await words(h);await words(j);await h.p.click('#same');await j.p.click('#same');ok('both connect although the host\'s "finished" message keeps failing',await until(h,'^Connected')&&await until(j,'^Connected'));await sleep(6000);
    const tries=h.calls.filter(c=>c.do==='done').length;ok('the host tries a few times and then stops asking',tries===3,String(tries));ok('meanwhile the pairing is still held by the service',live()>0);await h.p.click('#stop');await sleep(1000);
    ok('and Stop still cancels it: nothing is left',h.calls[h.calls.length-1].do==='cancel'&&await emptied(),h.calls.map(c=>c.do).slice(-3).join()+' '+store.keys('duo:inv:').join());await h.cx.close();await j.cx.close() }
  { let n=0;const {h,j}=await pair({hookJoin:b=>b.do==='done'&&n++===0?{status:503}:null});await words(h);await words(j);await h.p.click('#same');await j.p.click('#same');await until(h,'^Connected');await until(j,'^Connected');await sleep(4000);
    ok('a "finished" message that fails once is sent again, and the service then holds nothing',j.calls.filter(c=>c.do==='done').length===2&&await emptied(),store.keys('duo:inv:').join());const before=j.calls.length;await j.p.click('#stop');await sleep(600);ok('after that, Stop asks the service nothing more',j.calls.length===before);await h.cx.close();await j.cx.close() }
 }
 if(G==='slow'){
  // the joiner's last request comes back late, after the link is already open
  const {h,j}=await pair({hookJoin:b=>b.do==='offer'?{after:sleep(4000)}:null});await words(h);await words(j);await h.p.click('#same');await j.p.click('#same');ok('both connect although the joiner\'s last answer from the service is late',await until(h,'^Connected')&&await until(j,'^Connected'));
  await sleep(42000);ok('40 seconds later the healthy link is still open on both sides',/^Connected/.test(await j.text('status'))&&/^Connected/.test(await h.text('status')),await j.text('status'));ok('and the service holds nothing',await emptied(),store.keys('duo:').join());await h.p.click('#stop');
 }
 ok('no page errors',!errs.length,errs.join('|'));await b.close();app.close();svc.close();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})().catch(e=>{console.log('CRASH',e.message.slice(0,500));process.exit(1)});
