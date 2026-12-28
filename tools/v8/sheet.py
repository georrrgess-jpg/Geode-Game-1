"""python3 sheet.py out.png cols width img... : a labelled contact sheet"""
import sys,os
from PIL import Image,ImageDraw
out,c,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);ims=[]
for f in sys.argv[4:]:
    a=Image.open(f).convert('RGBA');k=w/a.width;ims.append((os.path.basename(f),a.resize((w,max(1,int(a.height*k))))))
h=max(a.height for _,a in ims)+16
s=Image.new('RGB',(c*(w+6),-(-len(ims)//c)*(h+4)),(60,52,48));d=ImageDraw.Draw(s)
for i,(n,a) in enumerate(ims):
    x,y=(i%c)*(w+6),(i//c)*(h+4);d.text((x+2,y),n,fill='white');s.paste(a,(x,y+14),a)
s.save(out)
