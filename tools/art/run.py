import sys; from goods import *; import goods as G
STUDIO=lambda:(area((-3.6,-4.5,5.2),(0,0,.6),3.2,430),area((4.5,-3,2.2),(0,0,.6),3.5,95,"#dfeaff"),area((1,3.6,4.5),(0,0,.8),2.5,170))
rot=dict(soap=-14,bread=-30,eggs=-18,tomato=0,onion=0,banana=0,potato=0,oil=8,soda=8,water=8,tin=0,mic=-20,mic2=-14,bars=-26,bubble=-20,clock=-24,gear=-24,done=-18,problem=-18,logo=-18,logoflat=0,logomask=0)
def go(n,res=640,smp=64):
    clear(); STUDIO(); f={"carton":G.carton,"mic2":G.mic,"logoflat":G.logo}.get(n) or getattr(G,n); group(f,rot=rot.get(n,-24))
    cam((0,-11,2.6 if not n.startswith("logo") or n=="logo" else .8),(0,0,.76 if n not in ("logoflat","logomask") else .8),190 if n not in ("logoflat","logomask") else 218); render(f"{HERE}/out/{n}.png",res,res,smp,.42)
for n in sys.argv[2:]: go(n,int(sys.argv[1]),24 if int(sys.argv[1])<400 else 96)
