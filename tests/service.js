// Duo step D2a: the pairing service, tested on its own with a pretend Redis and a pretend clock. No network.
// Usage: node service.js
const path=require('path'),fs=require('fs'),crypto=require('crypto'),http=require('http');
const DIR=path.join(__dirname,'../duo-service');
const {createCore,LIMITS,WAIT,TALK,sha}=require(path.join(DIR,'lib/core.js'));
let fail=0;const ok=(n,c,x='')=>{if(!c)fail++;console.log((c?'PASS ':'FAIL ')+n,c?'':x)};
// a pretend Redis with just the commands the service uses, and a clock the test can move
function memory(){let t=0,broken=false,count=0;const m=new Map(),self={hook:null,failNext:null};const live=k=>{const e=m.get(k);if(e&&e.exp<=t){m.delete(k);return null}return e||null};
 const run=(c,...a)=>{a=a.map(String);
   if(c==='GET'){const e=live(a[0]);return e?e.v:null}
   if(c==='SET'){const nx=a.includes('NX'),i=a.indexOf('EX');if(nx&&live(a[0]))return null;m.set(a[0],{v:a[1],exp:i<0?Infinity:t+ +a[i+1]});return'OK'}
   if(c==='DEL'){let n=0;for(const k of a)if(live(k)){m.delete(k);n++}return n}
   if(c==='INCR'){const e=live(a[0]);const v=(e?+e.v:0)+1;m.set(a[0],{v:String(v),exp:e?e.exp:Infinity});return v}
   if(c==='EXPIRE'){const e=live(a[0]);if(!e)return 0;if(a[2]==='NX'&&e.exp!==Infinity)return 0;e.exp=t+ +a[1];return 1}
   if(c==='TTL'){const e=live(a[0]);return!e?-2:e.exp===Infinity?-1:Math.ceil(e.exp-t)}
   throw new Error('unknown command '+c)};
 // hook(n, command) runs before the n-th command, so a test can slip another request in between two steps
 const gate=async c=>{if(broken)throw new Error('down');if(self.failNext===c){self.failNext=null;throw new Error('down once')}const h=self.hook;if(h){self.hook=null;await h(count,c);if(!self.hook)self.hook=h}count++};
 Object.defineProperty(self,'broken',{set(v){broken=v}});
 return Object.assign(self,{m,advance(s){t+=s},keys(prefix){return[...m.keys()].filter(k=>live(k)&&k.startsWith(prefix))},dump(){return JSON.stringify([...m.entries()].filter(([k])=>live(k)))},forever(){return[...m.entries()].filter(([k,e])=>live(k)&&e.exp===Infinity).map(([k])=>k)},
  async cmd(c,...a){await gate(c);return run(c,...a)},
  async multi(cmds){await gate('MULTI');return cmds.map(x=>run(...x))}})}
const fp=()=>'sha-256 '+[...crypto.randomBytes(32)].map(b=>b.toString(16).padStart(2,'0').toUpperCase()).join(':');
const mk=(opt={})=>{const store=memory(),core=createCore({store,salt:'test-salt',...opt});let n=0;const call=(o,src='10.0.0.'+(1+(n++%200)))=>core.handle(JSON.stringify(o),src);return{store,core,call}};
// one host ready with an invitation
async function invited(x,src){const key=fp(),nonce=crypto.randomBytes(16).toString('hex'),commit=sha(key+'|'+nonce);const r=await x.call({do:'invite',commit},src);return{key,nonce,commit,code:r.body.code,token:r.body.token,r}}
(async()=>{
 { // the whole pairing, in order
  const x=mk(),h=await invited(x);ok('invite gives a 6-digit code and a private token',/^\d{6}$/.test(h.code)&&/^[0-9a-f]{32}$/.test(h.token)&&h.r.status===200);
  ok('host waits',(await x.call({do:'poll',token:h.token})).body.state==='waiting');
  const jk=fp(),c=await x.call({do:'claim',code:h.code,key:jk});ok('first claim succeeds and learns only the commitment',c.status===200&&c.body.commit===h.commit&&!('key' in c.body)&&!JSON.stringify(c.body).includes(h.key));
  const j={token:c.body.token};let p=await x.call({do:'poll',token:h.token});ok('host sees the joiner key',p.body.state==='claimed'&&p.body.key===jk);
  ok('joiner cannot see the host key before the reveal',!JSON.stringify((await x.call({do:'poll',token:j.token})).body).includes(h.key));
  ok('no approving before both keys are known',(await x.call({do:'approve',token:h.token})).status===404);
  ok('a wrong reveal is refused',(await x.call({do:'reveal',token:h.token,key:fp(),nonce:h.nonce})).status===404);
  ok('the joiner cannot reveal',(await x.call({do:'reveal',token:j.token,key:h.key,nonce:h.nonce})).status===404);
  ok('the true reveal is accepted',(await x.call({do:'reveal',token:h.token,key:h.key,nonce:h.nonce})).status===200);
  ok('and only once',(await x.call({do:'reveal',token:h.token,key:h.key,nonce:h.nonce})).status===404);
  p=await x.call({do:'poll',token:j.token});ok('joiner can check the key against the commitment',p.body.state==='check'&&sha(p.body.key+'|'+p.body.nonce)===c.body.commit&&p.body.mine===false&&p.body.theirs===false);
  ok('no connection details before approval',(await x.call({do:'offer',token:h.token,sdp:'v=0\nhost'})).status===404);
  await x.call({do:'approve',token:h.token});p=await x.call({do:'poll',token:j.token});ok('one approval is not enough',p.body.state==='check'&&p.body.theirs===true&&p.body.mine===false&&(await x.call({do:'offer',token:j.token,sdp:'v=0\nj'})).status===404);
  await x.call({do:'approve',token:j.token});ok('both approved',(await x.call({do:'poll',token:h.token})).body.state==='approved');
  ok('offers are accepted now',(await x.call({do:'offer',token:h.token,sdp:'v=0\nhost'})).status===200&&(await x.call({do:'offer',token:j.token,sdp:'v=0\njoiner'})).status===200);
  ok('an offer cannot be replaced',(await x.call({do:'offer',token:h.token,sdp:'v=0\nother'})).status===404);
  ok('nothing to confirm before the other description exists',(await mk().call({do:'done',token:'0'.repeat(32)})).status===404);
  p=await x.call({do:'poll',token:j.token});ok('joiner collects the host description',p.body.state==='ready'&&p.body.sdp==='v=0\nhost');
  p=await x.call({do:'poll',token:j.token});ok('if that answer was lost, it can be fetched again',p.body.state==='ready'&&p.body.sdp==='v=0\nhost');
  p=await x.call({do:'poll',token:h.token});ok('host collects the joiner description',p.body.state==='ready'&&p.body.sdp==='v=0\njoiner');
  ok('joiner says done',(await x.call({do:'done',token:j.token})).status===200);ok('records stay until both have said done',x.store.keys('duo:inv:').length>0&&(await x.call({do:'poll',token:h.token})).body.sdp==='v=0\njoiner');
  ok('host says done',(await x.call({do:'done',token:h.token})).status===200);
  ok('after pairing, the service holds nothing about it',x.store.keys('duo:inv:').length===0&&x.store.keys('duo:tok:').length===0&&x.store.keys('duo:rl:poll:').length===0,x.store.dump());
  ok('and no token is left anywhere in the store',!x.store.dump().includes(h.token)&&!x.store.dump().includes(j.token));
  ok('old tokens are useless',(await x.call({do:'poll',token:h.token})).status===404&&(await x.call({do:'poll',token:j.token})).status===404&&(await x.call({do:'offer',token:h.token,sdp:'v=0\nx'})).status===404);
  ok('the code is free again and unusable',(await x.call({do:'claim',code:h.code,key:fp()})).status===404);
 }
 { // codes that cannot be used all look the same
  const x=mk(),h=await invited(x);const wrong=await x.call({do:'claim',code:h.code==='000000'?'000001':'000000',key:fp()});
  await x.call({do:'claim',code:h.code,key:fp()});const used=await x.call({do:'claim',code:h.code,key:fp()});
  const h2=await invited(x);x.store.advance(WAIT+1);const expired=await x.call({do:'claim',code:h2.code,key:fp()});const bad=await x.call({do:'claim',code:'12ab',key:fp()});
  const same=r=>r.status+JSON.stringify(r.body);ok('wrong, used, expired and malformed codes get the same answer',same(wrong)===same(used)&&same(used)===same(expired)&&same(expired)===same(bad)&&wrong.status===404,[wrong,used,expired,bad].map(same).join(' '));
  ok('a third device cannot join',used.status===404);
 }
 { // two devices claim at the same moment
  const x=mk(),h=await invited(x);const rs=await Promise.all(Array.from({length:12},()=>x.call({do:'claim',code:h.code,key:fp()})));
  ok('of 12 claims at once, exactly one wins',rs.filter(r=>r.status===200).length===1&&rs.filter(r=>r.status===404).length===11);
 }
 { // cancel, from either side
  for(const by of['host','joiner']){const x=mk(),h=await invited(x),c=await x.call({do:'claim',code:h.code,key:fp()});await x.call({do:'reveal',token:h.token,key:h.key,nonce:h.nonce});
   await x.call({do:'poll',token:h.token});await x.call({do:'poll',token:c.body.token});ok(by+' polls first',x.store.keys('duo:rl:poll:').length===2);
   ok(by+' cancels',(await x.call({do:'cancel',token:by==='host'?h.token:c.body.token})).status===200);
   ok(by+' cancel wipes everything at once, poll counters and tokens included',x.store.keys('duo:inv:').length===0&&x.store.keys('duo:tok:').length===0&&x.store.keys('duo:rl:poll:').length===0&&!x.store.dump().includes(h.token)&&!x.store.dump().includes(c.body.token),x.store.dump());
   ok('after '+by+' cancel neither side can go on',(await x.call({do:'poll',token:h.token})).status===404&&(await x.call({do:'approve',token:c.body.token})).status===404)}
 }
 { // a cancel landing between any two steps of another request must leave nothing behind
  const clean=x=>x.store.keys('duo:inv:').length===0&&x.store.keys('duo:tok:').length===0;
  let worst='',steps=0;
  for(let at=0;at<40;at++){const x=mk(),h=await invited(x);let n=0,fired=false;x.store.hook=async()=>{if(n++===at&&!fired){fired=true;await x.call({do:'cancel',token:h.token},'1.1.1.1')}};
   const r=await x.call({do:'claim',code:h.code,key:fp()},'2.2.2.2');x.store.hook=null;if(!fired){steps=at;break}
   if(!clean(x))worst+=`claim/cancel at step ${at}: ${x.store.dump()} `;else if(r.status===200&&(await x.call({do:'poll',token:r.body.token})).status!==404)worst+=`claim ok but alive at ${at} `}
  ok('host cancels at every possible moment of a claim: nothing survives',worst===''&&steps>5,worst||steps);
  worst='';for(const act of['reveal','approve','offer','done']){for(let at=0;at<25;at++){const x=mk(),h=await invited(x),c=await x.call({do:'claim',code:h.code,key:fp()});
    if(act!=='reveal')await x.call({do:'reveal',token:h.token,key:h.key,nonce:h.nonce});if(act==='offer'||act==='done'){await x.call({do:'approve',token:h.token});await x.call({do:'approve',token:c.body.token})}if(act==='done')await x.call({do:'offer',token:c.body.token,sdp:'v=0\nj'});
    let n=0,fired=false;x.store.hook=async()=>{if(n++===at&&!fired){fired=true;await x.call({do:'cancel',token:c.body.token},'1.1.1.1')}};
    await x.call(act==='reveal'?{do:'reveal',token:h.token,key:h.key,nonce:h.nonce}:act==='offer'?{do:'offer',token:h.token,sdp:'v=0\nh'}:{do:act,token:h.token},'2.2.2.2');x.store.hook=null;if(!fired)break;if(!clean(x))worst+=`${act} at step ${at}: ${x.store.dump()} `}}
  ok('joiner cancels at every possible moment of reveal, approve, offer and done: nothing survives',worst==='',worst);
 }
 { const clean=x=>x.store.keys('duo:inv:').length===0&&x.store.keys('duo:tok:').length===0;
  // a poll on its way while the pairing is cancelled must not leave its counter behind
  let worst='';for(let at=0;at<20;at++){const x=mk(),h=await invited(x),c=await x.call({do:'claim',code:h.code,key:fp()});let n=0,fired=false;x.store.hook=async()=>{if(n++===at&&!fired){fired=true;await x.call({do:'cancel',token:c.body.token},'1.1.1.1')}};
   await x.call({do:'poll',token:h.token},'2.2.2.2');x.store.hook=null;if(!fired)break;if(!clean(x)||x.store.keys('duo:rl:poll:').length)worst+=`poll at step ${at}: ${x.store.dump()} `}
  ok('cancel at every possible moment of a poll: no counter survives',worst==='',worst);
  // a new invitation that would draw the same code while the old pairing is being cleaned up
  worst='';for(let at=0;at<12;at++){let force=null;const x=mk({random:n=>{if(force&&n===4){const b2=Buffer.alloc(4);b2.writeUInt32BE(+force);force=null;return b2}return crypto.randomBytes(n)}}),h=await invited(x);let n=0,fired=false,fresh=null;
   x.store.hook=async()=>{if(n++===at&&!fired){fired=true;force=h.code;fresh=await x.call({do:'invite',commit:sha('new')},'4.4.4.4')}};await x.call({do:'cancel',token:h.token},'1.1.1.1');x.store.hook=null;if(!fired)break;
   const alive=fresh.status===200&&(await x.call({do:'poll',token:fresh.body.token})).status===200&&(await x.call({do:'claim',code:fresh.body.code,key:fp()})).status===200;if(!alive||fresh.body.code===h.code)worst+=`invite at step ${at}: ${JSON.stringify(fresh.body)} `}
  ok('an invitation made while another is being cancelled gets its own code and survives',worst==='',worst);
  { const x=mk(),h=await invited(x);await x.call({do:'cancel',token:h.token});const leftover=x.store.keys('duo:');ok('after a cancel only the reserved code is left, pointing at nothing',leftover.filter(k=>!k.startsWith('duo:rl:')).every(k=>k.startsWith('duo:code:'))&&(await x.call({do:'claim',code:h.code,key:fp()})).status===404&&!x.store.dump().includes(h.token),leftover.join());x.store.advance(WAIT+1);ok('and that runs out too',x.store.keys('duo:code:').length===0)}
 }
 { // a poll just before the end must not leave a counter that outlives the pairing
  const x=mk(),h=await invited(x),c=await x.call({do:'claim',code:h.code,key:fp()});x.store.advance(TALK-1);ok('a poll one second before the end still answers',(await x.call({do:'poll',token:h.token})).status===200&&(await x.call({do:'poll',token:c.body.token})).status===200);
  x.store.advance(2);ok('and its counter ends with the pairing',x.store.keys('duo:rl:poll:').length===0&&x.store.keys('duo:inv:').length===0&&x.store.keys('duo:tok:').length===0,x.store.dump());
  ok('a poll after the end creates nothing',(await x.call({do:'poll',token:h.token})).status===404&&x.store.keys('duo:rl:poll:').length===0);
  const y=mk(),h2=await invited(y);y.store.advance(WAIT-1);await y.call({do:'poll',token:h2.token});y.store.advance(2);ok('the same for an invitation nobody claimed',y.store.keys('duo:rl:poll:').length===0);
 }
 { // the store failing in the middle of a claim must not leave a half-made claim
  let worst='',tried=0;for(let at=0;at<30;at++){const x=mk(),h=await invited(x);let n=0,fired=false;x.store.hook=async(_,c)=>{if(n++===at){fired=true;throw new Error('down once')}};
   const r=await x.call({do:'claim',code:h.code,key:fp()},'2.2.2.2');x.store.hook=null;if(!fired)break;tried++;
   const p=await x.call({do:'poll',token:h.token});const half=p.status===200&&p.body.state==='claimed'&&!p.body.key;const stuck=p.status===200&&p.body.state==='waiting'&&(await x.call({do:'claim',code:h.code,key:fp()})).status!==200;
   if(r.status!==503||half||stuck)worst+=`fail at step ${at}: claim ${r.status}, host sees ${JSON.stringify(p.body)} `}
  ok('store failing at any step of a claim: refused, and never a half-made claim',worst===''&&tried>8,worst||tried);
 }
 { // the reservation must never run out while the pairing is still usable
  let worst='';for(let at=0;at<14;at++){const x=mk(),h=await invited(x);let n=0,fired=false;x.store.hook=async()=>{if(n++===at){fired=true;x.store.advance(3)}};
   const c=await x.call({do:'claim',code:h.code,key:fp()},'2.2.2.2');x.store.hook=null;if(!fired)break;if(c.status!==200)continue;
   await x.call({do:'reveal',token:h.token,key:h.key,nonce:h.nonce});await x.call({do:'approve',token:h.token});await x.call({do:'approve',token:c.body.token});await x.call({do:'offer',token:h.token,sdp:'v=0\nhost'});
   for(let t=0;t<TALK+8;t++){x.store.advance(1);const r=await x.call({do:'claim',code:h.code,key:fp()},'9.9.'+at+'.'+(t%250));if(r.status===200){worst+=`second claim won ${t+1}s later (pause at step ${at}) `;break}}}
  ok('a slow claim never lets a second device take over an approved pairing',worst==='',worst);
  // approvals count only for the pair they were given to
  const x=mk(),h=await invited(x),c=await x.call({do:'claim',code:h.code,key:fp()});await x.call({do:'reveal',token:h.token,key:h.key,nonce:h.nonce});await x.call({do:'approve',token:h.token});await x.call({do:'approve',token:c.body.token});await x.call({do:'offer',token:h.token,sdp:'v=0\nhost'});
  const claimKey=x.store.keys('duo:inv:').find(k=>k.endsWith(':claim'));x.store.m.get(claimKey).v='f'.repeat(32);x.store.m.set('duo:tok:'+'f'.repeat(32),{v:claimKey.split(':')[2]+'|j',exp:Infinity});
  const p=await x.call({do:'poll',token:'f'.repeat(32)});ok('were the joiner ever replaced, the old approvals would not count for the new one',p.status===200&&p.body.state==='check'&&!p.body.sdp&&p.body.mine===false&&p.body.theirs===false&&(await x.call({do:'offer',token:'f'.repeat(32),sdp:'v=0\nx'})).status===404,JSON.stringify(p.body));
 }
 { // a cancel and a store failure in the same claim
  let worst='',pairs=0;for(let a=0;a<14;a++)for(let b2=a+1;b2<16;b2++){const x=mk(),h=await invited(x);let n=0,did=0;x.store.hook=async()=>{const i=n++;if(i===a){did++;await x.call({do:'cancel',token:h.token},'1.1.1.1')}else if(i===b2){did++;throw new Error('down once')}};
   await x.call({do:'claim',code:h.code,key:fp()},'2.2.2.2');x.store.hook=null;if(did<2)continue;pairs++;if(x.store.keys('duo:inv:').length||x.store.keys('duo:tok:').length)worst+=`cancel at ${a}, failure at ${b2}: ${x.store.dump()} `}
  ok('a cancel followed by a store failure in one claim leaves no token behind',worst===''&&pairs>10,worst||pairs);
  worst='';let tried=0;for(let at=0;at<14;at++){const x=mk();let n=0,fired=false;x.store.hook=async()=>{if(n++===at){fired=true;throw new Error('down once')}};const r=await x.call({do:'invite',commit:sha('a')},'2.2.2.2');x.store.hook=null;if(!fired)break;tried++;
   if(r.status!==503||x.store.keys('duo:inv:').length||x.store.keys('duo:tok:').length)worst+=`invite failing at ${at}: ${r.status} ${x.store.dump()} `}
  ok('store failing at any step of an invite: refused, and no invitation nobody holds',worst===''&&tried>4,worst||tried);
 }
 { // while a claim is still being written, the host must not be told it is claimed
  let worst='',seen=0;for(let at=0;at<25;at++){const x=mk(),h=await invited(x);let n=0,fired=false,mid=null;x.store.hook=async()=>{if(n++===at&&!fired){fired=true;mid=await x.call({do:'poll',token:h.token},'1.1.1.1');
    if((await x.call({do:'reveal',token:h.token,key:h.key,nonce:h.nonce},'1.1.1.1')).status===200&&mid.body.state!=='claimed')worst+=`reveal accepted before the claim was complete (step ${at}) `}};
   const c=await x.call({do:'claim',code:h.code,key:fp()},'2.2.2.2');x.store.hook=null;if(!fired)break;
   if(mid.status===200&&mid.body.state!=='waiting'){seen++;if(!mid.body.key)worst+=`step ${at}: ${JSON.stringify(mid.body)} `}
   const after=await x.call({do:'poll',token:h.token});if(c.status===200&&!(after.body.state==='claimed'||after.body.state==='check')||c.status===200&&!after.body.key)worst+=`after step ${at}: ${JSON.stringify(after.body)} `}
  ok('a host poll during a claim never says claimed without the joiner key',worst==='',worst);
 }
 { // an invitation claimed in its last moment: the host must still be able to take part, or the claim is refused
  let worst='',wins=0;for(let at=0;at<16;at++){const x=mk(),h=await invited(x);x.store.advance(WAIT-1);let n=0,fired=false;x.store.hook=async()=>{if(n++===at&&!fired){fired=true;x.store.advance(2)}};
   const c=await x.call({do:'claim',code:h.code,key:fp()},'2.2.2.2');x.store.hook=null;if(!fired)break;
   if(c.status===200){wins++;const p=await x.call({do:'poll',token:h.token});if(p.status!==200||p.body.state!=='claimed')worst+=`joiner got 200 but host sees ${p.status} ${JSON.stringify(p.body)} (step ${at}) `}
   else if(x.store.keys('duo:inv:').length||x.store.keys('duo:tok:').length)worst+=`refused but left ${x.store.dump()} (step ${at}) `}
  ok('a claim in the last second never succeeds without a host who can go on',worst==='',worst);
 }
 { // a cancel, then a store failure, inside one reveal, approve, offer or done
  let worst='',pairs=0;for(const act of['reveal','approve','offer','done'])for(let a=0;a<10;a++)for(let b2=a+1;b2<12;b2++){const x=mk(),h=await invited(x),c=await x.call({do:'claim',code:h.code,key:fp()});
    if(act!=='reveal')await x.call({do:'reveal',token:h.token,key:h.key,nonce:h.nonce});if(act==='offer'||act==='done'){await x.call({do:'approve',token:h.token});await x.call({do:'approve',token:c.body.token})}if(act==='done')await x.call({do:'offer',token:c.body.token,sdp:'v=0\nj'});
    let n=0,did=0;x.store.hook=async()=>{const i=n++;if(i===a){did++;await x.call({do:'cancel',token:c.body.token},'1.1.1.1')}else if(i===b2){did++;throw new Error('down once')}};
    await x.call(act==='reveal'?{do:'reveal',token:h.token,key:h.key,nonce:h.nonce}:act==='offer'?{do:'offer',token:h.token,sdp:'v=0\nh'}:{do:act,token:h.token},'2.2.2.2');x.store.hook=null;if(did<2)continue;pairs++;
    if(x.store.keys('duo:inv:').length||x.store.keys('duo:tok:').length)worst+=`${act}: cancel at ${a}, failure at ${b2}: ${x.store.dump()} `}
  ok('a cancel followed by a store failure in one request leaves no record behind',worst===''&&pairs>20,worst.slice(0,600)||pairs);
 }
 { // a counter must never be left without an end
  const x=mk();x.store.failNext='MULTI';const r=await x.call({do:'invite',commit:sha('a')},'3.3.3.3');ok('if counting fails, the request is refused',r.status===503);ok('and no counter is left that lasts forever',x.store.forever().length===0,x.store.forever().join());
  for(let i=0;i<8;i++)await invited(x,'3.3.3.3');ok('counters always have an end',x.store.forever().length===0&&x.store.keys('duo:rl:').length>0,x.store.forever().join());
  x.store.advance(601);ok('after the window the source may try again',(await invited(x,'3.3.3.3')).r.status===200);
 }
 { // time limits
  const x=mk(),h=await invited(x);x.store.advance(WAIT-5);ok('an invitation lasts its 10 minutes',(await x.call({do:'poll',token:h.token})).status===200);
  const c=await x.call({do:'claim',code:h.code,key:fp()});ok('a claim just before the end still works',c.status===200);x.store.advance(TALK-5);ok('the pairing then has its own two minutes',(await x.call({do:'poll',token:c.body.token})).status===200);
  x.store.advance(10);ok('and is gone after that',(await x.call({do:'poll',token:h.token})).status===404&&(await x.call({do:'poll',token:c.body.token})).status===404&&x.store.keys('duo:inv:').length===0&&x.store.keys('duo:tok:').length===0);
  const y=mk(),h2=await invited(y);await y.call({do:'claim',code:h2.code,key:fp()});y.store.advance(TALK+1);ok('an early claim does not keep the 10 minutes',(await y.call({do:'poll',token:h2.token})).status===404);
  const z=mk(),h3=await invited(z);z.store.advance(WAIT+1);ok('an abandoned invitation leaves nothing behind',z.store.keys('duo:inv:').length===0&&z.store.keys('duo:tok:').length===0);
 }
 { // limits
  const x=mk();let rs=[];for(let i=0;i<7;i++)rs.push((await invited(x,'9.9.9.9')).r.status);ok('one source: five invitations, then told to slow down',rs.join()==='200,200,200,200,200,429,429',rs.join());
  ok('another source is not affected',(await invited(x,'8.8.8.8')).r.status===200);
  rs=[];for(let i=0;i<12;i++)rs.push((await x.call({do:'claim',code:'123456',key:fp()},'7.7.7.7')).status);ok('one source: ten guesses, then told to slow down',rs.slice(0,10).every(s=>s===404)&&rs[10]===429&&rs[11]===429,rs.join());
  const y=mk(),h=await invited(y);rs=[];for(let i=0;i<LIMITS.pollPerToken[0]+2;i++)rs.push((await y.call({do:'poll',token:h.token})).status);ok('polling has a limit per token',rs[LIMITS.pollPerToken[0]-1]===200&&rs[LIMITS.pollPerToken[0]]===429);
  const z=mk();rs=[];for(let i=0;i<LIMITS.createOverall[0]+3;i++)rs.push((await invited(z,'src'+i)).r.status);ok('open invitations are capped for everyone together',rs.filter(s=>s===200).length===LIMITS.createOverall[0]);
  ok('the stored counters never hold a readable address',!x.store.dump().includes('9.9.9.9')&&!x.store.dump().includes('7.7.7.7'));
  ok('a poll counter is not named after the token',!y.store.keys('duo:rl:poll:').some(k=>k.includes(h.token))&&y.store.keys('duo:rl:poll:').length===1);
  ok('counters are kept apart from pairings',x.store.keys('duo:rl:').length>0&&x.store.keys('duo:rl:').every(k=>!k.includes('inv')));
 }
 { // bad requests
  const x=mk(),h=await invited(x);const tries={'not JSON':'hello','a list':'[]','no action':'{}','unknown action':JSON.stringify({do:'draw'}),'a built-in name':JSON.stringify({do:'constructor'}),'another built-in name':JSON.stringify({do:'__proto__'}),'too long':JSON.stringify({do:'invite',commit:h.commit,pad:'x'.repeat(13000)}),'bad commitment':JSON.stringify({do:'invite',commit:'zz'}),'bad key':JSON.stringify({do:'claim',code:h.code,key:'abc'}),'bad token':JSON.stringify({do:'poll',token:'../../x'}),'unknown token':JSON.stringify({do:'poll',token:'0'.repeat(32)})};
  for(const k in tries){const r=await x.core.handle(tries[k],'5.5.5.5');ok('refused: '+k,r.status===404&&r.body.error==='no',JSON.stringify(r))}
  const c=await x.call({do:'claim',code:h.code,key:fp()});await x.call({do:'reveal',token:h.token,key:h.key,nonce:h.nonce});await x.call({do:'approve',token:h.token});await x.call({do:'approve',token:c.body.token});
  for(const [name,sdp] of Object.entries({'free text':'hello, how are you?','a picture':'data:image/png;base64,AAAA','text with other characters':'v=0\n\u0001\u00e9','a list':['v=0\n'],'nothing':''}))ok('refused as a connection description: '+name,(await x.call({do:'offer',token:h.token,sdp})).status===404);
  { const y=mk(),hx=sha('k');const r=[await y.call({do:'invite',commit:[hx]}),await y.call({do:'invite',commit:{toString(){return hx}}}),await y.call({do:'claim',code:['123456'],key:fp()}),await y.call({do:'claim',code:123456,key:fp()}),await y.call({do:'poll',token:['0'.repeat(32)]})];ok('refused: lists and numbers where text is expected',r.every(v=>v.status===404),r.map(v=>v.status).join());ok('and none of them stored anything',y.store.keys('duo:inv:').length===0&&y.store.keys('duo:code:').length===0) }
  ok('refused: an oversized connection description',(await x.call({do:'offer',token:h.token,sdp:'v=0\n'+'a'.repeat(LIMITS.sdp)})).status===404);
  const y=mk();await y.call({do:'invite',commit:sha('a'),drawing:'PICTURE-DATA',note:'hello there',photo:'data:image/png;base64,AAAA'});ok('extra fields such as a drawing, text or a photo are never stored',!/PICTURE-DATA|hello there|base64/.test(y.store.dump()));
 }
 { // the store or the limiter failing
  const x=mk(),h=await invited(x);x.store.broken=true;const a=await x.call({do:'claim',code:h.code,key:fp()}),b2=await x.call({do:'invite',commit:sha('b')}),c=await x.call({do:'poll',token:h.token});
  ok('if the store fails, everything is refused',a.status===503&&b2.status===503&&c.status===503);x.store.broken=false;ok('and works again afterwards',(await x.call({do:'poll',token:h.token})).status===200);
 }
 { // codes
  const codes=[7,7,9];const x=mk({random:n=>{if(n===4&&codes.length){const b2=Buffer.alloc(4);b2.writeUInt32BE(codes.shift());return b2}return crypto.randomBytes(n)}});
  const a=await x.call({do:'invite',commit:sha('a')}),b2=await x.call({do:'invite',commit:sha('b')});ok('a code in use is never handed out twice',a.body.code==='000007'&&b2.body.code==='000009');
 }
 { // the web address of the service
  const handler=require(path.join(DIR,'api/duo.js')),x=mk();const srv=http.createServer((q,r)=>handler(q,r,x.core));await new Promise(r=>srv.listen(0,r));const U=`http://localhost:${srv.address().port}/api/duo`,O='https://abdulrahmanibrahim2101.github.io';
  const post=(body,headers={origin:O},url=U,method='POST')=>fetch(url,{method,headers:{'content-type':'application/json',...headers},body:method==='POST'?body:undefined});
  let r=await post(JSON.stringify({do:'invite',commit:sha('a')}));const j=await r.json();ok('the app can call it',r.status===200&&/^\d{6}$/.test(j.code)&&r.headers.get('access-control-allow-origin')===O);ok('answers are never cached',r.headers.get('cache-control')==='no-store');
  r=await post(JSON.stringify({do:'invite',commit:sha('a')}),{origin:'https://example.com'});ok('another site is refused',r.status===403&&!r.headers.get('access-control-allow-origin'));
  r=await post(JSON.stringify({do:'invite',commit:sha('a')}),{});ok('a caller that is not a page of the app is refused',r.status===403);
  r=await post(null,{origin:O},U,'GET');ok('GET is refused',r.status===405);
  r=await post(JSON.stringify({do:'poll',token:j.token}),{origin:O},U+'?code='+j.code);ok('anything in the web address is refused',r.status===405);
  r=await fetch(U,{method:'OPTIONS',headers:{origin:O,'access-control-request-method':'POST'}});ok('the browser preflight is answered',r.status===204&&r.headers.get('access-control-allow-methods')==='POST');
  srv.close();
 }
 { // what the code may not contain
  const files=['lib/core.js','lib/redis.js','api/duo.js'].map(f=>fs.readFileSync(path.join(DIR,f),'utf8')).join('\n');
  ok('no logging call anywhere in the service',!/console\.|process\.stdout|process\.stderr/.test(files));
  ok('no secret written in the code',!/Bearer [A-Za-z0-9]{10}|https:\/\/[a-z0-9-]+\.upstash\.io/.test(files));
  const app=['index.html','app.js','sw.js','duo.js'].map(f=>fs.readFileSync(path.join(__dirname,'../drawing-studio',f),'utf8')).join('\n');
  ok('the app does not call the service yet',!/duo-service|api\/duo|vercel\.app|upstash/.test(app));
 }
 console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0)})().catch(e=>{console.log('CRASH',e.stack.slice(0,600));process.exit(1)});
