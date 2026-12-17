// The show: teach, get interrupted, answer, flex, get back to teaching. Forever.
import{makeStage}from'./stage.js'
import{answer,online,fromHead,riff}from'./brain.js'
import{V,say,play,recorded,file,warm,library,plan,hush,unlock,mute,ding,prepare,running}from'./voice.js'
const $=i=>document.getElementById(i),C=window.COURSE,O=window.OMAR,wait=ms=>new Promise(r=>setTimeout(r,ms))
const bag={},pick=(k,a=O[k])=>{let b=bag[k];if(!b||!b.length){b=bag[k]=a.slice().sort(()=>Math.random()-.5)}return b.pop()}
const today=()=>{const pt=new Date(new Date().toLocaleString('en-US',{timeZone:'America/Los_Angeles'})),s=new Date(C.starts+'T00:00:00');return Math.max(0,Math.floor((pt-s)/864e5))%C.days.length}
const P_=new URLSearchParams(location.search),TV=P_.has('stream'),GAP=(+P_.get('gap')||420)*1e3,say_=l=>l.slice(l.indexOf('|')+1) // ?stream: the 24/7 broadcast view
if(TV)document.body.classList.add('tv')
let st=null,day=+(/day=(\d+)/.exec(location.hash)||[])[1]-1,started=false,queue=[],jump=null,answered=0,lastAsk=0,busy=false
if(!(day>=0&&day<C.days.length))day=today()
const wk=d=>C.weeks[d/7|0]
function strap(){$('day').textContent=`Week ${(day/7|0)+1} · Day ${day+1}`;$('topic').textContent=C.days[day].t;$('pickday').value=day}
C.weeks.forEach((w,i)=>{const g=document.createElement('optgroup');g.label=`Week ${i+1}: ${w.name}`;for(let d=i*7;d<i*7+7;d++){const o=document.createElement('option');o.value=d;o.textContent=`${d+1}. ${C.days[d].t}`;g.append(o)}$('pickday').append(g)})
strap()
// ---- chat ----
function bubble(who,text,tag){const b=document.createElement('div');b.className='b '+who;if(tag){const s=document.createElement('span');s.className='tag';s.textContent=tag;b.append(s)}const p=document.createElement('p');p.textContent=text;b.append(p);const L=$('log');L.append(b);while(L.children.length>60)L.firstChild.remove();L.scrollTop=L.scrollHeight;return p}
function ask(q){q=q.replace(/\s+/g,' ').trim().slice(0,240);if(!q)return;if(queue.length>=4){bubble('omar','One at a time. I only have the one genius.');return}bubble('you',q);queue.push({q,live:true});lastAsk=performance.now();$('chips').hidden=true;if(!started)start();else if(!busy)hush()}
$('form').onsubmit=e=>{e.preventDefault();ask($('q').value);$('q').value=''}
$('chips').onclick=e=>{const b=e.target.closest('button');if(b)ask(b.textContent)}
$('pickday').onchange=e=>{jump=+e.target.value;queue.length=0;if(!started)start();else hush()}
const soundLabel=()=>{const lost=started&&!V.muted&&!running();$('mute').setAttribute('aria-pressed',V.muted);$('mute').textContent=V.muted?'Sound off':lost?'Tap for sound':'Sound on';return lost}
$('mute').onpointerdown=()=>{$('mute').lost=soundLabel()} // the tap itself brings the sound back, so it must not also switch it off
$('mute').onclick=()=>{const lost=$('mute').lost;$('mute').lost=false;if(!lost)mute(!V.muted);unlock();soundLabel()}
V.onstate=()=>setTimeout(soundLabel,300);setInterval(soundLabel,1000)
$('spoken').onclick=()=>{V.mode=V.mode=='claude'?'mumble':'claude';$('spoken').textContent=V.mode=='claude'?'Stand-in voice':'Puppet mumble'}
V.onready=()=>{$('spoken').hidden=false}
// ---- talking ----
const cap=$('cap')
function chunks(t){const s=t.match(/[^.!?]+[.!?]+["”]?|[^.!?]+$/g)||[t],o=[];for(const x of s){const l=o.at(-1);if(l&&(l+x).length<74)o[o.length-1]+=x;else o.push(x)}return o.map(x=>x.trim())}
const CAM={flex:['low','wide'],point:['mid','close'],shout:['mid','low'],lean:['close','close'],smug:['close','mid'],coffee:['close'],sigh:['close','mid'],think:['mid','side'],shrug:['mid','wide'],count:['mid','board'],teach:['mid','board','side','mid','wide'],type:['mid']}
let camN=0,sinceCut=0
function cam(m,force){const now=performance.now();if(force){st.cut(force);sinceCut=now;return}if(now-sinceCut<3800)return;const a=CAM[m]||CAM.teach;let s=a[camN++%a.length];if(s==st.S.shot)s=a[camN++%a.length];st.cut(s);sinceCut=now}
async function line(l,o={}){ // returns false when he is cut off
  const i=l.indexOf('|'),m=l.slice(0,i),t=l.slice(i+1);st.mood(m);cam(m,m=='coffee'?'close':o.shot);cap.hidden=false
  const cs=chunks(t),cutoff=c=>{cap.textContent=c.split(' ').slice(0,Math.max(2,c.split(' ').length>>1)).join(' ')+'—';st.S.talk=false;st.S.mouth=0;return false},onmouth=v=>st.S.mouth=v
  let played=null
  if(recorded(t)){ // his own voice: one recording, captions paced to it
    const d=cs.map(c=>plan(c).dur),sum=d.reduce((a,b)=>a+b);let at=0;const ends=d.map(x=>at+=x/sum),set=k=>{if(cap.textContent!=cs[k])cap.textContent=cs[k]};set(0);st.S.talk=true;let k=0
    played=await play(file(t),{onmouth,ontime:(s,n)=>{k=Math.max(0,ends.findIndex(e=>s/n<e));set(k)}});if(played===false)return cutoff(cs[k])
  }
  if(played===null)for(const c of cs){cap.textContent=c;st.S.talk=true;if(!await say(c,{shout:m=='shout',onmouth}))return cutoff(c)}
  st.S.talk=false;st.S.mouth=0
  if(m=='coffee')await wait(1500);else await wait(o.gap??180);return true
}
// His opening, cut to the beats of the recording
const INTRO=[[0,"What's the capital of Australia?",'sigh','mid'],[1.86,'Canberra.','smug','close'],[2.68,'Next.','smug','close'],[3.4,'Type your question.','point','mid'],[4.46,'Try to stump me.','shrug','mid'],[5.6,"I'm Omar,",'lean','close'],[6.5,'and Omar knows.','flex','low'],[7.95,'See,','lean','close'],[8.5,'knowledge is a flex.','flex','wide']]
async function intro(){
  let k=-1;cap.hidden=false;st.S.talk=true;const r=await play('intro',{onmouth:v=>st.S.mouth=v,ontime:s=>{let n=k;while(n+1<INTRO.length&&s>=INTRO[n+1][0])n++;if(n!=k){k=n;const[,c,m,shot]=INTRO[k];cap.textContent=c;st.mood(m);cam(m,shot)}}});st.S.talk=false;st.S.mouth=0;if(r)await wait(700)
}
async function handle(){ // somebody interrupted
  busy=true
  while(queue.length&&jump===null){
    const{q,live,canned,ready,name}=queue.shift();ding();st.S.board=0
    if(!live)bubble('you',q,'From the mailbag')
    await line(pick('cut'),{shot:'close'});$('who').textContent=name||(live?'':'From the mailbag');$('ask').textContent=q;$('asked').hidden=!!ready&&ready.some(l=>/988|crisis|emergency/i.test(l))
    let a;if(canned)a=[canned];else if(ready)a=ready;else{const p=answer(q,C.days[day]).then(async a=>{await prepare(a.map(say_));return a}),quick=await Promise.race([p,wait(900).then(()=>0)]);if(!quick){const b=bubble('omar','…');b.parentNode.classList.add('wait');await line(pick('thinking'),{shot:'side'});st.mood('type');a=await p;b.parentNode.remove()}else a=quick}
    bubble('omar',a.map(l=>l.slice(l.indexOf('|')+1)).join(' '));for(const[i,l]of a.entries())await line(l,{shot:i?undefined:'mid'})
    answered++;$('score').textContent=answered;$('asked').hidden=true
  }
  busy=false;if(jump===null)await line(pick('back'),{shot:'mid'})
}
async function teach(l,o){ // keeps saying a line until it gets to finish it
  for(;;){if(jump!==null)return false;if(queue.length)await handle();if(jump!==null)return false;if(await line(l,o))return true;if(!queue.length&&jump===null)return true}
}
async function lesson(){
  const d=C.days[day],B={kicker:`Week ${(day/7|0)+1}: ${wk(day).name}`,title:d.t,items:d.board,shown:0};strap();history.replaceState(null,'','#day='+(day+1));st.drawBoard(B)
  for(const[i,l]of d.lines.entries()){
    const n=Math.min(d.board.length,Math.ceil((i)/(d.lines.length-2)*d.board.length));st.S.board=i>0&&i<d.lines.length-1?1:0;if(n!=B.shown){B.shown=n;st.drawBoard(B)}
    for(const x of d.lines.slice(i+1,i+3))warm(x.slice(x.indexOf('|')+1))
    if(!await teach(l,i==0?{shot:'wide'}:i==1?{shot:'board'}:{gap:320}))return
    if(i&&i%4==0&&!queue.length&&performance.now()-lastAsk>70000){const[q,a]=pick('mailbag');queue.push({q,canned:a});lastAsk=performance.now()}
  }
  st.S.board=0;if(!await teach(pick('hw'),{shot:'mid'}))return;if(!await teach('point|'+d.hw))return;if(!await teach(pick('next'),{shot:'low'}))return;await wait(900)
}
// ---- the stream: questions come from YouTube chat through the voice server, and new material keeps the day from repeating ----
let after=0,working=false,lastRiff=performance.now(),fresh=null
let active=true;addEventListener('obsSourceActiveChanged',e=>{active=!!e.detail?.active}) // OBS says whether his scene is on the air
async function chat(){
  if(working||queue.length>3)return;working=true
  try{const r=await fetch('/chat?after='+after);if(r.ok)for(const m of(await r.json()).items){after=m.id;const a=await answer(m.text,C.days[day],true);if(!a)continue;await prepare(a.map(say_));queue.push({q:m.text,name:m.name,ready:a});lastAsk=performance.now();if(!busy)hush();break}}catch{}
  working=false
}
async function interlude(){
  if(!TV||performance.now()-lastRiff<GAP)return;const l=await(fresh||riff(C.days[day]));fresh=null;lastRiff=performance.now();if(!l.length||!await prepare(l.map(say_)))return
  st.S.board=0;for(const x of l)if(!await teach(x))return;await wait(600)
}
if(TV)setInterval(()=>{if(!started||!active)return;chat();if(!fresh&&performance.now()-lastRiff>GAP*.8)fresh=riff(C.days[day]).then(async l=>{await prepare(l.map(say_));return l}).catch(()=>[])},3000)
async function run(){for(;;){await lesson();await interlude();if(jump!==null){day=jump;jump=null}else day=(day+1)%C.days.length}}
function start(){if(started||!st)return;started=true;unlock();$('start').hidden=true;$('live').hidden=false;lastAsk=performance.now()-40000;document.body.classList.add('on');(queue.length||jump!==null?Promise.resolve():intro()).then(run).catch(e=>{console.error(e);if(TV)setTimeout(()=>location.reload(),8000)})}
$('start').onclick=start
let last=performance.now()
function loop(n){requestAnimationFrame(loop);const dt=(n-last)/1000;last=n;if(!document.hidden)st.step(Math.min(dt,.1))}
async function boot(){
  try{await Promise.all([library,document.fonts.load('italic 800 60px "Barlow Condensed"'),document.fonts.load('600 60px "Barlow Condensed"')]).catch(()=>{})
    st=await makeStage($('c'),'assets/',C.outfit||'fatigues');window.OMAR_STAGE=st;st.mood('smug');st.quick();$('load').hidden=true;$('start').hidden=false
    if(window.CAP){st.step(.016);window.READY=1;return}
    requestAnimationFrame(loop)
    if(TV){unlock();await wait(400);if(running())start()} // OBS lets sound start by itself; in Chrome click Take a seat once
    const q=new URLSearchParams(location.search).get('q');if(q)$('q').value=q.slice(0,240)
  }catch(e){console.error(e);$('load').textContent='The studio could not load on this device. The chat still works: ask Omar below.';$('form').onsubmit=async e=>{e.preventDefault();const q=$('q').value.trim();if(!q)return;$('q').value='';bubble('you',q);const a=await answer(q,C.days[day]);bubble('omar',a.map(l=>l.slice(l.indexOf('|')+1)).join(' '))}}
}
boot();window.OMAR_TEST={fromHead,online}
