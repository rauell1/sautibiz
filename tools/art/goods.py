from lib import *
WHITE="#f7f3ea"
def paperbag(name,text,band,fold="#e4ddcd",w=.92,d=.52,h=1.12):
    def f():
        p=mat(WHITE,.8,bump=.35,scale=5)
        hexa(rect(w,d,0),rect(w*.95,d*.9,h),p,.06)
        hexa(rect(w*.95,d*.9,h-.02),rect(w*.93,.1,h+.2),p,.03)
        box(w*.95,.13,.12,mat(band,.6),.03,z=h+.16)
        l=art(name,900,430,band,text,"#ffffff",stripe=None); plate(w*.985,.44,l,y=-d/2-.004+.004,z=.32,lean=.012).location.y=-.006
        s=mat(band,.55); 
        for x in (-1,1):
            o=obj("side",[(x*(w/2+.004),-d/2,.32),(x*(w/2+.004),d/2,.32),(x*(w/2-.006),d/2-.01,.76),(x*(w/2-.006),-d/2+.01,.76)],[(0,1,2,3)],s,False)
    return f
sugar=paperbag("sugar","Sukari","#c8402b"); flour=paperbag("flour","Unga","#2b62a8",h=1.2,w=.96)
salt=paperbag("salt","Chumvi","#15806f",w=.74,d=.4,h=.8)
def sack(name="rice",text="Mchele",col="#d9bf8c",ink="#6b3a16"):
    def f():
        m=mat(col,.95,bump=.9,scale=42)
        o=ball(.62,m,z=.52,sx=.86,sy=.62,sz=.92,lump=.16,seed=3,seg=64)
        for v in o.data.vertices: v.co.z=max(v.co.z,.02)
        lathe(curve([(.27,.96),(.15,1.06),(.13,1.1),(.2,1.2),(.29,1.31),(.27,1.33),(.14,1.25)]),m)
        t=mat("#8a5a2b",.8); 
        for z in (1.06,1.1): bpy.ops.mesh.primitive_torus_add(location=(0,0,z),major_radius=.145,minor_radius=.027); bpy.context.object.data.materials.append(t); bpy.ops.object.shade_smooth()
        if text: arc(.0,0,0,m) if False else None; l=art(name,900,430,"#fbf6ea",text,ink); a=arc(.41,.32,.36,l,95); a.scale=(1.36,1.0,1); a.location=(0,.0,0)
    return f
rice=sack(); potatosack=sack("bag","","#cda46a")
def milk():
    w=mat("#fdfdfb",.35,coat=.3); b=mat("#2b62a8",.35,coat=.3); W=.74;h=.98
    box(W,W*.9,h,w,.025)
    D=W*.9
    obj("roof",[(-W/2,-D/2,h),(W/2,-D/2,h),(W/2,D/2,h),(-W/2,D/2,h),(-W/2,0,h+.36),(W/2,0,h+.36)],[(0,1,5,4),(2,3,4,5),(1,2,5),(3,0,4)],b,False)
    box(W,.05,.15,b,.012,z=h+.33)
    plate(W*.985,.46,art("milk",900,560,"#2b62a8","Maziwa","#ffffff"),y=-D/2-.003,z=.26)
    obj("s",[(W/2+.003,-D/2,.26),(W/2+.003,D/2,.26),(W/2+.003,D/2,.72),(W/2+.003,-D/2,.72)],[(0,1,2,3)],b,False)
    obj("s",[(-W/2-.003,-D/2,.26),(-W/2-.003,D/2,.26),(-W/2-.003,D/2,.72),(-W/2-.003,-D/2,.72)],[(3,2,1,0)],b,False)
def oil():
    g=mat("#f0a51e",.12,trans=.35,coat=1)
    lathe(curve([(.02,0),(.34,0),(.4,.05),(.41,.2),(.41,.85),(.36,1.03),(.2,1.17),(.15,1.26),(.15,1.36)]),g)
    lathe([(.0,1.34),(.19,1.34),(.2,1.36),(.2,1.5),(.18,1.53),(0,1.53)],mat("#c8402b",.35,coat=.4))
    arc(.418,.3,.46,art("oil",1100,480,"#fffdf6","Mafuta","#0f4a43",stripe="#c8402b",fit=.52),170)
def soap():
    for i,(c,r,x) in enumerate((("#f0a08a",3,0),("#fbd3c4",-9,.05))):
        def bar(c=c):
            m=mat(c,.38,sss=.25,coat=.25); o=extrude(rrect(1.26,.5,.12,0,.25),.56,m,.1,seg=6)
            plate(.95,.34,art("soap"+c[1:],900,320,"#00000000","Sabuni","#8c2d1b"),y=-.285,z=.08)
        group(bar,x=x,z=i*.5,rot=r)
def bread():
    crust=mat("#a95a22",.6,bump=.3,scale=14); top=mat("#7d3b12",.55); crumb=mat("#f3d5a0",.9,bump=.8,scale=26)
    o=curve([(-.5,0),(-.5,0),(-.5,.5),(-.62,.68),(-.52,.92),(-.2,1.0),(.2,1.0),(.52,.92),(.62,.68),(.5,.5),(.5,0),(.5,0)],6)[::-1]
    extrude(o,1.0,crust,.05,y=.12); 
    inn=[(x*.9,.045+z*.91) for x,z in o]; extrude(inn,.02,crumb,0,y=-.386)
    group(lambda:(extrude(o,.13,crust,.03),extrude(inn,.02,crumb,0,y=-.066)),x=.03,y=-.56,rot=0)
def eggs():
    c=mat("#8f9aa0",.95,bump=.7,scale=30); random.seed(4)
    box(1.5,.98,.16,c,.06)
    for i in range(4):
        for j in range(3):
            x=-.54+i*.36;y=-.32+j*.32
            lathe(curve([(.1,.1),(.17,.18),(.18,.24),(.15,.24)]),c,32,x,y)
            ball(.158,mat(random.choice(["#c98a5b","#dba77c","#e6bd98","#f1dcc4"]),.42,sss=.15),x,y,.35,sz=1.28)
def tea():
    g=mat("#1c6b46",.45,coat=.3); box(.86,.5,1.0,g,.03)
    plate(.76,.8,art("tea",760,800,"#1c6b46","Majani","#fff6df",draw=lambda d,w,h:(d.ellipse([w*.32,h*.06,w*.68,h*.36],fill="#f7e6bd"),d.ellipse([w*.4,h*.1,w*.6,h*.32],fill="#1c6b46"),d.rectangle([0,h*.72,w,h*.82],fill="#c8402b"))),y=-.254,z=.1)
def soda():
    lathe(curve([(.02,0),(.24,0),(.27,.05),(.27,.32),(.24,.5),(.27,.68),(.26,.82),(.15,1.05),(.1,1.24),(.1,1.36)]),mat("#7c2f12",.08,trans=.3,coat=1))
    lathe([(0,1.34),(.125,1.34),(.13,1.38),(.12,1.43),(0,1.44)],mat("#d9dde0",.25,1)); arc(.262,.36,.3,art("soda",900,400,"#c8402b","Soda","#ffffff",fit=.46),170)
def water():
    lathe(curve([(.02,0),(.26,0),(.3,.05),(.3,.28),(.28,.33),(.3,.38),(.3,.8),(.26,.98),(.13,1.14),(.12,1.24)]),mat("#a9d8ef",.08,trans=.55,coat=1))
    lathe([(0,1.22),(.15,1.22),(.15,1.34),(.13,1.36),(0,1.36)],mat("#2b62a8",.4)); arc(.306,.42,.32,art("water",900,380,"#2b62a8","Maji","#ffffff",fit=.5),170)
def tomato():
    r=mat("#d6301c",.18,coat=.8,sss=.12); g=mat("#3f7d2c",.6)
    for x,y,z,q in ((-.36,0,.3,.36),(.36,.05,.3,.37),(0,-.32,.29,.35),(.02,.02,.76,.35)):
        lathe(curve([(.01,-.72*q),(.5*q,-.78*q),(.98*q,-.2*q),(.93*q,.4*q),(.5*q,.72*q),(.12*q,.6*q),(.01,.55*q)]),r,64,x,y,z)
        for k in range(5):
            a=k*1.256+x; tube([(x,y,z+.6*q),(x+.25*q*math.cos(a),y+.25*q*math.sin(a),z+.74*q),(x+.55*q*math.cos(a),y+.55*q*math.sin(a),z+.72*q,.2)],.035,g)
        tube([(x,y,z+.55*q),(x+.02,y,z+.72*q),(x+.05,y,z+.95*q)],.03,g)
def onion():
    m=mat("#8e2a4c",.3,coat=.4,bump=.3,scale=4); r=mat("#c9a57a",.9)
    for x,y,z,q in ((-.36,0,.33,.37),(.37,.04,.33,.38),(.0,-.33,.32,.35),(0,.03,.8,.35)):
        lathe(curve([(.02,-.9*q),(.5*q,-.82*q),(1.0*q,-.1*q),(.7*q,.6*q),(.2*q,.95*q),(.09*q,1.35*q),(.05*q,1.5*q)]),m,64,x,y,z)
def banana():
    y=mat("#efc51c",.42,coat=.25); b=mat("#5a4015",.8)
    for k in range(4):
        R=.82-.05*k; pts=[]
        for i in range(10):
            t=i/9; a=math.radians(172+t*138); f=(k-1.5)*.26*min(1,t*2.2)
            pts.append((.22+R*math.cos(a)+.06*k*t,-f,1.0+R*math.sin(a)*.98+.03*k,[.3,.45,.85,1,1.06,1.08,1.04,.9,.6,.22][i]))
        tube(pts,.165,y); e=pts[-1]; ball(.05,b,*e[:3])
    tube([(-.57,0,1.02),(-.6,0,1.2),(-.6,0,1.36)],.085,b)
def potato():
    m=mat("#b98a52",.85,bump=.5,scale=12)
    for i,(x,y,z,q) in enumerate(((-.38,.05,.28,.36),(.38,0,.28,.35),(0,-.3,.27,.33),(.03,.05,.68,.35),(-.02,.4,.28,.34))): ball(q,m,x,y,z,sx=1.2,sy=.9,sz=.82,lump=.28,seed=i*3+1)
def tin():
    s=mat("#cfd5d8",.22,1); lathe([(0,0),(.42,0),(.44,.03),(.42,.06),(.42,.98),(.44,1.01),(.42,1.05),(.39,1.05),(.39,1.01),(0,1.01)],s)
    arc(.424,.1,.84,mat("#c8402b",.4,coat=.3),359,90); arc(.428,.36,.34,mat("#fff6df",.5),359,90)
def carton(tape="#efe0bd"):
    c=mat("#c79559",.85,bump=.25,scale=20); box(1.16,.84,.9,c,.025); t=mat(tape,.35,coat=.4)
    box(1.166,.2,.012,t,.004,z=.896); plate(.0001,.0001,t); box(.2,.012,.0001,t,0) if False else None
    for x in (-1,1): obj("tp",[(x*.584,-.1,.9),(x*.584,.1,.9),(x*.584,.1,.62),(x*.584,-.1,.62)],[(0,1,2,3)],t,False)
    plate(.5,.3,mat("#fff8e8",.7),x=.2,y=-.424,z=.16)
    for i in range(3): plate(.34-.08*i,.035,mat("#7b4a22",.8),x=.17-.04*i,y=-.427,z=.36-.075*i)
# menu icons
def mic(body="#1a222b",head="#c4ccd2",ring="#ffc61a"):
    h=mat(head,.3,.85,bump=.0); m=mat(body,.28,.2,coat=.6)
    lathe(curve([(.01,.62),(.2,.66),(.3,.8),(.31,.95),(.31,1.3),(.3,1.45),(.2,1.6),(.01,1.65)]),h,64); lathe([(.318,.98),(.33,1.0),(.33,1.1),(.318,1.12)],mat(ring,.35,coat=.5))
    for z in (1.2,1.29,1.38,1.47): bpy.ops.mesh.primitive_torus_add(location=(0,0,z),major_radius=.31 if z<1.4 else .295,minor_radius=.016); bpy.context.object.data.materials.append(m); bpy.ops.object.shade_smooth()
    tube([(.52*math.cos(a),0,.98+.52*math.sin(a)) for a in [math.radians(180+k*15) for k in range(13)]]and[(-.52,0,1.12),(-.52,0,1.0)]+[(.52*math.cos(math.radians(180+k*12)),0,.98+.52*math.sin(math.radians(180+k*12))) for k in range(1,15)]+[(.52,0,1.0),(.52,0,1.12)],.07,m)
    lathe([(.075,.08),(.075,.5)],m); lathe(curve([(.01,0),(.4,0),(.42,.04),(.36,.1),(.1,.14),(.07,.18)]),m)
def bars():
    for x,h,c in ((-.48,.62,"#7fc4b6"),(0,1.45,"#c8402b"),(.48,1.0,"#f4efe2")): box(.36,.36,h,mat(c,.4,coat=.3),.06,x=x)
def bubble():
    def b(c,dots,dx,dz,y,flip=1):
        o=rrect(1.15,.8,.26,dx,dz); m=mat(c,.35,coat=.3); extrude(o,.24,m,.08,y=y); extrude([(dx-.3*flip,dz-.3),(dx-.36*flip,dz-.66),(dx+.06*flip,dz-.34)][::-1 if flip>0 else 1],.2,m,.03,y=y)
        for k in (-1,0,1): ball(.075,mat(dots,.4),dx+k*.27,y-.12,dz,sy=.5)
    b("#5d9fe0","#ffffff",.2,1.12,.2,-1); b("#fbf8f0","#2b62a8",-.16,.66,-.12)
def book():
    "The shop's debt book, with a pencil"
    def inner():
        red=mat("#d5523f",.42,coat=.3); page=mat("#f7f3e6",.7); edge=mat("#e6dfc8",.8); band=mat("#07302b",.5)
        box(.98,.2,1.24,red,.05,y=.0); box(.9,.16,1.14,page,.02,x=.05,y=-.01,z=.05); box(.98,.05,1.24,red,.025,y=-.1)
        box(.13,.215,1.25,band,.04,x=-.44,y=-.005,z=-.005)
        plate(.56,.34,art("deni",560,340,"#fffdf6","KES","#07302b"),x=.06,y=-.1275,z=.66)
        for k in range(2): box(.5,.012,.035,mat("#f3b5a8",.5),.004,x=.06,y=-.128,z=.42-k*.13)
        yel=mat("#ffc61a",.4,coat=.3); tube([(.28,-.22,.02),(.62,-.22,.98)],.062,yel); tube([(.62,-.22,.98),(.65,-.22,1.07)],.064,mat("#c4ccd2",.25,1)); tube([(.65,-.22,1.07),(.682,-.22,1.16)],.062,mat("#e98a78",.6))
        tube([(.28,-.22,.02),(.245,-.22,-.08,.25)],.062,mat("#ecc995",.6))
    group(inner,rot=18)
def clock():
    r=mat("#c8402b",.35,coat=.5); k=mat("#18222b",.4)
    def f():
        lathe(curve([(.01,0),(.6,0),(.74,.06),(.76,.16),(.7,.25),(.63,.25),(.62,.2)]),r); lathe([(0,.19),(.645,.19),(.645,.215),(0,.216)],mat("#fbf8f0",.5))
        for i in range(12):
            a=i*math.pi/6; ball(.04 if i%3 else .06,k,.5*math.cos(a),.5*math.sin(a),.216,sz=.4)
        tube([(0,0,.25),(0,.2,.25),(0,.42,.25)],.04,k); tube([(0,0,.26),(.14,-.08,.26),(.29,-.17,.26)],.045,k); ball(.07,r,0,0,.28,sz=.5)
    e=group(f); e.rotation_euler=(math.radians(84),0,0); e.location=(0,.1,.78)
def gear():
    o=[];n=8
    for i in range(n):
        for a,rr in ((-.2,.56),(-.13,.76),(.13,.76),(.2,.56)):
            t=2*math.pi*(i+a*1.05)/n; o.append((rr*math.cos(t),.78+rr*math.sin(t)))
    extrude(o,.3,mat("#aeb9c0",.3,.7),.05); 
    def hub(): lathe(curve([(.2,.0),(.2,.0),(.34,.0),(.36,.05),(.3,.1),(.2,.1)]),mat("#2b62a8",.35,coat=.5)); lathe([(0,.02),(.2,.02)],mat("#10201d",.6))
    e=group(hub); e.rotation_euler=(math.radians(90),0,0); e.location=(0,-.13,.78)
def disc(c,draw):
    def f():
        o=group(lambda:lathe(curve([(.01,0),(.62,0),(.76,.07),(.76,.17),(.66,.26),(.01,.27)]),mat(c,.35,coat=.5))); o.rotation_euler=(math.radians(90),0,0); o.location=(0,.1,.78); draw()
    return f
W=lambda:mat("#ffffff",.4)
done=disc("#14805a",lambda:tube([(-.34,-.2,.78),(-.2,-.2,.64),(-.1,-.2,.54),(-.1,-.2,.54),(.06,-.2,.72),(.36,-.2,1.06)],.085,W()))
problem=disc("#c02c1c",lambda:(tube([(0,-.2,.74),(0,-.2,.9),(0,-.2,1.18)],.09,W()),ball(.1,W(),0,-.2,.46)))
def logo():
    extrude(rrect(1.6,1.6,.36,0,.8,16),.34,mat("#ffc61a",.42,coat=.25),.09,seg=8); k=mat("#141a20",.25,coat=.6)
    for i,n in enumerate([1,3,5,3,1]):
        for r in range(n): ball(.108,k,(i-2)*.265,-.17,.8+(r-(n-1)/2)*.265,sy=.75,seg=32)

def logomask():
    extrude(rrect(3,3,.1,0,.8,4),.34,mat("#ffc61a",.42,coat=.25),0); k=mat("#141a20",.25,coat=.6)
    for i,n in enumerate([1,3,5,3,1]):
        for r in range(n): ball(.102,k,(i-2)*.25,-.17,.8+(r-(n-1)/2)*.25,sy=.75,seg=32)
