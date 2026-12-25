import sys; from goods import *; import goods as G
def sun(rot,e,ang=8):
    L=bpy.data.lights.new("s","SUN"); L.energy=e; L.angle=math.radians(ang); o=bpy.data.objects.new("s",L); bpy.context.collection.objects.link(o); o.rotation_euler=[math.radians(x) for x in rot]
def paving(n=192):
    clear(); obj("g",[(-4,-4,0),(4,-4,0),(4,4,0),(-4,4,0)],[(0,1,2,3)],mat("#ffc61a",.6),False)
    m=mat("#ffc61a",.42)
    for x in range(-3,4):
        for y in range(-3,4): lathe(curve([(.31,-.01),(.31,0),(.285,.05),(.235,.105),(.2,.115),(.19,.115),(.05,.117)]),m,64,x,y)
    sun((50,0,-140),2.2,10); cam((0,0,10),(0,.0001,0),ortho=3); render(f"{HERE}/out/paving3.png",3*n,3*n,128,.3)
    im=Image.open(f"{HERE}/out/paving3.png").convert("RGB").crop((n,n,2*n,2*n)); b=im.getpixel((1,1)); print("base",b)
    t=(255,198,26); q=im.load(); o=Image.new("RGB",im.size)
    for x in range(im.width):
        for y in range(im.height):
            r=q[x,y][1]/max(1,b[1]); w=max(0,min(.75,(r-1)*2.2)); r=min(1,r)
            o.putpixel((x,y),tuple(round(c*r*(1-w)+255*w) for c in t))
    o.save(f"{HERE}/out/paving.png")
def awning(n=240):
    clear(); R=mat("#c8402b",.75,bump=.1,scale=60);W=mat("#fbf8f1",.75,bump=.1,scale=60); N=20
    for k in range(-4,4):
        v=[];f=[];rows=[]
        for q in range(9): t=q/8; rows.append((-.75*t,1.15-.62*t,0))
        for q in range(1,9): rows.append((-.77,.53,q/8))
        for (y,z,d) in rows:
            for i in range(N+1):
                u=i/N; p=math.sin(math.pi*u)**.7; dep=.17+.3*math.sqrt(max(0,1-(2*u-1)**2))
                v.append((k+u*.996+.002,y-.085*p,z+.04*p-d*dep))
        c=N+1
        for j in range(len(rows)-1):
            for i in range(N): f.append((j*c+i,(j+1)*c+i,(j+1)*c+i+1,j*c+i+1))
        o=obj("a",v,f,R if k%2 else W); s=o.modifiers.new("s","SOLIDIFY"); s.thickness=.03
    sun((52,0,-28),2.15,10); cam((0,-10,2.6),(0,-.4,.62),ortho=6); render(f"{HERE}/out/awning3.png",6*n,2*n,96,.5)
    im=Image.open(f"{HERE}/out/awning3.png"); a=im.crop((2*n,0,4*n,2*n)); b=a.getbbox(); print(b); a.crop((0,b[1],2*n,b[3])).save(f"{HERE}/out/awning.png")
def window(w=1200,smp=128):
    clear(); wood=mat("#8a5227",.55,bump=.25,scale=9,coat=.15); dk=mat("#0f5a50",.9); sh=mat("#9a6234",.5,bump=.2,scale=9,coat=.2)
    W=5.4;H=3.9;D=1.5
    box(W,.08,H,dk,.01,y=D,z=0); box(.1,D,H,dk,.01,x=-W/2,y=D/2); box(.1,D,H,dk,.01,x=W/2,y=D/2); box(W,D,.1,dk,.01,y=D/2,z=H)
    for x in (-1,1): box(.3,.34,H+.3,wood,.05,x=x*(W/2+.05),y=-.1)
    box(W+.7,.42,.34,wood,.06,y=-.12,z=H+.02); box(W+.9,1.1,.2,sh,.05,y=0,z=-.2); box(W+.1,1.7,.2,sh,.01,y=.85,z=-.2)
    box(W,1.05,.11,sh,.03,y=.95,z=1.92)
    def put(fn,x,z,rot=-18,s=1,y=.75): group(fn,x=x,y=y,z=z,rot=rot,s=s)
    put(G.bread,-1.95,2.03,-24,.95); put(G.milk,-.72,2.03,-18,1.0); put(G.flour,.5,2.03,-14,.95); put(G.tea,1.45,2.03,-8,.95); put(G.salt,2.2,2.03,8,1)
    put(G.rice,-2.0,0,0,1.05,.7); put(G.oil,-.85,0,6,1.0,.5); put(G.sugar,.15,0,-14,1.05,.55); put(G.soap,1.25,0,-12,.8,.5); put(G.tomato,2.15,0,0,.72,.45)
    ball(.13,mat("#fff0c9",.3,emit=9),0,.5,3.42); tube([(0,.5,3.5),(0,.5,3.7),(0,.5,3.95)],.02,mat("#1a222b",.5)); lathe([(.06,3.5),(.26,3.42),(.27,3.4),(.05,3.56)],mat("#c8402b",.4,coat=.4),48,0,.5)
    area((0,.0,3.6),(0,.9,1),1.6,42,"#ffdf9f"); area((-4,-6,6),(0,0,1.8),4,620); area((5,-5,3),(0,0,1.5),4,170,"#dfeaff")
    cam((0,-15,3.6),(0,0,1.92),82); render(f"{HERE}/out/window.png",w,int(w*.8),smp,.4)
{"p":paving,"a":awning,"w":window,"wd":lambda:window(700,32)}[sys.argv[1]]()
