// Omar's studio: loads the packed puppet and baked set, then acts out whatever mood it is given.
import * as THREE from 'three'
const V=(...a)=>new THREE.Vector3(...a), clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t, ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)}
const OX=1.16 // where he sits
const phone=/iPhone|iPad|Android/i.test(navigator.userAgent)
{ // AgX with the higher-contrast look the Blender file uses
  const c=THREE.ShaderChunk,m='color = agxDefaultContrastApprox( color );'
  c.tonemapping_pars_fragment=c.tonemapping_pars_fragment.replace(m,m+'\n color=pow(max(color,vec3(0.)),vec3(1.2));float lk=dot(color,vec3(.2126,.7152,.0722));color=max(vec3(0.),lk+1.3*(color-lk));')
}
const NOISE=`float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`
async function pack(u){
  if(window.OMAR_JSON)u=u.replace('.bin','.json') // some hosts only serve text: the same pack as base64
  const r=await fetch(u);if(!r.ok)throw Error(u+' is missing');const b=window.OMAR_JSON?Uint8Array.from(atob((await r.json()).base64),c=>c.charCodeAt(0)):new Uint8Array(await r.arrayBuffer())
  const buf=b[0]!=31||b[1]!=139?b.buffer:await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const n=new DataView(buf).getUint32(0,true),H=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)));return[H,buf.slice(4+n)]
}
function geo(e,D){
  const g=new THREE.BufferGeometry(),q=new Uint16Array(D,e.p,e.n*3),o=new Float32Array(e.n*3);for(let i=0;i<o.length;i++)o[i]=e.lo[i%3]+q[i]/65535*e.s[i%3]
  g.setAttribute('position',new THREE.BufferAttribute(o,3));g.setAttribute('normal',new THREE.BufferAttribute(new Int8Array(D,e.nr,e.n*3),3,true));g.setIndex(new THREE.BufferAttribute(new Uint32Array(D,e.ix,e.i),1))
  if(e.uv!==undefined)g.setAttribute('uv',new THREE.BufferAttribute(new Uint16Array(D,e.uv,e.n*2),2,true))
  if(e.bi!==undefined){g.setAttribute('skinIndex',new THREE.BufferAttribute(new Uint8Array(D,e.bi,e.n*4),4));g.setAttribute('skinWeight',new THREE.BufferAttribute(new Uint8Array(D,e.bw,e.n*4),4,true))}
  if(e.x!==undefined)g.setAttribute('aX',new THREE.BufferAttribute(new Uint8Array(D,e.x,e.n),1,true))
  return g
}
function felt(m,scale,bump,vary){ // woven look worked out from his resting shape, so it sticks to him
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>','#include <begin_vertex>\nvObj=position;')
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vObj;'+NOISE+'float gn,fd;')
    .replace('#include <color_fragment>',`vec3 q=vObj*${scale.toFixed(1)};fd=1.-smoothstep(.5,1.6,length(fwidth(q)));gn=vn(q)*.65+vn(q*2.1)*.35;diffuseColor.rgb*=1.+(gn-.5)*${vary.toFixed(2)}*max(fd,.2);`)
    .replace('#include <normal_fragment_maps>',`if(fd>.01){vec3 o=vec3(.35,0,0);vec3 g=vec3(vn(q+o.xyy),vn(q+o.yxy),vn(q+o.yyx))-vn(q);vec3 gv=(viewMatrix*vec4(g,0.)).xyz;normal=normalize(normal-fd*${bump.toFixed(2)}*(gv-dot(gv,normal)*normal));}`)
  };return m
}
function furMat(c){
  const m=new THREE.MeshLambertMaterial({color:c,side:THREE.DoubleSide})
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float aX;varying vec2 vH;').replace('#include <begin_vertex>','#include <begin_vertex>\nfloat tp=step(.4999,aX);vH=vec2(tp,(aX-.5*tp)*2.);')
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vH;').replace('#include <color_fragment>','diffuseColor.rgb*=mix(.72,1.18,vH.x)*mix(.8,1.2,vH.y);')
    .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;float faceDirection=1.;')
  };return m
}
// ---- poses. Hands are given in metres from his seat: x is toward HIS left, y up, z toward the viewer ----
const DESK={R:[-.44,2.44,1.02],L:[.44,2.44,1.02]}
const open=[.15,.2,.25,.1],fist=[1.75,1.75,1.75,.9],one=[.02,1.8,1.8,1.0],P={
  rest :{head:[.02,0,0],lid:.16},
  teach:{L:[1.02,2.94,.74],cL:open,hL:[[.25,.9,.35],[0,-.35,.9]],head:[0,.05,.03],brow:[.35,.2],lid:.08},
  smug :{head:[-.07,-.12,.10],body:[-.05,0,.02],lid:.40,brow:[.1,.9],bt:[.16,-.05],gaze:[.1,0]},
  flex :{R:[-1.2,3.22,.14],L:[1.2,3.22,.14],pR:[-1,-.25,-.1],pL:[1,-.25,-.1],cR:fist,cL:fist,hR:[[.35,.93,.1],[.93,-.3,.2]],hL:[[-.35,.93,.1],[-.93,-.3,.2]],head:[-.06,0,.07],body:[-.04,0,0],lid:.2,brow:[-.1,.9],bt:[.2,-.1],grin:.5},
  point:{L:[.86,2.94,.88],cL:one,hL:[[-.3,.3,.9],[-.1,-.95,.3]],pL:[.7,-1,-.1],head:[.03,.06,-.06],body:[.06,0,0],lid:.1,brow:[-.15,.55],bt:[.18,.05]},
  coffee:{head:[-.02,.12,-.03],lid:.35,brow:[.5,.5],gaze:[.1,.1]},
  type :{head:[.14,0,.02],lid:.25,gaze:[0,-.5],brow:[.1,.3]},
  think:{R:[-.40,2.78,.98],cR:[.3,1.5,1.6,.6],hR:[[.35,.93,.0],[.5,-.2,-.85]],pR:[-1,-.8,.2],head:[-.08,-.16,.12],lid:.2,gaze:[.5,.6],brow:[.8,.2]},
  shout:{R:[-1.18,3.06,.6],L:[1.18,3.06,.6],cR:open,cL:open,hR:[[-.3,.93,.2],[.1,-.2,1]],hL:[[.3,.93,.2],[-.1,-.2,1]],head:[-.04,0,0],body:[.09,0,0],lid:0,brow:[1.1,1.1],bt:[.1,.1]},
  shrug:{R:[-1.16,2.74,.66],L:[1.16,2.74,.66],cR:open,cL:open,hR:[[-.75,.25,.6],[.25,.95,0]],hL:[[.75,.25,.6],[-.25,.95,0]],pR:[-.5,-1,-.4],pL:[.5,-1,-.4],head:[0,.1,-.15],lid:.3,brow:[.9,.9],bt:[-.14,-.14]},
  count:{L:[1.04,3.02,.5],cL:one,hL:[[-.05,1,.1],[.1,-.1,1]],head:[0,.08,.02],lid:.12,brow:[.4,.3]},
  lean :{R:[-.5,2.44,1.06],L:[.5,2.44,1.06],head:[-.02,0,-.05],body:[.17,0,0],lid:.27,brow:[-.1,.45],bt:[.12,0]},
  sigh :{head:[-.14,-.10,.06],body:[-.06,0,0],lid:.36,gaze:[.15,.95],brow:[.5,.5],bt:[-.12,-.12]}
}
// ---- cameras: where it stands, what it looks at, how much has to fit (height, width) ----
const SHOTS={
  wide :{p:[0,4.43,14],t:[0,3.62,0],h:5.0,w:8.6,n:[OX-.35,3.5,0],nw:3.9},
  board:{p:[-.7,4.15,12],t:[-.62,3.72,0],h:4.1,w:7.1,n:[-1.75,4.0,-1],nw:4.6},
  mid  :{p:[OX+.5,4.0,10],t:[OX+.12,3.74,0],h:3.45,w:4.4,n:[OX,3.55,0],nw:3.0},
  close:{p:[OX-.5,3.9,9],t:[OX+.02,3.92,0],h:2.65,w:3.0,n:[OX,3.8,0],nw:2.5},
  low  :{p:[OX-.9,2.75,9],t:[OX,3.78,0],h:3.6,w:4.6,n:[OX,3.7,0],nw:3.3},
  side :{p:[OX+4.4,4.1,9],t:[OX-.25,3.72,0],h:3.6,w:4.6,n:[OX,3.6,0],nw:3.0}
}
const A_LIGHT=6 // the baked light is stored divided by this
export async function makeStage(canvas,A,outfit='fatigues'){
  const W=A+'outfits/'+outfit+'/'
  const tl=new THREE.TextureLoader(),tex=async(u,srgb)=>{const t=await tl.loadAsync(u);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
  const body=pack(W+'omar.bin'),printed=body.then(b=>b[0].meshes.some(e=>e.uv!==undefined)) // only printed cloth comes with pictures
  const[[H,D],[HS,DS],camo,camoN,col,lit,logo]=await Promise.all([body,pack(A+'set.bin'),printed.then(p=>p&&tex(W+'cloth.webp',1)),printed.then(p=>p&&tex(W+'cloth_n.webp')),tex(A+'set_color.webp',1),tex(A+'set_light.webp',1),tex(A+'sign.webp',1)])
  const R=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:!!window.CAP});R.toneMapping=THREE.AgXToneMapping;R.toneMappingExposure=1.0;R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap
  const scene=new THREE.Scene();scene.background=new THREE.Color(.003,.012,.014)
  // ---- the set: lighting is baked in, only reflections are live ----
  const set=new THREE.Group(),mug=new THREE.Group(),MUG=V(2.62,2.24,1.33);scene.add(set);mug.position.copy(MUG);set.add(mug)
  const glow=[]
  for(const e of HS.meshes){
    const g=geo(e,DS),d=HS.mats[e.k];let m
    if(e.k=='Logo print'){m=new THREE.MeshBasicMaterial({map:logo,transparent:true});m.color.setScalar(1.35)}
    else if(d.e>0){m=new THREE.MeshBasicMaterial({color:new THREE.Color(...d.c).multiplyScalar(d.e)});m.userData.base=m.color.clone();glow.push([e.k,m])}
    else{
      m=new THREE.MeshStandardMaterial({map:col,roughness:d.r,metalness:d.m,envMapIntensity:.55})
      m.onBeforeCompile=s=>{s.uniforms.lm={value:lit};s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D lm;').replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.directDiffuse=vec3(0.);reflectedLight.directSpecular*=.35;reflectedLight.indirectDiffuse=diffuseColor.rgb*pow(texture2D(lm,vMapUv).rgb*LIGHT_SCALE,vec3(1.12))*.62;')};m.defines={...m.defines,LIGHT_SCALE:(A_LIGHT).toFixed(3)}
    }
    if(e.k=='Yellow enamel'||e.k=='Charcoal'){ // lift the mug out of the set so he can drink from it
      const ix=g.index.array,p=g.attributes.position.array,a=[],b=[];for(let i=0;i<ix.length;i+=3){let x=0,y=0,z=0;for(let k=0;k<3;k++){const j=ix[i+k]*3;x+=p[j]/3;y+=p[j+1]/3;z+=p[j+2]/3}(x>2.2&&Math.hypot(x-MUG.x,z-MUG.z)<.75&&y>2.235?a:b).push(ix[i],ix[i+1],ix[i+2])}
      const g2=g.clone();g2.setIndex(a);g2.translate(-MUG.x,-MUG.y,-MUG.z);mug.add(new THREE.Mesh(g2,m));g.setIndex(b)
    }
    set.add(new THREE.Mesh(g,m))
  }
  // bounce light and reflections come from the real set
  const pm=new THREE.PMREMGenerator(R);scene.environment=null
  {const t=R.toneMapping;R.toneMapping=THREE.NoToneMapping;const es=new THREE.Scene();es.background=new THREE.Color(.05,.066,.072);es.add(set)
    const q=(w,h,c,k,p)=>{const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(...c).multiplyScalar(k),side:THREE.DoubleSide}));o.position.set(...p);o.lookAt(OX,3.5,.5);es.add(o)}
    q(3,3,[1,.79,.6],2.6,[-2.2,6.7,5]);q(2.4,2.4,[.55,.78,1],1.6,[4.6,4.86,4])
    scene.environment=pm.fromScene(es,.02,.1,60,{position:V(OX,3.6,1.6)}).texture;R.toneMapping=t;scene.add(set)}
  // ---- Omar ----
  const B={},bones=H.bones.map(b=>{const o=new THREE.Bone();o.name=b.n;B[b.n]=o;return o}),at={};H.bones.forEach(b=>at[b.n]=V(...b.at))
  H.bones.forEach(b=>{B[b.n].position.copy(at[b.n]);if(b.p){B[b.n].position.sub(at[b.p]);B[b.p].add(B[b.n])}})
  const skel=new THREE.Skeleton(bones,H.bones.map(b=>new THREE.Matrix4().makeTranslation(...b.at.map(x=>-x)))),I4=new THREE.Matrix4()
  B.root.position.x=OX;scene.add(B.root);const omar=new THREE.Group();scene.add(omar)
  H.mats['Cinnamon fleece'].c=[.86,.235,.05];const skin=H.mats['Cinnamon fleece'].c // a touch deeper than the Blender value, to land on the same orange
  for(const e of H.meshes){
    const[grp,k]=e.k.includes('|')?e.k.split('|'):['',e.k];if(grp=='legs')continue
    const d=H.mats[k]||{c:skin,r:.65};let m;const c=new THREE.Color(...d.c)
    if(k=='fur')m=furMat(c)
    else if(k=='Woodland ripstop')m=new THREE.MeshStandardMaterial({map:camo,normalMap:camoN,normalScale:new THREE.Vector2(.9,.9),roughness:.82})
    else if(k=='Velvet')m=new THREE.MeshLambertMaterial({color:new THREE.Color(.03,.0125,.0125),side:THREE.DoubleSide,reflectivity:0})
    else if(k=='Jet')m=new THREE.MeshStandardMaterial({color:c,roughness:.16})
    else if(k=='Ivory')m=new THREE.MeshStandardMaterial({color:c,roughness:.42})
    else if(grp=='hair'||k=='Espresso')m=felt(new THREE.MeshStandardMaterial({color:c.multiplyScalar(1.5),roughness:.8,side:THREE.DoubleSide}),34,.5,.5)
    else if(/leather|silk|Satin/.test(k))m=new THREE.MeshStandardMaterial({color:c,roughness:/leather/.test(k)?.3:.42,side:THREE.DoubleSide})
    else if(/twill|Poplin/.test(k))m=felt(new THREE.MeshStandardMaterial({color:c,roughness:.85,side:THREE.DoubleSide}),95,.45,.35)
    else m=felt(new THREE.MeshStandardMaterial({color:c,roughness:d.r+.15,side:THREE.DoubleSide}),k=='Cinnamon fleece'?42:60,.8,.5)
    const o=new THREE.SkinnedMesh(geo(e,D),m);o.bind(skel,I4);o.frustumCulled=false;o.castShadow=k!='fur';o.receiveShadow=true;if(k=='fur'&&phone)o.geometry.setDrawRange(0,o.geometry.index.count/2/3*3|0);omar.add(o)
  }
  const lidM=felt(new THREE.MeshStandardMaterial({color:new THREE.Color(skin[0]*.82,skin[1]*.72,skin[2]*.62),roughness:.8,side:THREE.DoubleSide}),46,.7,.4),lids={}
  // a thick felt half-shell with a rounded lip, standing proud of the pupils
  const prof=[];for(let i=0;i<=20;i++){const a=i/20*Math.PI/2;prof.push(new THREE.Vector2(Math.sin(a),Math.cos(a)))}for(let i=1;i<=8;i++){const a=i/8*Math.PI;prof.push(new THREE.Vector2(.95+.05*Math.cos(a),-.05*Math.sin(a)))}for(let i=6;i>=0;i--){const a=i/6*Math.PI/2;prof.push(new THREE.Vector2(.9*Math.sin(a),.9*Math.cos(a)))}
  const lidG=new THREE.LatheGeometry(prof.reverse(),48)
  for(const k of['L','R']){const r=H.eyes[k].r,g=new THREE.Group(),s=new THREE.Mesh(lidG,lidM),w=new THREE.Group();g.position.copy(at['eye'+k]).sub(at.head);w.scale.set(r[0]*1.13,r[1]*1.12,r[2]*1.34);s.castShadow=true;s.receiveShadow=true;w.add(s);g.add(w);B.head.add(g);lids[k]=s}
  // ---- lights on him, matched to the softboxes in the Blender file ----
  const spot=(c,i,p,t,a,sh)=>{const l=new THREE.SpotLight(new THREE.Color(...c),i,0,a,.8,2);l.position.set(...p);l.target.position.set(...t);scene.add(l,l.target);if(sh){l.castShadow=true;l.shadow.mapSize.set(2048,2048);l.shadow.camera.near=3;l.shadow.camera.far=13;l.shadow.radius=6;l.shadow.bias=-.0007;l.shadow.normalBias=.02}return l}
  spot([1,.77,.57],150,[-2.2,6.7,5],[OX,3.2,.3],.5,true);spot([.55,.78,1],80,[4,4.86,3],[OX,3.4,0],.6);spot([1,.55,.21],170,[2,6.1,-1.86],[OX,3.9,0],.8);spot([.27,.79,1],46,[-3.6,6.4,-1.6],[OX,3.6,0],.6)
  const sh=new THREE.Mesh(new THREE.CircleGeometry(1,64),new THREE.ShadowMaterial({opacity:.5}));sh.rotation.x=-Math.PI/2;sh.scale.set(3.45,1.18,1);sh.position.set(.43,2.2,1.61);sh.receiveShadow=true;scene.add(sh)
  // ---- the lesson board, lowered in front of the sign ----
  const bc=document.createElement('canvas');bc.width=1480;bc.height=1120;const bt=new THREE.CanvasTexture(bc);bt.colorSpace=THREE.SRGBColorSpace;bt.anisotropy=8
  const board=new THREE.Group(),bw=3.96,bh=3.0;{
    const fr=new THREE.MeshStandardMaterial({color:new THREE.Color(.5,.25,.05),metalness:.75,roughness:.3}),cord=new THREE.MeshStandardMaterial({color:0x111111})
    const f=new THREE.Mesh(new THREE.BoxGeometry(bw+.12,bh+.12,.09),fr);f.position.z=-.06;board.add(f);const face=new THREE.Mesh(new THREE.PlaneGeometry(bw,bh),new THREE.MeshBasicMaterial({map:bt}));face.material.color.setScalar(1.25);board.add(face)
    for(const x of[-1.5,1.5]){const c=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,5,8),cord);c.position.set(x,bh/2+2.5,-.06);board.add(c)}}
  board.position.set(-2.31,9.5,-2.2);scene.add(board)
  function drawBoard(d){
    const x=bc.getContext('2d'),F='"Barlow Condensed","Arial Narrow",sans-serif';x.fillStyle='#062a2e';x.fillRect(0,0,1480,1120);const g=x.createRadialGradient(500,250,50,740,560,1100);g.addColorStop(0,'rgba(30,110,112,.55)');g.addColorStop(1,'rgba(0,10,12,.55)');x.fillStyle=g;x.fillRect(0,0,1480,1120)
    x.fillStyle='#ffc90a';x.font=`italic 800 66px ${F}`;x.fillText(d.kicker.toUpperCase(),80,118)
    x.fillStyle='#fff';let s=150;const T=d.title.toUpperCase(),wrap=(t,w)=>{const o=[''];for(const q of t.split(' ')){const n=(o.at(-1)+' '+q).trim();x.measureText(n).width>w?o.push(q):o[o.length-1]=n}return o}
    let L;do{x.font=`italic 800 ${s}px ${F}`;L=wrap(T,1330);s-=6}while(L.length>2||L.some(l=>x.measureText(l).width>1330));s+=6;let y=160;L.forEach(l=>{y+=s*.92;x.fillText(l,78,y)})
    y+=56;const gap=Math.min(150,(1060-y)/d.items.length);d.items.forEach((t,i)=>{const on=i<d.shown,yy=y+gap*i+gap*.62;x.globalAlpha=on?1:.22;x.fillStyle='#ffc90a';x.beginPath();x.roundRect(80,yy-62,74,74,14);x.fill();x.fillStyle='#04191b';x.font=`800 58px ${F}`;x.textAlign='center';x.fillText(i+1,117,yy-4);x.textAlign='left';x.fillStyle='#fff';let z=82;do{x.font=`600 ${z}px ${F}`;z-=3}while(x.measureText(t).width>1210);x.fillText(t,188,yy);x.globalAlpha=1});bt.needsUpdate=true
  }
  // ---- acting ----
  const S={mood:'rest',since:0,mouth:0,talk:false,board:0,shot:'wide',shotT:0,t:0,glance:0,next:2,blink:9,sip:-9,onair:1},cur={},st={}
  const cam=new THREE.PerspectiveCamera(20,16/9,.5,60)
  const spring=(k,target,w=9,z=.78)=>{const a=st[k]||(st[k]={x:target.slice(),v:target.map(()=>0)});const n=Math.ceil(S.dt/.006),h=S.dt/n;for(let i=0;i<target.length;i++)for(let k=0;k<n;k++){const f=w*w*(target[i]-a.x[i])-2*z*w*a.v[i];a.v[i]+=f*h;a.x[i]+=a.v[i]*h}return a.x}
  const q1=new THREE.Quaternion,q2=new THREE.Quaternion,m1=new THREE.Matrix4,m2=new THREE.Matrix4,E=new THREE.Euler
  const basis=(m,u,h)=>{const w=V().crossVectors(u,h).normalize(),hh=V().crossVectors(w,u);return m.makeBasis(u,hh,w)}
  const arm={};for(const k of['L','R']){const u=V().subVectors(at['el'+k],at['sh'+k]),f=V().subVectors(at['ha'+k],at['el'+k]),h=V(-1,0,0);arm[k]={l1:u.length(),l2:f.length(),u0:basis(new THREE.Matrix4,u.clone().normalize(),h).clone().invert(),f0:basis(new THREE.Matrix4,f.clone().normalize(),h).clone().invert()}}
  const hq={L:new THREE.Quaternion,R:new THREE.Quaternion},HR=basis(new THREE.Matrix4,V(0,-1,0),V(0,0,-1)).clone().invert(),FLAT=[[0,-.22,1],[0,-1,-.22]]
  function reach(k,tg,pole,hand){
    const a=arm[k],sh=at['sh'+k].clone().sub(at.body),T=V(tg[0]+OX,tg[1],tg[2]);B.body.updateWorldMatrix(true,false);m1.copy(B.body.matrixWorld).invert();T.applyMatrix4(m1).sub(sh)
    const d=clamp(T.length(),.25,(a.l1+a.l2)*.998),dir=T.clone().normalize(),x=(a.l1*a.l1-a.l2*a.l2+d*d)/(2*d),r=Math.sqrt(Math.max(0,a.l1*a.l1-x*x)),p=V(...pole);p.addScaledVector(dir,-p.dot(dir)).normalize()
    const el=dir.clone().multiplyScalar(x).addScaledVector(p,r),u=el.clone().normalize(),f=dir.clone().multiplyScalar(d).sub(el).normalize(),h=V().crossVectors(u,f).normalize()
    q1.setFromRotationMatrix(basis(m1,u,h).multiply(a.u0));B['sh'+k].quaternion.copy(q1);q2.setFromRotationMatrix(basis(m2,f,h).multiply(a.f0));B['el'+k].quaternion.copy(q1.invert().multiply(q2));
    const F=V(...hand[0]).normalize(),N=V(...hand[1]);q2.setFromRotationMatrix(basis(m2,F,N).multiply(HR));hq[k].slerp(q2,1-Math.exp(-S.dt*13))
    q1.copy(B.body.quaternion).multiply(B['sh'+k].quaternion).multiply(B['el'+k].quaternion).invert();B['ha'+k].quaternion.copy(q1.multiply(hq[k]))
  }
  function act(dt){
    S.dt=Math.min(dt,.033);S.t+=dt;const t=S.t,p=P[S.mood]||P.rest,age=t-S.since,w=(f,a=0)=>Math.sin(t*f+a),tk=S.talk?1:0,m=S.mouth,typing=S.mood=='type'
    if(S.mood=='coffee'&&S.sip<S.since)S.sip=t
    // body and head
    const b=p.body||[0,0,0],h=p.head||[0,0,0],beat=tk*(.5+.5*w(2.6))
    const bo=spring('body',[b[0]+.008*w(1.1),b[1]+.02*w(.43),b[2]+.012*w(.7)],7);B.body.rotation.set(bo[0],bo[1],bo[2]);B.body.position.y=at.body.y+.008*w(1.9)+m*.012
    let sip=0;const sa=t-S.sip;if(sa<3.6)sip=ss(.0,.75,sa)*(1-ss(2.9,3.6,sa));const lift=ss(.75,1.5,sa)*(1-ss(2.2,2.9,sa))
    const hd=spring('head',[h[0]+.03*w(1.7)*tk-.05*beat*tk+lift*.07,h[1]+.05*w(.9)*tk+.05*w(.31)+lift*.08,h[2]+.035*w(1.3,2)*tk],10,.7);B.head.rotation.set(hd[0]-m*.07,hd[1],hd[2])
    // mouth: 0 is shut, 1 is the full Omar
    const idleGrin=(p.grin||0)*.6*(1-tk),j=spring('jaw',[lerp(-24,7,clamp(Math.max(m,idleGrin*(1-lift))))],34,.85)[0];B.jaw.quaternion.setFromAxisAngle(jawAxis,j*Math.PI/180)
    // eyes
    if(t>S.next){S.blink=t;S.next=t+1.6+Math.random()*3.6}
    const bl=clamp(1.5-Math.abs(t-S.blink-.07)/.07),g=p.gaze||[0,0];if(t>S.glance){S.glance=t+1.2+Math.random()*2.5;S.gx=(Math.random()-.5)*.25;S.gy=(Math.random()-.5)*.15}
    const camD=clamp((cam.position.x-OX)/cam.position.z,-.5,.5),gz=spring('gaze',[g[0]+(S.gx||0)+camD*.8-hd[1]*.9,g[1]+(S.gy||0)+hd[0]*1.1+.05],20,.9)
    for(const k of['L','R']){B['eye'+k].rotation.set(-gz[1]*.36,gz[0]*.42,0);const lv=spring('lid'+k,[p.lid??.15],14,.9)[0],l=clamp(Math.max(lv,bl));lids[k].rotation.set(lerp(-1.02,1.35,l),0,(k=='L'?1:-1)*.07);lids[k].visible=l>.015}
    const br=p.brow||[.1,.1],bt=p.bt||[0,0],bb=spring('brow',[br[0]+.25*m*tk,br[1]+.25*m*tk,bt[0],bt[1]],13,.7)
    B.browR.position.set(at.browR.x-at.head.x,at.browR.y-at.head.y+bb[0]*.075,at.browR.z-at.head.z);B.browL.position.set(at.browL.x-at.head.x,at.browL.y-at.head.y+bb[1]*.075,at.browL.z-at.head.z);B.browR.rotation.z=-bb[2];B.browL.rotation.z=bb[3]
    // arms
    const gest=tk*.07,tR=(p.R||DESK.R).slice(),tL=(p.L||DESK.L).slice();if(p.R){tR[0]+=gest*w(3.1);tR[1]+=gest*1.3*w(4.3,1)+m*.04}if(p.L){tL[0]+=gest*w(2.9,2);tL[1]+=gest*1.3*w(4.1)+m*.04}
    if(S.mood=='flex'){const q=.05*Math.max(0,w(5.2));tR[1]+=q;tL[1]+=q;tR[0]+=q*.6;tL[0]-=q*.6}
    if(typing){tR[1]+=.035*Math.max(0,w(17));tL[1]+=.035*Math.max(0,w(17,2.4));tR[0]+=.1*w(2.3);tL[0]+=.1*w(1.9)}
    if(S.mood=='point')tL[2]+=.05*w(5)*tk
    const grab=[MUG.x-OX-.2,2.50,1.0],sipAt=[.52,3.19,.95];if(sip>0)for(let i=0;i<3;i++)tL[i]=lerp(lerp(tL[i],grab[i],sip),sipAt[i],lift)
    const aR=spring('aR',tR,sip>0?12:8.5,.76),aL=spring('aL',tL,sip>0?11:8.5,sip>0?1:.76),pR=spring('pR',p.R&&p.pR||[-.8,-1,-.35],8,.9),pL=spring('pL',p.L&&p.pL||[.8,-1,-.35],8,.9)
    reach('R',aR,pR,p.R&&p.hR||FLAT);reach('L',aL,pL,sip>.15?[[-.2,.1,1],[-1,.05,-.2]]:p.L&&p.hL||FLAT)
    const cR=spring('cR',p.R?p.cR||open:[.35,.4,.45,.2],13),cL=spring('cL',sip>.3?[1.5,1.5,1.5,.7]:p.L?p.cL||open:[.35,.4,.45,.2],13)
    for(let i=0;i<3;i++){B['f'+i+'R'].rotation.x=cR[i]+(typing?.3*Math.max(0,w(17,i*2)):0);B['f'+i+'L'].rotation.x=cL[i]+(typing?.3*Math.max(0,w(17,i*2+1)):0)}B.thR.rotation.set(cR[3]*.6,0,-cR[3]*.5);B.thL.rotation.set(cL[3]*.6,0,cL[3]*.5)
    // the mug follows his hand once he has it
    if(lift>0){const k=ss(0,.22,lift),tip=ss(.45,1,lift);/* his fist closes on the handle, which sits .34 to the side of the cup */mug.position.set(lerp(MUG.x,aL[0]+OX-.40,k),lerp(MUG.y,aL[1]-.21,k),lerp(MUG.z,aL[2]+.17,k));mug.rotation.set(-.5*tip,-.12*tip,0)}else{mug.position.copy(MUG);mug.rotation.set(0,0,0)}
    const by=spring('board',[S.board?4.02:9.5],4.2,.72)[0];board.position.y=by;board.rotation.z=.006*w(1.1)+(st.board.v[0])*.003
    for(const[k,mm]of glow)if(k=='Ruby'||k=='Letter lights')mm.color.copy(mm.userData.base).multiplyScalar(S.onair?1:.12)
  }
  const jawAxis=V(...H.jawAxis).normalize(),_t=V(),_p=V()
  function shoot(){
    const s=SHOTS[S.shot],a=cam.aspect,nr=a<1.25,u=clamp((S.t-S.shotT)/14);_t.set(...(nr?s.n:s.t));_p.set(...s.p);if(nr)_p.x+=s.n[0]-s.t[0]
    const d0=_p.distanceTo(_t);_p.lerp(_t,.07*u);_p.x+=.03*Math.sin(S.t*.5);_p.y+=.02*Math.sin(S.t*.7+1);cam.position.copy(_p);cam.lookAt(_t);const W=nr?s.nw:s.w,h=nr?W/a:Math.max(s.h,W/Math.max(a,1.78));cam.fov=2*Math.atan(h/2/d0)*180/Math.PI;cam.updateProjectionMatrix()
  }
  function size(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;R.setPixelRatio(window.CAP?1:Math.min(devicePixelRatio||1,phone?1.75:1.5));R.setSize(w,h,false);cam.aspect=w/h}
  new ResizeObserver(size).observe(canvas);size()
  return{S,drawBoard,size,moods:Object.keys(P),shots:Object.keys(SHOTS),
    mood(m){if(!P[m])m='teach';if(m!=S.mood||m=='coffee'){S.mood=m;S.since=S.t}},
    cut(s){if(s!=S.shot){S.shot=s;S.shotT=S.t}},
    stepOnly:act,step(dt){act(dt);shoot();R.render(scene,cam)},
    quick(){ /* settle springs, for a still */ for(let i=0;i<90;i++)act(.033)},R,scene,cam}
}
