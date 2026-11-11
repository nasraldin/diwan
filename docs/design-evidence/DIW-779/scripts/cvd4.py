import itertools,colorsys
exec(open('cvd.py').read().split("names=")[0])
names=['running','needs-you','review','done','failed','idle']
base=['#2f49c4',None,'#592466','#0b96e6','#e64d0b','#747c8a']; bgs=['#ffffff','#f6f7f9']
best=[]
for h in range(36,62,2):
    for s in (0.85,0.95,1.0):
        for v in (0.5,0.55,0.6,0.65,0.7,0.75):
            rgb=colorsys.hsv_to_rgb(h/360,s,v); hx='#%02x%02x%02x'%tuple(round(x*255) for x in rgb)
            if min(cr(h2l(hx),h2l(b)) for b in bgs)<3: continue
            pal=base[:]; pal[1]=hx; c=[h2l(x) for x in pal]
            d={k:min(dE(c[1],c[j],k) for j in (0,2,3,4,5)) for k in ('norm','prot','deut')}
            best.append((min(d.values()),hx,{k:round(x,1) for k,x in d.items()},round(min(cr(h2l(hx),h2l(b)) for b in bgs),2),s*v))
best.sort(reverse=True)
for b in best[:8]: print(b)
print('chroma-first:'); 
for b in sorted([x for x in best if x[0]>=15],key=lambda x:-x[4])[:6]: print(b)
