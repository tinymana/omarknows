"""Turn Omar_CleanShaven.blend into the web puppet: python3 export_omar.py in.blend outdir"""
import bpy,sys,math,json,struct,gzip,os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
src,out=sys.argv[-2:]; os.makedirs(out,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(src),load_ui=False,use_scripts=False)
D=bpy.data.objects; sc=bpy.context.scene
root=lambda n:n.split('.')[0]
# ---- lighter geometry ----
for o in list(D):
    b=root(o.name)
    for m in o.modifiers:
        if m.type=='SUBSURF': m.levels=m.render_levels=1 if b in('Sleeve','Jacket','Trousers','Face','Chin','Boot','Bloused hem') else 1
        if m.type=='BEVEL': m.segments=min(m.segments,2)
    if o.type=='CURVE':
        c=o.data
        if b=='Flyaway': c.bevel_resolution=0; c.resolution_u=3
        if b in('Swept lock','Temple'): c.bevel_resolution=1; c.resolution_u=5
    if o.type=='MESH' and len(o.data.vertices)==1002:
        r={'Eyelet':.06,'Snap':.12,'Button':.2,'Stud':.12,'Catchlight':.12}.get(b,.5 if b in('Cuff','Finger','Thumb','Tongue','Ear','Ear inset','Pupil','Neck') else 1)
        if r<1: m=o.modifiers.new('d','DECIMATE'); m.ratio=r
hooked={v.index:1 for v in D['Smile'].data.vertices if any(g.group==D['Smile'].vertex_groups['Lower lining'].index and g.weight>.01 for g in v.groups)}
sm_w=np.array([next((g.weight for g in v.groups if g.group==D['Smile'].vertex_groups['Lower lining'].index),0.) for v in D['Smile'].data.vertices])
# ---- bones (Blender coordinates): name, parent, pivot ----
B=[('root',None,(0,0,0)),('body','root',(0,0,1.45)),('head','body',(0,.05,3.12)),('jaw','head',tuple(D['Jaw | rotate X'].matrix_world.translation))]
for s,k in((1,'L'),(-1,'R')):  # his left is +x
    B+=[('sh'+k,'body',(.61*s,0,2.62)),('el'+k,'sh'+k,(.80*s,-.06,2.08)),('ha'+k,'el'+k,(.96*s,-.17,1.58))]
    for i,x in enumerate((.9,1.0,1.11)): B.append((f'f{i}{k}','ha'+k,(x*s,-.2,1.385)))
    B.append(('th'+k,'ha'+k,(.88*s,-.23,1.47)))
    B.append(('leg'+k,'root',(.29*s,0,1.58)))
ex=sorted([D['Eye'],D['Eye.001']],key=lambda o:o.matrix_world.translation.x)
eyes={}
for k,e in(('R',ex[0]),('L',ex[1])):
    p=e.matrix_world.translation; eyes[k]=dict(p=tuple(p),r=[d/2 for d in e.dimensions]); B+=[('eye'+k,'head',tuple(p))]
bc={}
dg=bpy.context.evaluated_depsgraph_get()
for n in('Brow','Brow.001'):
    ob=D[n].evaluated_get(dg); me=ob.to_mesh(); co=np.array([ob.matrix_world@v.co for v in me.vertices]); c=co.mean(0); k='L' if c[0]>0 else 'R'; bc[n]='brow'+k; B.append(('brow'+k,'head',tuple(c)))
BI={b[0]:i for i,b in enumerate(B)}; P={b[0]:np.array(b[2]) for b in B}
def bone(o):
    b=root(o.name)
    side='L' if (o.matrix_world.translation.x>0 or (o.name.endswith('.001') and b in('Sleeve',))) else 'R'
    if o.name in bc: return bc[o.name]
    if b in('Pupil','Catchlight'): return 'eye'+side
    if b=='Finger': return 'f%d%s'%(int(np.argmin([abs(abs(o.matrix_world.translation.x)-x) for x in(.9,1.0,1.11)])),side)
    if b=='Thumb': return 'th'+side
    if b=='Mitten': return 'ha'+side
    if b=='Cuff': return 'el'+side
    q=o.parent
    while q:
        if q.name.startswith('Jaw'): return 'jaw'
        if q.name=='Head': return 'head'
        if q.name.startswith('Leg'): return 'leg'+('L' if q.name.endswith(' 1') else 'R')
        if q.name.startswith('Shoulder'): return 'sh'+('L' if q.name.endswith(' 1') else 'R')
        q=q.parent
    return 'body'
parts=[o for o in D if o.type in('MESH','CURVE','FONT')]
bones={o.name:bone(o) for o in parts}; mats={o.name:o.material_slots[0].material.name for o in parts}
# skin surface for shading the fleece
dg=bpy.context.evaluated_depsgraph_get()
def ev(o):
    e=o.evaluated_get(dg); me=e.to_mesh(); me.transform(o.matrix_world); me.calc_loop_triangles(); return me
skin={}
for n in('Face','Chin'):
    me=ev(D[n]); skin[n]=BVHTree.FromPolygons([v.co.copy() for v in me.vertices],[tuple(t.vertices) for t in me.loop_triangles])
# ---- bake the camouflage with its weave ----
RIP='Woodland ripstop'; cam=[o for o in parts if mats[o.name]==RIP]
if cam:  # outfits without camouflage need no textures at all
    bpy.ops.object.select_all(action='DESELECT')
    for o in cam:
        if o.data.users>1: o.data=o.data.copy()
        o.select_set(True)
    bpy.context.view_layer.objects.active=cam[0]
    bpy.ops.object.convert(target='MESH')
    for o in cam:
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name='UV')
        for p in o.data.polygons: p.use_smooth=True
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.003); bpy.ops.object.mode_set(mode='OBJECT')
    nt=bpy.data.materials[RIP].node_tree; tn=nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active=tn
    sc.cycles.samples=4; sc.cycles.device='CPU'; sc.render.bake.margin=6
    for typ,name in(('DIFFUSE','camo'),('NORMAL','camo_n')):
        im=bpy.data.images.new(name,2048,2048); im.colorspace_settings.name='sRGB' if typ=='DIFFUSE' else 'Non-Color'; tn.image=im
        kw=dict(pass_filter={'COLOR'}) if typ=='DIFFUSE' else {}
        if os.path.exists(f'{out}/{name}.png'): continue  # delete the picture to bake it again
        bpy.ops.object.bake(type=typ,**kw); im.filepath_raw=f'{out}/{name}.png'; im.file_format='PNG'; im.save(); print('baked',name,flush=True)
# ---- gather ----
dg=bpy.context.evaluated_depsgraph_get(); S=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
bk={}
def add(key,pos,nor,tri,idx,w,uv=None,ex=None):
    g=bk.setdefault(key,dict(p=[],n=[],t=[],i=[],w=[],uv=[],x=[],c=0)); g['p'].append(pos);g['n'].append(nor);g['t'].append(tri+g['c']);g['i'].append(idx);g['w'].append(w);g['c']+=len(pos)
    if uv is not None:g['uv'].append(uv)
    if ex is not None:g['x'].append(ex)
for o in parts:
    me=ev(o); b=bones[o.name]; m=mats[o.name]; r=root(o.name); nv=len(me.vertices)
    co=np.empty(nv*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    tr=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',tr)
    tl=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('loops',tl)
    if r=='Fleece pile':
        t=tr.reshape(-1,3); tree=skin['Chin' if b=='jaw' else 'Face']; n=len(t)
        # each blade is one triangle; keep 1 in 1, shade it with the skin's own normal
        pos=co[t].reshape(-1,3); nn=np.zeros_like(pos); x=np.zeros(len(pos))
        rng=np.random.default_rng(3).random(n)
        for k in range(n):
            q=[tree.find_nearest(Vector(pos[k*3+j])) for j in range(3)]; d=[a[3] for a in q]; nn[k*3:k*3+3]=np.array(q[0][1]); tip=int(np.argmax(d)); x[k*3:k*3+3]=rng[k]*.49; x[k*3+tip]+=.5
        c=pos.reshape(-1,3,3).mean(1); out_=np.sign(((c-np.array([0,.05,3.75]))*nn[::3]).sum(1)); nn*=np.repeat(np.where(out_==0,1,out_),3)[:,None]
        add('fur',pos,nn,np.arange(n*3),np.tile([BI[b],0,0,0],(n*3,1)),np.tile([1.,0,0,0],(n*3,1)),ex=x); continue
    uvl=me.uv_layers.active if m==RIP else None
    cn=np.empty(len(me.loops)*3); me.corner_normals.foreach_get('vector',cn); cn=cn.reshape(-1,3)[tl]
    if uvl: u=np.empty(len(me.loops)*2); uvl.uv.foreach_get('vector',u); u=u.reshape(-1,2)[tl]
    else: u=None
    key=np.hstack([tr[:,None],np.round(cn*60),np.round(u*8192) if uvl else np.zeros((len(tr),2))]).astype(np.int64)
    _,fi,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); vi=tr[fi]; pos=co[vi]; nor=cn[fi]; N=len(pos)
    idx=np.zeros((N,4),int); w=np.zeros((N,4)); idx[:,0]=BI[b]; w[:,0]=1
    if r=='Sleeve':
        k=b[-1]; a,c=P['sh'+k],P['ha'+k]; L=c-a; t=((pos-a)@L)/(L@L); t0=((P['el'+k]-a)@L)/(L@L); e=S(t0-.15,t0+.15,t); bd=(1-S(-.10,.10,t))*.75
        idx[:,0]=BI['sh'+k]; idx[:,1]=BI['el'+k]; idx[:,2]=BI['body']; w[:,1]=e; w[:,2]=bd; w[:,0]=1-e-bd
    if r=='Neck': h=S(2.75,3.25,pos[:,2]); idx[:,1]=BI['head']; w[:,1]=h; w[:,0]=1-h; idx[:,0]=BI['body']
    if r=='Smile' : h=sm_w[vi] if nv==len(sm_w) else 0; idx[:,0]=BI['head']; idx[:,1]=BI['jaw']; w[:,1]=h; w[:,0]=1-h
    grp='legs|' if b.startswith('leg') else 'hair|' if r in('Swept lock','Flyaway','Temple','Hair cap') else ''
    add(grp+m,pos,nor,inv,idx,w,u[fi] if uvl else None)
# ---- pack ----
blob=bytearray(); H=dict(bones=[dict(n=b[0],p=b[1],at=[round(float(x),4) for x in(b[2][0],b[2][2],-b[2][1])]) for b in B],mats={},meshes=[],eyes={k:dict(r=[v['r'][0],v['r'][2],v['r'][1]]) for k,v in eyes.items()})
ax=D['Jaw | rotate X'].matrix_world.to_3x3()@Vector((1,0,0)); ax.normalize(); H['jawAxis']=[ax.x,ax.z,-ax.y]
for m in bpy.data.materials:
    b=[n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'][0]; H['mats'][m.name]=dict(c=[round(x,4) for x in b.inputs['Base Color'].default_value][:3],r=round(b.inputs['Roughness'].default_value,2))
def put(a):
    while len(blob)%4: blob.append(0)
    o=len(blob); blob.extend(a.tobytes()); return o
tot=0
for k,g in bk.items():
    p=np.vstack(g['p']); n=np.vstack(g['n']); p=np.c_[p[:,0],p[:,2],-p[:,1]]; n=np.c_[n[:,0],n[:,2],-n[:,1]]; n/=np.maximum(np.linalg.norm(n,axis=1),1e-6)[:,None]
    lo=p.min(0); sz=np.maximum(p.max(0)-lo,1e-6); t=np.concatenate(g['t']).astype(np.uint32)
    w=np.vstack(g['w']); wi=np.round(w*255).astype(int); wi[:,0]+=255-wi.sum(1)
    e=dict(k=k,n=len(p),i=len(t),lo=lo.round(5).tolist(),s=sz.round(5).tolist(),p=put(np.round((p-lo)/sz*65535).astype(np.uint16)),nr=put(np.round(n*127).astype(np.int8)),ix=put(t),bi=put(np.vstack(g['i']).astype(np.uint8)),bw=put(wi.astype(np.uint8)))
    if g['uv']: e['uv']=put(np.round(np.clip(np.vstack(g['uv']),0,1)*65535).astype(np.uint16))
    if g['x']: e['x']=put(np.round(np.concatenate(g['x'])*255).astype(np.uint8))
    H['meshes'].append(e); tot+=len(t)//3; print(k,len(p),len(t)//3)
h=json.dumps(H,separators=(',',':')).encode(); h+=b' '*((4-(len(h)+4)%4)%4)
raw=struct.pack('<I',len(h))+h+bytes(blob); open(f'{out}/omar.bin','wb').write(gzip.compress(raw,9)); print('tris',tot,'raw',len(raw),'gz',os.path.getsize(f'{out}/omar.bin'))
