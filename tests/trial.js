// Duo step D2b: the grown-ups' connection test. Two browser windows, a local copy of the pairing service
// with a pretend store, and a real WebRTC link between the windows. Usage: node trial.js <flow|refuse>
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
 const device=async(service=SVC,tamper=null)=>{const cx=await b.newContext({viewport:{width:412,height:915}});
  await cx.addInitScript(()=>{window.__rtc=0;window.__sent=[];const R=window.RTCPeerConnection;window.RTCPeerConnection=function(...a){window.__rtc++;return new R(...a)};window.RTCPeerConnection.prototype=R.prototype;window.RTCPeerConnection.generateCertificate=(...a)=>{window.__cert=(window.__cert||0)+1;return R.generateCertificate(...a)};const s=RTCDataChannel.prototype.send;RTCDataChannel.prototype.send=function(d){window.__sent.push(String(d));return s.call(this,d)}});
  await cx.route('**/duo-config.js',r=>r.fulfill({contentType:'text/javascript',body:`window.DOODLE_DUO={service:${JSON.stringify(service)},stun:[]};`}));
  const calls=[];if(service)await cx.route(service,async r=>{const body=JSON.parse(r.request().postData()||'{}');calls.push(body);if(!tamper)return r.continue();const res=await r.fetch();let j=await res.json();j=tamper(body,j)||j;r.fulfill({response:res,body:JSON.stringify(j)})});
  const p=await cx.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errs.push(e.message));const reqs=[];p.on('request',q=>reqs.push(q.url()));await p.goto(APP+'/duo-trial.html');await p.waitForTimeout(200);
  return{p,cx,calls,reqs,text:id=>p.textContent('#'+id),n:()=>p.evaluate(()=>({rtc:window.__rtc,cert:window.__cert||0,sent:window.__sent}))}};
 const pair=async(o={})=>{const h=await device(SVC,o.tamperHost),j=await device(SVC,o.tamperJoin);await h.p.check('#agree');await h.p.click('#host');await h.p.waitForSelector('#codeShow:not([hidden])');const code=(await h.text('codeShow')).trim();
  await j.p.check('#agree');await j.p.fill('#code',o.code||code);await j.p.click('#join');return{h,j,code}};
 const words=async d=>{await d.p.waitForSelector('#check:not([hidden])');return(await d.text('words')).trim()};
 const until=(d,re)=>d.p.waitForFunction(re=>new RegExp(re).test(document.getElementById('status').textContent),re,{timeout:15000}).then(()=>true,()=>false);
 if(G==='flow'){
  { const d=await device('');ok('not set up: says so',await d.p.isVisible('#notset')&&!await d.p.isVisible('#choose'));const n=await d.n();ok('not set up: nothing is made or sent',n.rtc===0&&n.cert===0&&d.reqs.every(u=>u.startsWith(APP)),JSON.stringify([n,d.reqs]));await d.cx.close() }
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
    ok('no link object was made and no connection details were sent',(await h.n()).rtc===0&&(await j.n()).rtc===0&&![...h.calls,...j.calls].some(c=>c.do==='offer'));ok('and the service wiped the pairing',store.keys('duo:inv:').length===0&&store.keys('duo:tok:').length===0);await h.cx.close();await j.cx.close() }
  { const third=await device();const {h,j,code}=await pair();await words(j);await third.p.check('#agree');await third.p.fill('#code',code);await third.p.click('#join');ok('a third device with the same code is refused',await until(third,'That code did not work'));await h.p.click('#stop');for(const d of[h,j,third])await d.cx.close() }
  { // a service that swaps the host's key must be caught by the joiner
    const {h,j}=await pair({tamperJoin:(req,res)=>{if(req.do==='poll'&&res.key&&res.nonce)return{...res,key:res.key.replace(/[0-9A-F]{2}$/,'00')==res.key?res.key.replace(/[0-9A-F]{2}$/,'11'):res.key.replace(/[0-9A-F]{2}$/,'00')}}});
    ok('a swapped host key is caught before any words are shown',await until(j,'did not match'));ok('and no link object is made',(await j.n()).rtc===0);await h.p.click('#stop');await h.cx.close();await j.cx.close() }
  { // connection details that carry a different key than the one approved
    const {h,j}=await pair({tamperJoin:(req,res)=>{if(req.do==='poll'&&res.sdp)return{...res,sdp:res.sdp.replace(/(a=fingerprint:sha-256 )([0-9A-F]{2})/,(m,a,x)=>a+(x==='00'?'11':'00'))}}});
    await words(h);await words(j);await h.p.click('#same');await j.p.click('#same');ok('connection details with another key are refused',await until(j,'did not match'));ok('the joiner never opened a link',(await j.n()).rtc===0);await h.p.click('#stop');await h.cx.close();await j.cx.close() }
  { const {h,j}=await pair();await words(h);await h.p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
    ok('going to the background stops pairing',await until(h,'went to the background'));await j.p.waitForTimeout(2500);ok('and the service wiped it, so the other side stops too',store.keys('duo:inv:').length===0&&await until(j,'other side stopped'),await j.text('status'));await h.cx.close();await j.cx.close() }
  const sw=fs.readFileSync(path.join(ROOT,'drawing-studio/sw.js'),'utf8'),idx=fs.readFileSync(path.join(ROOT,'drawing-studio/index.html'),'utf8')+fs.readFileSync(path.join(ROOT,'drawing-studio/app.js'),'utf8');
  ok('the offline worker leaves Duo pages and requests alone',/pathname\.includes\('\/duo-'\)/.test(sw)&&!/duo-(trial|link|config)/.test(sw.split('FILES')[1].split(';')[0]));
  ok('the app she uses does not link to or load the test page',!/duo-trial|duo-link|duo-config/.test(idx));
  ok('no service address is published yet',/service: ''/.test(fs.readFileSync(path.join(ROOT,'drawing-studio/duo-config.js'),'utf8')));
 }
 ok('no page errors',!errs.length,errs.join('|'));await b.close();app.close();svc.close();console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})().catch(e=>{console.log('CRASH',e.message.slice(0,500));process.exit(1)});
