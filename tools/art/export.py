"""Crops the renders in out/ and writes the files the website uses."""
from PIL import Image
import glob,os
R=os.path.abspath(os.path.join(os.path.dirname(__file__),"../.."))+"/"
A=R+"src/art/";P=R+"public/"
goods="sugar flour salt rice milk oil soap bread eggs tea soda water tomato onion banana potato tin carton potatosack".split()
for n in goods:
    m=Image.open(f"out/{n}.png"); m=m.crop(m.getbbox()); m=m.resize((round(m.width*.62),round(m.height*.62)),Image.LANCZOS); m.save(A+{"potatosack":"sack"}.get(n,n)+".webp",quality=84,method=6)
def sq(n,z,out,pad=.02):
    m=Image.open(f"out/{n}.png"); m=m.crop(m.getbbox()); q=round(max(m.size)*(1+2*pad)); o=Image.new("RGBA",(q,q)); o.paste(m,((q-m.width)//2,(q-m.height)//2)); o.resize((z,z),Image.LANCZOS).save(out,**({"quality":86,"method":6} if out.endswith("webp") else {"optimize":True}))
for n,o in dict(mic="talk",carton="stock",bars="reports",bubble="messages",clock="history",book="debts",gear="settings",done="done",problem="problem").items(): sq(n,112,A+f"icon-{o}.webp")
sq("mic",288,A+"mic.webp"); sq("logoflat",112,A+"logo.webp",0); sq("logoflat",192,P+"icon-192.png",0); sq("logoflat",512,P+"icon-512.png",0)
k=Image.open("out/logomask.png").convert("RGB"); k.resize((512,512),Image.LANCZOS).save(P+"icon-maskable.png",optimize=True); k.resize((180,180),Image.LANCZOS).save(R+"src/app/apple-icon.png",optimize=True)
w=Image.open("out/window.png"); w=w.crop(w.getbbox()); w.save(A+"window.webp",quality=84,method=6); print(w.size)
a=Image.open("out/awning.png"); a.resize((320,round(a.height*320/a.width)),Image.LANCZOS).save(A+"awning.webp",quality=86,method=6)
Image.open("out/paving.png").resize((128,128),Image.LANCZOS).save(A+"paving.webp",quality=92,method=6)
