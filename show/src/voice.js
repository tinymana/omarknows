// How Omar sounds. Every scripted line is a recording in his own voice (assets/voice, listed in index.json).
// Brand new answers use puppet mumble with captions; inside claude.ai a spoken stand-in can be switched on for those.
let ctx=null,out=null,tts=null,stopNow=null
export const V={mode:'mumble',muted:false,onready:null,onstate:null}
try{window.claude?.use?.('tts').then(t=>{if(t){tts=t;V.onready?.()}}).catch(()=>{})}catch{}
export const canSpeak=()=>!!tts
// iPhones treat web audio like game sound: muted by the silent switch and dropped after a call or an app switch.
// Asking for "playback" (and holding a silent sound open, for pages inside other apps) makes Omar count as media, like a video.
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||navigator.platform=='MacIntel'&&navigator.maxTouchPoints>1;let hold=null
function asMedia(){
  try{if(navigator.audioSession&&navigator.audioSession.type!='playback')navigator.audioSession.type='playback'}catch{}
  if(!IOS)return
  if(!hold){const n=4000,b=new Uint8Array(44+n).fill(128),v=new DataView(b.buffer),t=(o,x)=>[...x].forEach((c,i)=>b[o+i]=c.charCodeAt(0));t(0,'RIFF');v.setUint32(4,36+n,true);t(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,8000,true);v.setUint16(32,1,true);v.setUint16(34,8,true);t(36,'data');v.setUint32(40,n,true)
    let x='';for(const c of b)x+=String.fromCharCode(c);hold=new Audio('data:audio/wav;base64,'+btoa(x));hold.loop=true;hold.setAttribute('playsinline','');try{navigator.mediaSession.metadata=new MediaMetadata({title:'Omar Knows'})}catch{}}
  if(hold.paused)hold.play().catch(()=>{})
}
export function unlock(){
  if(!V.muted)asMedia()
  if(!ctx){ctx=new(window.AudioContext||window.webkitAudioContext)();out=ctx.createGain();out.gain.value=V.muted?0:.5;const c=ctx.createDynamicsCompressor();out.connect(c);c.connect(ctx.destination);ctx.onstatechange=()=>V.onstate?.(ctx.state=='running')}
  if(ctx.state!='running')ctx.resume().catch(()=>{})
}
// Any tap brings lost sound back
const wake=()=>{if(ctx&&(ctx.state!='running'||hold?.paused&&!V.muted))unlock()}
for(const e of['touchend','pointerup','keydown'])addEventListener(e,wake,{capture:true,passive:true})
addEventListener('pageshow',wake);document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake();else if(IOS&&ctx){hold?.pause();ctx.suspend().catch(()=>{})}})
export const mute=m=>{V.muted=m;if(out)out.gain.setTargetAtTime(m?0:.5,ctx.currentTime,.02);if(m&&tts)tts.stop();if(m)hold?.pause()}
const FORM={a:[780,1250],e:[530,1850],i:[320,2250],o:[500,900],u:[340,820],y:[330,2100]}
export function plan(text){ // text -> [{t, d, open, f, stress}], seconds
  const ev=[];let t=.04;const W=text.split(/\s+/)
  W.forEach((w,wi)=>{const syl=w.toLowerCase().match(/[aeiouy]+/g)||(/\d/.test(w)?w.replace(/\D/g,'').slice(0,4).split('').map(()=>'e'):['u']);const n=w.length>3&&syl.length>1&&/[^l]e[.,!?]?$/.test(w.toLowerCase())?syl.slice(0,-1):syl
    n.forEach((s,i)=>{const d=.125+Math.min(.06,s.length*.018);ev.push({s:i==0&&/^s|^z|^th|s$|ss|c[ei]/i.test(w.replace(/[^a-z]/gi,'')),t,d,open:({a:1,o:.85,e:.7,i:.5,u:.5,y:.45})[s[0]]*(i?.85:1),f:FORM[s[0]],stress:i==0&&w.length>4,w:wi});t+=d+.012});t+=.045;if(/[,;]$/.test(w))t+=.16;if(/[.!?]["”]?$/.test(w))t+=.34})
  return{ev,dur:t}
}
const env=(p,t)=>{for(const e of p.ev)if(t>=e.t&&t<e.t+e.d){const u=(t-e.t)/e.d;return e.open*Math.sin(Math.PI*Math.min(1,u*1.1))}return 0}
let _h;const hiss=()=>{if(!_h){_h=ctx.createBuffer(1,ctx.sampleRate*.2,ctx.sampleRate);const d=_h.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}return _h} // the light lisp
function mumble(p,shout){
  const t0=ctx.currentTime+.03,bus=ctx.createGain();bus.connect(out)
  for(const e of p.ev){const t=t0+e.t,q=p.ev.length,u=e.t/p.dur,base=(shout?158:118)*(1+.10*Math.sin(u*9)+(e.stress?.1:0)-.14*u)
    const o=ctx.createOscillator();o.type='sawtooth';o.frequency.setValueAtTime(base*1.06,t);o.frequency.linearRampToValueAtTime(base*.94,t+e.d);const g=ctx.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(shout?.34:.24,t+.025);g.gain.setValueAtTime(shout?.34:.24,t+e.d*.6);g.gain.linearRampToValueAtTime(0,t+e.d)
    e.f.forEach((f,i)=>{const b=ctx.createBiquadFilter();b.type='bandpass';b.frequency.value=f;b.Q.value=i?9:6;const k=ctx.createGain();k.gain.value=i?.7:1.3;o.connect(b);b.connect(k);k.connect(g)});if(e.s){const n=ctx.createBufferSource(),b=ctx.createBiquadFilter(),k=ctx.createGain();n.buffer=hiss();b.type='bandpass';b.frequency.value=3600;b.Q.value=.8;k.gain.setValueAtTime(0,t-.03);k.gain.linearRampToValueAtTime(.07,t);k.gain.linearRampToValueAtTime(0,t+.07);n.connect(b);b.connect(k);k.connect(bus);n.start(Math.max(0,t-.03));n.stop(t+.09)}
    {const b=ctx.createBiquadFilter(),k=ctx.createGain();b.type='peaking';b.frequency.value=1050;b.Q.value=2.5;b.gain.value=9;k.gain.value=1;g.connect(b);b.connect(k);k.connect(bus)} // through the nose
    o.start(t);o.stop(t+e.d+.02)}
  return()=>{bus.gain.setTargetAtTime(0,ctx.currentTime,.015)}
}
// Says one line. onmouth gets 0..1 each frame, onword the index of the word being said. Resolves true, or false when cut off.
export function say(text,{shout,onmouth,onword}){
  return new Promise(res=>{
    const p=plan(text);let t0=null,done=false,kill=null,raf,tail=0
    const end=ok=>{if(done)return;done=true;cancelAnimationFrame(raf);kill?.();onmouth(0);stopNow=null;res(ok)}
    stopNow=()=>{if(V.mode=='claude'&&tts)tts.stop();end(false)}
    const tick=()=>{if(done)return;raf=requestAnimationFrame(tick);if(t0===null)return;let t=(performance.now()-t0)/1000;if(t<p.dur){onmouth(env(p,t));let w=0;for(const e of p.ev)if(e.t<=t)w=e.w;onword?.(w)}else if(V.mode=='claude'&&tail)onmouth(env(p,t%p.dur));else end(true)}
    if(V.mode=='claude'&&tts&&!V.muted){tail=1;const off=tts.onState?.(s=>{if(s.state=='speaking'&&t0===null)t0=performance.now()});setTimeout(()=>{if(t0===null)t0=performance.now()},1600);tts.speak(text,{voice:'rounded',rate:1.12,language:'en'}).then(()=>{typeof off=='function'&&off();end(true)}).catch(()=>{typeof off=='function'&&off();if(!done){tail=0;if(t0===null)t0=performance.now()}})}
    else{t0=performance.now();if(running()&&!V.muted)kill=mumble(p,shout)}
    raf=requestAnimationFrame(tick)
  })
}
let REC={},bufs=new Map,pack=null
// A recording is its own file, or a [start, length] slice of assets/voice/all.mp3 when the index says so
const bytes=u=>Array.isArray(u)?(pack??=fetch('assets/voice/all.mp3').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()})).then(b=>b.slice(u[0],u[0]+u[1])):fetch(u).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()})
const at=f=>Array.isArray(f)||f instanceof AudioBuffer?f:`assets/voice/${f}.mp3`
const STUDIO=window.OMAR_CONFIG?.studio // finished studio recordings of the script; the copies in assets/voice are the spare
export const library=fetch('assets/voice/index.json').then(r=>r.ok?r.json():{}).then(j=>{REC=j}).catch(()=>{})
// On the streaming PC the voice server (voice/server.py) says brand new lines in his own voice.
const LIVE=new Map();let srv=false;const onPC=location.port=='8006',look=()=>fetch('/health').then(r=>r.json()).then(j=>{srv=!!j.voice}).catch(()=>{srv=false}).then(()=>setTimeout(look,srv?60000:5000));if(onPC)look()
// On the website the voice service (brain/supabase/functions/omar-voice) says the lines omar-ask signed. All of them or none, so he never changes voice halfway.
export const signed=new Map;const SAY=window.OMAR_CONFIG?.voice;let rest=0
async function real(t,ms){const c=new AbortController,to=setTimeout(()=>c.abort(),ms);try{const r=await fetch(SAY,{method:'POST',signal:c.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({text:t,sig:signed.get(t)})});if(!r.ok){if(r.status==503||r.status==502||r.status==429)rest=performance.now()+6e4;throw 0}return await ctx.decodeAudioData(await r.arrayBuffer())}finally{clearTimeout(to)}}
export async function prepare(texts){ // have every line ready before he opens his mouth
  if(!ctx)return false
  if(!srv&&SAY){const need=[...new Set(texts)].filter(t=>!REC[t]&&!LIVE.has(t));if(!need.length)return true;if(V.muted||performance.now()<rest||need.some(t=>!signed.has(t)))return false
    try{const got=await Promise.all(need.map(t=>real(t,12000)));need.forEach((t,i)=>LIVE.set(t,got[i]));while(LIVE.size>60)LIVE.delete(LIVE.keys().next().value);return true}catch{return false}}
  if(!srv)return false
  for(const t of texts){if(REC[t]||LIVE.has(t))continue;try{const r=await fetch('/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:t})});if(!r.ok)throw 0;LIVE.set(t,await ctx.decodeAudioData(await r.arrayBuffer()))}catch{return false}}
  while(LIVE.size>60)LIVE.delete(LIVE.keys().next().value);return true
}
export const recorded=t=>(!!REC[t]||LIVE.has(t))&&!!ctx
const load=u=>{if(u instanceof AudioBuffer)return u;if(!bufs.has(u)){const spare=()=>bytes(u).then(b=>ctx.decodeAudioData(b)),h=STUDIO&&typeof u=='string'&&/\/([0-9a-f]{12})\.mp3$/.exec(u)?.[1];bufs.set(u,(h?bytes(STUDIO+h+'.mp3').then(b=>ctx.decodeAudioData(b)).catch(spare):spare()).catch(()=>{bufs.delete(u);return null}));if(bufs.size>24)bufs.delete(bufs.keys().next().value)}return bufs.get(u)}
export const warm=t=>{if(REC[t]&&ctx)load(at(REC[t]))}
// Every recording plays equally loud, whichever service made it
const LOUD=new WeakMap,loud=b=>{if(!LOUD.has(b)){const d=b.getChannelData(0);let e=0,n=0;for(let i=0;i<d.length;i+=7){const x=d[i]*d[i];if(x>1e-5){e+=x;n++}}LOUD.set(b,n?Math.min(5,.29/Math.sqrt(e/n)):1)}return LOUD.get(b)}
// Plays a recording and reads the mouth off the sound itself. ontime gets seconds played and the length.
export async function play(file,{onmouth,ontime}){
  let cut=false;stopNow=()=>{cut=true};const b=await load(at(file));if(!b)return null;if(cut)return false
  return new Promise(res=>{
    const s=ctx.createBufferSource(),an=ctx.createAnalyser(),g=ctx.createGain(),d=new Float32Array(1024),k=loud(b);g.gain.value=k;an.fftSize=1024;s.buffer=b;s.connect(an);s.connect(g);g.connect(out);s.start();const t0=ctx.currentTime;let raf,done=false,m=0,was=-1,still=0,then=performance.now()
    const end=ok=>{if(done)return;done=true;cancelAnimationFrame(raf);onmouth(0);stopNow=null;if(!ok)g.gain.setTargetAtTime(0,ctx.currentTime,.015);setTimeout(()=>{try{s.stop()}catch{}},80);res(ok)}
    stopNow=()=>end(false);s.onended=()=>end(true)
    const tick=n=>{if(done)return;raf=requestAnimationFrame(tick);const dt=Math.min(100,Math.max(0,(n||then)-then));then=n||then;if(ctx.currentTime==was){if((still+=dt)>2500)return end(true)}else{was=ctx.currentTime;still=0}an.getFloatTimeDomainData(d);let e=0;for(const x of d)e+=x*x;const r=Math.min(1,Math.max(0,(Math.sqrt(e/d.length)*k/1.9-.012)*6.2));m+=(r-m)*(r>m?.6:.35);onmouth(m);ontime?.(ctx.currentTime-t0,b.duration)}
    raf=requestAnimationFrame(tick)
  })
}
export const file=t=>REC[t]||LIVE.get(t)
export const running=()=>ctx?.state=='running'
export const hush=()=>stopNow?.()
export function ding(){if(!ctx||V.muted)return;const t=ctx.currentTime;[880,1320].forEach((f,i)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=f;g.gain.setValueAtTime(0,t+i*.09);g.gain.linearRampToValueAtTime(.16,t+i*.09+.01);g.gain.exponentialRampToValueAtTime(.001,t+i*.09+.5);o.connect(g);g.connect(out);o.start(t+i*.09);o.stop(t+i*.09+.55)})}
