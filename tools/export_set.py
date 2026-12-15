"""Bake OmarKnows_Studio.blend into a light web set: python3 export_set.py in.blend outdir"""
import bpy,sys,math,json,struct,gzip,os,re,time
import numpy as np
src,out=sys.argv[-2:]; os.makedirs(out,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(src),load_ui=False,use_scripts=False)
D=bpy.data.objects; sc=bpy.context.scene; root=lambda n:re.sub(r'\.\d+$','',n)
def puppet(o):
    while o: 
        if o.name=='Omar': return True
        o=o.parent
    return False
for o in D:
    if puppet(o): o.hide_render=True; o.hide_viewport=True
S=[o for o in D if o.type in('MESH','CURVE','FONT') and not puppet(o)]
for o in S:
    for m in o.modifiers:
        if m.type=='BEVEL': m.segments=min(m.segments,2 if root(o.name) in('Desk','Chair') else 1)
    if o.type=='CURVE': o.data.bevel_resolution=min(o.data.bevel_resolution,2); o.data.resolution_u=min(o.data.resolution_u,24)
bpy.ops.object.select_all(action='DESELECT')
for o in S:
    if o.data.users>1: o.data=o.data.copy()
    o.select_set(True)
bpy.context.view_layer.objects.active=S[0]; bpy.ops.object.convert(target='MESH')
mat=lambda o:o.material_slots[0].material.name
LIVE={'Honey light','Letter lights','Logo print','Ruby'}
import bmesh
bake=[o for o in S if mat(o) not in LIVE and root(o.name)!='Floor']
for o in bake:  # drop faces no camera can see
    bm=bmesh.new(); bm.from_mesh(o.data); M=o.matrix_world; R=M.to_3x3().inverted().transposed(); r=root(o.name); kill=[]
    for f in bm.faces:
        n=(R@f.normal).normalized(); c=M@f.calc_center_median()
        if (n.y>.35 and r not in('Coffee','Handle','Broadcast mic','Boom','Pivot','Boom clamp')) or (r=='Desk' and n.z<-.5) or (r in('Acoustic fin','Wall','Cove','Brass reveal') and abs(n.z)>.8 and r!='Cove'): kill.append(f)
    bmesh.ops.delete(bm,geom=kill,context='FACES'); bm.to_mesh(o.data); bm.free()
bake=[o for o in bake if len(o.data.polygons)]
for o in bake:
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name='UV')
bpy.ops.object.select_all(action='DESELECT')
for o in bake: o.select_set(True)
bpy.context.view_layer.objects.active=bake[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=0); bpy.ops.object.mode_set(mode='OBJECT')
# texture space goes where the camera looks: true size per metre, then weighted by object
W={'Wall':.42,'Desk':1.7,'Acoustic fin':.6,'Keyboard':1.6,'Key':1.3,'Coffee':2.,'Handle':1.6,'Broadcast mic':2.2,'Boom':1.2,'Sign':.8,'Cove':.5,'Reed':.5,'Chair':.8}
for o in bake:
    me=o.data; u=np.empty(len(me.loops)*2); uv=me.uv_layers[0].uv; uv.foreach_get('vector',u); u=u.reshape(-1,2); me.calc_loop_triangles()
    co=np.array([o.matrix_world@v.co for v in me.vertices]); t=np.array([lt.vertices[:] for lt in me.loop_triangles]); l=np.array([lt.loops[:] for lt in me.loop_triangles])
    a3=np.linalg.norm(np.cross(co[t[:,1]]-co[t[:,0]],co[t[:,2]]-co[t[:,0]]),axis=1).sum(); e1=u[l[:,1]]-u[l[:,0]]; e2=u[l[:,2]]-u[l[:,0]]; a2=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]).sum()
    k=math.sqrt(a3/max(a2,1e-12))*W.get(root(o.name),1.); uv.foreach_set('vector',(u*k*.05).ravel().astype(np.float32))
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=.0016,rotate=True,scale=True); bpy.ops.object.mode_set(mode='OBJECT')
sc.cycles.device='CPU'; sc.render.bake.margin=4; sc.cycles.use_denoising=False; sc.cycles.use_adaptive_sampling=False; sc.cycles.max_bounces=5; sc.cycles.sample_clamp_indirect=4
def run(name,typ,size,spp,**kw):
    t=time.time(); im=bpy.data.images.new(name,size,size,float_buffer=True); sc.cycles.samples=spp
    for m in {mat(o) for o in bake}:
        nt=bpy.data.materials[m].node_tree; n=nt.nodes.get('BK') or nt.nodes.new('ShaderNodeTexImage'); n.name='BK'; n.image=im; nt.nodes.active=n
    bpy.ops.object.bake(type=typ,**kw); a=np.empty(size*size*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(size,size,4)[::-1]; np.save(f'{out}/{name}.npy',a); print('baked',name,round(time.time()-t),'s max',a[...,:3].max(),'p99',np.percentile(a[...,:3],99),flush=True)
# ---- geometry first, so it is there even if a bake has to be repeated ----
blob=bytearray(); H=dict(meshes=[],mats={}); bk={}
def put(a):
    while len(blob)%4: blob.append(0)
    o=len(blob); blob.extend(a.tobytes()); return o
for o in S:
    if root(o.name)=='Floor' or (mat(o) not in LIVE and o not in bake): continue
    me=o.data; m=mat(o); me.transform(o.matrix_world) if False else None; me.calc_loop_triangles(); M=o.matrix_world
    co=np.array([M@v.co for v in me.vertices]); R=np.array(M.to_3x3().inverted().transposed()); tv=np.array([t.vertices[:] for t in me.loop_triangles]).ravel(); tl=np.array([t.loops[:] for t in me.loop_triangles]).ravel()
    cn=np.empty(len(me.loops)*3); me.corner_normals.foreach_get('vector',cn); cn=cn.reshape(-1,3)[tl]@R.T; cn/=np.linalg.norm(cn,axis=1)[:,None]
    if me.uv_layers: u=np.empty(len(me.loops)*2); (me.uv_layers.active or me.uv_layers[0]).uv.foreach_get('vector',u); u=u.reshape(-1,2)[tl]
    else: u=np.zeros((len(tl),2))
    _,fi,inv=np.unique(np.hstack([tv[:,None],np.round(cn*60),np.round(u*8192)]).astype(np.int64),axis=0,return_index=True,return_inverse=True)
    g=bk.setdefault(m,dict(p=[],n=[],u=[],t=[],c=0)); g['p'].append(co[tv[fi]]);g['n'].append(cn[fi]);g['u'].append(u[fi]);g['t'].append(inv.reshape(-1)+g['c']);g['c']+=len(fi)
tot=0
for k,g in bk.items():
    p=np.vstack(g['p']);n=np.vstack(g['n']);p=np.c_[p[:,0],p[:,2],-p[:,1]];n=np.c_[n[:,0],n[:,2],-n[:,1]];lo=p.min(0);sz=np.maximum(p.max(0)-lo,1e-6);t=np.concatenate(g['t']).astype(np.uint32)
    H['meshes'].append(dict(k=k,n=len(p),i=len(t),lo=lo.round(5).tolist(),s=sz.round(5).tolist(),p=put(np.round((p-lo)/sz*65535).astype(np.uint16)),nr=put(np.round(n*127).astype(np.int8)),ix=put(t),uv=put(np.round(np.clip(np.vstack(g['u']),0,1)*65535).astype(np.uint16)))); tot+=len(t)//3; print(k,len(t)//3)
for m in bpy.data.materials:
    b=[n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'][0].inputs; H['mats'][m.name]=dict(c=[round(x,4) for x in b['Base Color'].default_value][:3],r=round(b['Roughness'].default_value,2),m=round(b['Metallic'].default_value,2),e=round(b['Emission Strength'].default_value,2))
h=json.dumps(H,separators=(',',':')).encode(); h+=b' '*((4-(len(h)+4)%4)%4); open(f'{out}/set.bin','wb').write(gzip.compress(struct.pack('<I',len(h))+h+bytes(blob),9)); print('set tris',tot,os.path.getsize(f'{out}/set.bin'),flush=True)
run('color','DIFFUSE',2048,6,pass_filter={'COLOR'})
run('light','DIFFUSE',2048,36,pass_filter={'DIRECT','INDIRECT'})
