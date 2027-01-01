// The written rules in AGENTS.md that a machine can check. Needs Node and git only. Usage: node rules.js
// BASE is what the tablet has now. First it breaks each rule on purpose, to prove the check notices.
const fs=require('fs'),path=require('path'),vm=require('vm'),{execFileSync}=require('child_process');
const ROOT=path.join(__dirname,'..'),APP=path.join(ROOT,'drawing-studio'),BASE=process.env.BASE||'origin/main';
const git=(...a)=>execFileSync('git',['-C',ROOT,...a],{encoding:'utf8'});

// Saved pictures live under these names. Changing one hides every picture made before.
// If a change is deliberate, upgrade the old pictures, test with one saved by the old version, then edit this list.
const STORES=["open doodle-draft 1","open doodle-paintings 1","open doodle-studio 1","store art id","store draft -","store layers id"];
const OUTSIDE_OK=/^https:\/\/fonts\.(googleapis|gstatic)\.com(\/|$)/; // the font request that is already there

const version=sw=>+(/VERSION = 'doodle-v(\d+)'/.exec(sw)||[])[1];
const offline=sw=>[...sw.split('const FILES')[1].split(';')[0].matchAll(/'([^']+)'/g)].map(m=>m[1]==='./'?'index.html':m[1]);

// s: {text: {file: contents}, all: [files that exist], changed: [files that differ from BASE], was: BASE's sw.js}
function check(s){
  const bad=[],no=(rule,why)=>bad.push({rule,why}),sw=s.text['sw.js'],list=offline(sw),now=version(sw),was=version(s.was);
  const shipped=new Set([...list,...offline(s.was)]),moved=s.changed.filter(f=>shipped.has(f)||f==='sw.js');
  if(!now)no('version',"sw.js: VERSION must look like 'doodle-v21'");
  else if(moved.length&&!(now>was))no('version',`${moved.join(', ')} changed but VERSION is v${now} and the tablet has v${was}. Set VERSION in sw.js to doodle-v${was+1}, or the tablet keeps the old app`);
  for(const f of list)if(!s.all.includes(f))no('offline',`sw.js lists ${f}, which does not exist. One missing file stops the whole update. Remove it from FILES or add the file`);
  const code=list.filter(f=>/\.(html|js|css|webmanifest)$/.test(f)&&s.text[f]!==undefined);
  for(const f of code){
    const t=s.text[f],refs=[];
    if(f.endsWith('.html'))for(const m of t.matchAll(/<(?:script|link|img|a|iframe|source)\b[^>]*?\b(?:src|href)="([^"]+)"/g))refs.push(m[1]);
    if(f.endsWith('.css'))for(const m of t.matchAll(/url\(\s*['"]?([^'")]+)/g))refs.push(m[1]);
    if(f.endsWith('.js'))for(const m of t.matchAll(/location\.href\s*=\s*['"]([^'"]+)/g))refs.push(m[1]);
    if(f.endsWith('.webmanifest'))for(const i of JSON.parse(t).icons||[])refs.push(i.src);
    for(const r of refs){
      if(/^(#|data:|blob:|https?:|\/\/)/.test(r))continue;
      const p=r.split(/[?#]/)[0].replace(/^\.\//,'')||'index.html';
      if(/^duo/.test(p))no('duo',`${f} loads ${p}. Duo stays out of the app until its milestone says otherwise`);
      else if(!list.includes(p))no('offline',`${f} uses ${p}, which is not in FILES in sw.js. It would be missing with no internet. Add it to FILES`);
    }
    for(const m of t.matchAll(/(?:https?:|["'(=]\s*)\/\/[a-z0-9-]+\.[^\s"'`)<]+/gi)){
      const u=m[0].replace(/^["'(=]\s*/,'');
      if(!OUTSIDE_OK.test(u)&&!/^http:\/\/www\.w3\.org\//.test(u))no('outside',`${f} has the outside address ${u}. Nothing a child can reach may open or contact another site. Remove it`);
    }
    if(f.endsWith('.js')||f.endsWith('.html'))for(const m of t.matchAll(/\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|sendBeacon|EventSource|RTCPeerConnection|window\.open\s*\(/g))
      no('outside',`${f} uses ${m[0].replace(/\s*\($/,'')}. The app itself sends nothing and opens nothing. Remove it, or ask the owner first`);
    if(f.endsWith('.js'))try{new vm.Script(t,{filename:f})}catch(e){no('syntax',`${f} does not run: ${e.message}`)}
  }
  const js=code.filter(f=>f.endsWith('.js')).map(f=>s.text[f]).join('\n'),found=new Set();
  for(const m of js.matchAll(/indexedDB\.open\(([^)]*)\)/g)){const a=/^\s*'([^']+)'\s*,\s*(\d+)\s*$/.exec(m[1]);found.add(a?`open ${a[1]} ${a[2]}`:`open ${m[1]} (write the name and number out in full)`)}
  for(const m of js.matchAll(/createObjectStore\(\s*'([^']+)'(?:\s*,\s*\{([^}]*)\})?/g))found.add(`store ${m[1]} ${(/keyPath:\s*'([^']+)'/.exec(m[2]||'')||[,'-'])[1]}`);
  for(const x of STORES)if(!found.has(x))no('pictures',`"${x}" is gone from the code. Pictures already on the tablet would disappear. Keep the old name readable`);
  for(const x of found)if(!STORES.includes(x))no('pictures',`"${x}" is new storage. Check that old pictures still open, then add it to STORES in tests/rules.js`);
  for(const f of Object.keys(s.text).filter(f=>f.endsWith('.html'))){
    const ids=[...s.text[f].matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
    for(const d of new Set(ids.filter((x,i)=>ids.indexOf(x)!==i)))no('ids',`${f} uses id="${d}" twice. The second control would do nothing. Rename one`);
  }
  return bad;
}

const all=fs.readdirSync(APP,{recursive:true}).map(f=>String(f).replace(/\\/g,'/')).filter(f=>fs.statSync(path.join(APP,f)).isFile());
const real={all,text:Object.fromEntries(all.filter(f=>/\.(html|js|css|webmanifest)$/.test(f)).map(f=>[f,fs.readFileSync(path.join(APP,f),'utf8')])),
  was:git('show',`${BASE}:drawing-studio/sw.js`),
  changed:[...git('diff','--name-only',BASE,'--','drawing-studio').split('\n'),...git('ls-files','--others','--exclude-standard','--','drawing-studio').split('\n')].filter(Boolean).map(f=>f.replace('drawing-studio/',''))};
let fail=0;const ok=(n,c,x='')=>{if(!c)fail++;console.log((c?'PASS ':'FAIL ')+n,c?'':x)};

// Break one rule at a time in a copy that is otherwise sound. The check must name that rule.
const sound={...real,was:real.text['sw.js'],changed:[]};
const edit=(f,from,to)=>{const t=sound.text[f].replace(from,to);if(t===sound.text[f])throw Error(`self-test: nothing to change in ${f}`);return{...sound,text:{...sound.text,[f]:t}}};
const breaks=[
  ['a changed app file without a new version','version',{...sound,changed:['app.js']}],
  ['a changed icon without a new version','version',{...sound,changed:['icons/icon-192.png']}],
  ['a version that goes backwards','version',{...edit('sw.js',/doodle-v\d+/,'doodle-v1'),changed:['sw.js']}],
  ['a loaded file missing from the offline list','offline',edit('sw.js',"'atelier-pages.js', ",'')],
  ['an offline file that does not exist','offline',edit('sw.js',"'app.js'","'app.js', 'gone.js'")],
  ['a link out of the app','outside',edit('index.html','</body>','<a href="https://example.com">x</a></body>')],
  ['a link with no https in front','outside',edit('index.html','</body>','<a href="//example.com/x">x</a></body>')],
  ['sending data out','outside',edit('app.js',/$/,'\nfetch("x");')],
  ['loading Duo into the app','duo',edit('index.html','<script src="app.js">','<script src="duo.js"></script><script src="app.js">')],
  ['a renamed picture store','pictures',edit('app.js',"'doodle-studio', 1","'doodle-pics', 1")],
  ['a changed picture store number','pictures',edit('atelier.js',"'doodle-paintings', 1","'doodle-paintings', 2")],
  ['two controls with one id (happened in pull request 14)','ids',edit('atelier.html','id="amount"','id="size"')],
  ['code that does not run','syntax',edit('app.js',/$/,'\nconst = 1;')]];
for(const[n,rule,s]of breaks){const r=check(s);ok(`notices ${n}`,r.some(b=>b.rule===rule),'not noticed')}
const harmless=[['a change to a file the app does not load',{...sound,changed:['duo-trial.js']}],['an app change with a new version',{...edit('sw.js',/doodle-v\d+/,`doodle-v${version(sound.was)+1}`),changed:['app.js','sw.js']}]];
for(const[n,s]of harmless){const r=check(s).filter(b=>b.rule==='version');ok(`allows ${n}`,!r.length,r.map(b=>b.why).join('; '))}

const bad=check(real);for(const r of['version','offline','outside','duo','pictures','ids','syntax']){const b=bad.filter(x=>x.rule===r);ok(`this change keeps the "${r}" rule`,!b.length,'\n  '+b.map(x=>x.why).join('\n  '))}
console.log(fail?fail+' FAILED':'ALL PASS');process.exit(fail?1:0);
