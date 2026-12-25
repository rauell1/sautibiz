import bpy, bmesh, math, os, random
from mathutils import Vector, noise
from PIL import Image, ImageDraw, ImageFont
HERE=os.path.dirname(os.path.abspath(__file__)); T=HERE+"/tex"; os.makedirs(T,exist_ok=True)
def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]+[1]
_m={}
def mat(c,rough=.5,metal=0,trans=0,coat=0,sss=0,bump=0,scale=30,emit=0,img=None):
    k=(c,rough,metal,trans,coat,sss,bump,scale,emit,img)
    if k in _m: return _m[k]
    m=bpy.data.materials.new("m"); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=n["Principled BSDF"]
    b.inputs["Base Color"].default_value=lin(c); b.inputs["Roughness"].default_value=rough; b.inputs["Metallic"].default_value=metal
    b.inputs["Transmission Weight"].default_value=trans; b.inputs["Coat Weight"].default_value=coat; b.inputs["Coat Roughness"].default_value=.12
    if sss: b.inputs["Subsurface Weight"].default_value=sss; b.inputs["Subsurface Radius"].default_value=(.12,.06,.04)
    if emit: b.inputs["Emission Color"].default_value=lin(c); b.inputs["Emission Strength"].default_value=emit
    if img:
        t=n.new("ShaderNodeTexImage"); t.image=bpy.data.images.load(img); l.new(t.outputs[0],b.inputs["Base Color"]); l.new(t.outputs[1],b.inputs["Alpha"])
    if bump:
        t=n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value=scale; t.inputs["Detail"].default_value=5
        co=n.new("ShaderNodeTexCoord"); l.new(co.outputs["Object"],t.inputs["Vector"])
        p=n.new("ShaderNodeBump"); p.inputs["Strength"].default_value=bump; p.inputs["Distance"].default_value=.03; l.new(t.outputs[0],p.inputs["Height"]); l.new(p.outputs[0],b.inputs["Normal"])
    _m[k]=m; return m
def obj(name,verts,faces,m,smooth=True,uvs=None):
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); me.update()
    if uvs:
        u=me.uv_layers.new()
        for p in me.polygons:
            for li,vi in zip(p.loop_indices,p.vertices): u.data[li].uv=uvs[vi]
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(m)
    if smooth:
        for p in me.polygons: p.use_smooth=True
    return o
def bevel(o,w,seg=4):
    b=o.modifiers.new("b","BEVEL"); b.width=w; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=.6; b.harden_normals=True
    return o
def hexa(b,t,m,bv=.04,seg=4):
    "b, t: four corners (x,y) with z, bottom and top"
    v=[*b,*t]; f=[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    return bevel(obj("h",v,f,m),bv,seg)
def rect(w,d,z,x=0,y=0): return [(x-w/2,y-d/2,z),(x+w/2,y-d/2,z),(x+w/2,y+d/2,z),(x-w/2,y+d/2,z)]
def box(w,d,h,m,bv=.04,x=0,y=0,z=0,seg=4): return hexa(rect(w,d,z,x,y),rect(w,d,z+h,x,y),m,bv,seg)
def lathe(p,m,n=72,x=0,y=0,z=0):
    v=[];f=[]
    for r,h in p:
        for i in range(n):
            a=2*math.pi*i/n; v.append((x+r*math.cos(a),y+r*math.sin(a),z+h))
    for j in range(len(p)-1):
        for i in range(n): f.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    f.append(tuple(range(n))[::-1]); f.append(tuple((len(p)-1)*n+i for i in range(n)))
    return obj("l",v,f,m)
def curve(pts,s=8):
    "Catmull-Rom through profile points; a point given twice stays sharp"
    out=[];P=[pts[0],*pts,pts[-1]]
    for i in range(1,len(P)-2):
        a,b,c,d=P[i-1],P[i],P[i+1],P[i+2]
        for k in range(s):
            t=k/s; out.append(tuple(.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t**3) for q in range(2)))
    return out+[pts[-1]]
def ball(r,m,x=0,y=0,z=0,sx=1,sy=1,sz=1,lump=0,seed=0,seg=48):
    v=[];f=[];R=seg//2
    for j in range(R+1):
        for i in range(seg):
            a=math.pi*j/R;b=2*math.pi*i/seg; d=Vector((math.sin(a)*math.cos(b),math.sin(a)*math.sin(b),math.cos(a)))
            q=r*(1+lump*noise.noise(d*1.7+Vector((seed,seed,seed)))); v.append((x+d.x*q*sx,y+d.y*q*sy,z+d.z*q*sz))
    for j in range(R):
        for i in range(seg): f.append((j*seg+i,(j+1)*seg+i,(j+1)*seg+(i+1)%seg,j*seg+(i+1)%seg))
    o=obj("s",v,f,m); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bm.to_mesh(o.data); bm.free(); return o
def art(name,w,h,bg,text,fg,size=None,stripe=None,draw=None,fit=.84):
    p=f"{T}/{name}.png"; im=Image.new("RGBA",(w,h),bg); d=ImageDraw.Draw(im)
    if stripe: d.rectangle([0,0,w,h*.13],fill=stripe); d.rectangle([0,h*.87,w,h],fill=stripe)
    if draw: draw(d,w,h)
    s=size or 400
    while True:
        F=ImageFont.truetype(HERE+"/b.ttf",s); bb=d.textbbox((0,0),text,font=F)
        if bb[2]-bb[0]<w*fit and bb[3]-bb[1]<h*.62: break
        s-=6
    d.text((w/2,h/2),text,font=F,fill=fg,anchor="mm"); im.save(p); return mat("#ffffff",.45,img=p)
def plate(w,h,m,x=0,y=0,z=0,lean=0):
    return obj("p",[(x-w/2,y,z),(x+w/2,y,z),(x+w/2,y+lean,z+h),(x-w/2,y+lean,z+h)],[(0,1,2,3)],m,False,[(0,0),(1,0),(1,1),(0,1)])
def arc(r,z,h,m,deg=150,n=40,mid=-90):
    v=[];u=[]
    for j in (0,1):
        for i in range(n+1):
            a=math.radians(mid-deg/2+deg*i/n); v.append((r*math.cos(a),r*math.sin(a),z+h*j)); u.append((i/n,j))
    return obj("a",v,[(i,i+1,n+2+i,n+1+i) for i in range(n)],m,True,u)
def tube(pts,r,m,ends=True):
    c=bpy.data.curves.new("c","CURVE"); c.dimensions="3D"; s=c.splines.new("NURBS"); s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts): p.co=(*q[:3],1); p.radius=q[3] if len(q)>3 else 1
    s.use_endpoint_u=True; s.order_u=4; c.bevel_depth=r; c.bevel_resolution=8; c.resolution_u=16; c.use_fill_caps=ends
    o=bpy.data.objects.new("t",c); bpy.context.collection.objects.link(o); c.materials.append(m); return o
def extrude(outline,d,m,bv=.04,y=0,seg=5):
    n=len(outline); v=[(x,y-d/2,z) for x,z in outline]+[(x,y+d/2,z) for x,z in outline]
    f=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    o=obj("e",v,f,m); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free(); return bevel(o,bv,seg) if bv else o
def rrect(w,h,r,cx=0,cz=0,n=10):
    o=[]
    for sx,sz,a0 in ((1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)):
        for k in range(n+1):
            a=math.radians(a0+90*k/n); o.append((cx+sx*(w/2-r)+r*math.cos(a),cz+sz*(h/2-r)+r*math.sin(a)))
    return o[::-1]
def group(fn,x=0,y=0,z=0,rot=0,s=1):
    before=set(bpy.data.objects); fn(); e=bpy.data.objects.new("g",None); bpy.context.collection.objects.link(e)
    for o in set(bpy.data.objects)-before-{e}:
        if not o.parent: o.parent=e
    e.location=(x,y,z); e.rotation_euler=(0,0,math.radians(rot)); e.scale=(s,s,s); return e
def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o,do_unlink=True)
def area(loc,to,size,power,col="#ffffff"):
    L=bpy.data.lights.new("a","AREA"); L.size=size; L.energy=power; L.color=lin(col)[:3]; o=bpy.data.objects.new("a",L); bpy.context.collection.objects.link(o)
    o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def cam(loc,to,lens=85,ortho=None):
    c=bpy.data.cameras.new("c"); c.lens=lens
    if ortho: c.type="ORTHO"; c.ortho_scale=ortho
    o=bpy.data.objects.new("c",c); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=o
def render(path,w,h,samples=72,world=.55):
    s=bpy.context.scene; s.render.engine="CYCLES"; s.cycles.device="CPU"; s.cycles.samples=samples; s.cycles.use_denoising=True; s.cycles.max_bounces=8
    s.render.film_transparent=True; s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100
    s.view_settings.view_transform="Standard"; s.render.image_settings.file_format="PNG"; s.render.image_settings.color_mode="RGBA"
    if not s.world: s.world=bpy.data.worlds.new("w")
    s.world.use_nodes=True; bg=s.world.node_tree.nodes.get("Background") or s.world.node_tree.nodes.new("ShaderNodeBackground"); bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=world
    s.render.filepath=path; bpy.ops.render.render(write_still=True)
