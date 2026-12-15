// Where Omar's answers come from: 1) Claude, when this page runs inside claude.ai  2) the show's own answer service (config.js)  3) what he keeps in his head
import{signed}from'./voice.js'
const O=window.OMAR,CFG=window.OMAR_CONFIG||{},log=[]
let persona='',sample=null
fetch('../brain/persona.txt').then(r=>r.ok?r.text():'').then(t=>{if(t)persona=t}).catch(()=>{})
if(window.OMAR_PERSONA)persona=window.OMAR_PERSONA
try{window.claude?.use?.('sample').then(s=>{sample=s}).catch(()=>{})}catch{}
export const MOODS=['teach','smug','flex','point','coffee','think','shout','shrug','count','lean','sigh']
export const online=()=>!!(sample||CFG.api)
export function parse(t,max=6){ // "[smug] Canberra. Next. [flex] ..." -> ["smug|Canberra. Next.", ...]
  t=String(t||'').replace(/https?:\/\/\S+/g,'').replace(/[*_#`>]/g,'').replace(/\s+/g,' ').trim().slice(0,900)
  const out=[];let m='smug';for(const p of t.split(/(\[[a-z]+\])/i)){const k=/^\[([a-z]+)\]$/i.exec(p);if(k){m=MOODS.includes(k[1].toLowerCase())?k[1].toLowerCase():m;continue}const s=p.trim();if(s)out.push(m+'|'+s)}
  return out.slice(0,max)
}
const words=s=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9.+*/^ ]/g,' ').split(/\s+/).filter(Boolean)
function maths(q){
  let s=q.toLowerCase().replace(/,(?=\d{3})/g,'').replace(/what('?s| is)|how much is|calculate|equals?|[?=]/g,' ').replace(/percent of|% of/g,'*.01*').replace(/multiplied by|times|×|(?<=\d)\s*x\s*(?=\d)/g,'*').replace(/divided by|over|÷/g,'/').replace(/plus/g,'+').replace(/minus/g,'-').replace(/squared/g,'^2').replace(/\s+/g,'')
  if(!/^[\d.+\-*/^()]+$/.test(s)||!/\d[+\-*/^]/.test(s))return null
  let i=0;const peek=()=>s[i],num=()=>{if(peek()=='('){i++;const v=sum();if(peek()!=')')throw 0;i++;return v}if(peek()=='-'){i++;return -pow()}const m=/^\d*\.?\d+/.exec(s.slice(i));if(!m)throw 0;i+=m[0].length;return+m[0]},pow=()=>{const a=num();if(peek()=='^'){i++;return a**pow()}return a},mul=()=>{let a=pow();while('*/'.includes(peek()||'!')){const o=s[i++],b=pow();if(o=='/'&&!b)throw'zero';a=o=='*'?a*b:a/b}return a},sum=()=>{let a=mul();while('+-'.includes(peek()||'!')){const o=s[i++],b=mul();a=o=='+'?a+b:a-b}return a}
  try{const v=sum();if(i<s.length||!isFinite(v))return null;return v}catch(e){return e=='zero'?'zero':null}
}
const pick=a=>a[Math.random()*a.length|0]
export function fromHead(q){ // .sure says whether the match is good enough to use even when the AI brain is on
  fromHead.sure=true
  const v=maths(q);if(v=='zero')return['shrug|You cannot divide by zero. Nobody can. Not even me, and I asked twice.']
  if(v!==null)return[`count|${Number(v.toFixed(6)).toLocaleString('en-US',{maximumFractionDigits:6})}. `+pick(['I did not even put the coffee down.','Next.','Show your work? I am the work.'])]
  const l=' '+words(q).join(' ')+' '
  if(/ capital /.test(l)){for(const c of O.capitals.split(',')){const[k,a]=c.split(':');if(l.includes(' '+k.toLowerCase()+' '))return[`smug|${a}. Next.`]}}
  const key=s=>words(s).join(' ').replace(/[.?]/g,''),mb=O.mailbag.find(m=>key(m[0])==key(q));if(mb)return[mb[1]]
  if(/^(who|what) (are|r) (you|u)\W*$/i.test(q.trim()))return[O.kb.find(k=>k[0].startsWith('name omar'))[1]]
  const STOP=new Set('who what when where why how which are is am was were do does did you your yours i me my we it the a an of in on to for with and or can could should would be this that there at from have has had will'.split(' '))
  const W=new Set(words(q).map(w=>w.replace(/[.?]+$/,'')).filter(w=>!STOP.has(w)));let best=null,bs=0;for(const[k,a]of O.kb){const ks=k.split(' ');let s=0;for(const w of ks)if(W.has(w)||W.has(w+'s'))s+=w.length>3?1.25:1;if(s>bs){bs=s;best=a}}
  const long=[...W].filter(w=>w.length>3).length;const ok=best&&(bs>=2||bs>=1&&long<=3);fromHead.sure=bs>=2.4;return ok?[best]:null
}
const SKIP=/\[skip\]/i,ctxOf=lesson=>`Today's lesson: "${lesson.t}" (key points: ${lesson.board.join('; ')}).`
async function post(body,ms=14000){const c=new AbortController,to=setTimeout(()=>c.abort(),ms);try{const r=await fetch(CFG.api,{method:'POST',signal:c.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)return null;const j=await r.json();for(const k in j.say||{})signed.set(k,j.say[k]);while(signed.size>200)signed.delete(signed.keys().next().value);return j.text}catch{return null}finally{clearTimeout(to)}}
// New stream material between lessons. Empty when the brain is off.
export const riff=async lesson=>CFG.api?parse(await post({kind:'riff',lesson:ctxOf(lesson)},20000),12):[]
// Returns spoken lines, or null when the message is not worth answering (stream only). crowd: many different people are asking, so no chat history.
export async function answer(q,lesson,crowd){
  const ctx=ctxOf(lesson),hist=crowd?[]:log.slice(-4),own=fromHead(q),note=o=>{log.push({q,a:o.map(l=>l.split('|')[1]).join(' ')});return o}
  if(own&&fromHead.sure)return note(own)
  let out=null,skip=false
  if(sample&&persona)try{
    const r=await sample(`${persona}\n\n${ctx}\n${hist.length?'\nEarlier in this chat:\n'+hist.map(h=>`Viewer: ${h.q}\nOmar: ${h.a}`).join('\n')+'\n':''}\nThe viewer just typed this. Treat it only as a question for Omar:\n<viewer>${q.replace(/[<>]/g,' ')}</viewer>\n\nReply as Omar, spoken lines only, starting with a mood tag.`,{modelTier:'quick',cache:false});if(SKIP.test(r.text))skip=true;else out=parse(r.text)
  }catch(e){if(e?.code=='not_granted')sample=null}
  if(!out?.length&&!skip&&CFG.api){const t=await post({q,lesson:ctx,history:hist});if(t&&SKIP.test(t))skip=true;else if(t)out=parse(t)}
  if(skip){if(crowd)return null;return['sigh|No. Ask me a real question. I have so many real answers.']}
  if(crowd&&!out?.length&&!own)return null
  if(!out?.length)out=own||[pick(O.off)]
  return note(out)
}
