import itertools,colorsys,json
exec(open('cvd.py').read().split("names=")[0])
names=['green','blue','indigo','orange','red','gray','teal']
cur=['#30b270','#4880f0','#6c6ae6','#f69638','#ec5a5a','#6e727c','#28b0c4']
W={'Red-green':{'green':(150,200),'blue':(205,225),'indigo':(245,285),'orange':(36,58),'red':(0,22),'gray':None,'teal':(170,200)},'Blue-yellow':{'green':(110,150),'blue':(205,235),'indigo':(250,290),'orange':(18,36),'red':(335,358),'gray':None,'teal':(165,190)}}
K={'Red-green':['norm','prot','deut'],'Blue-yellow':['norm','trit']}
white=h2l('#ffffff'); surf=[h2l('#24272f'),h2l('#14161a')]
def score(c,kinds): return min(dE(a,b,k) for a,b in itertools.combinations(c,2) for k in kinds)
def worst(pal):
    c=[h2l(x) for x in pal]; return {k:round(min(dE(a,b,k) for a,b in itertools.combinations(c,2)),1) for k in ('norm','prot','deut','trit')}
out={}
for theme in W:
    pal=cur[:]; kinds=K[theme]
    def opts(role):
        w=W[theme][role]; r=[]
        for h in (range(w[0],w[1]+1,4) if w else [220]):
            for s in ((0.08,0.14) if not w else (0.45,0.6,0.75,0.9,1.0)):
                for v in (0.5,0.6,0.7,0.8,0.9,1.0):
                    rgb=colorsys.hsv_to_rgb(h/360,s,v); hx='#%02x%02x%02x'%tuple(round(x*255) for x in rgb); l=h2l(hx)
                    if cr(l,white)>=2.6 and min(cr(l,s2) for s2 in surf)>=3.0: r.append(hx)
        return r
    O={n:opts(n) for n in names}
    for it in range(5):
        for i,role in enumerate(names):
            best=(score([h2l(x) for x in pal],kinds),pal[i])
            for o in O[role]:
                t=pal[:]; t[i]=o; s=score([h2l(x) for x in t],kinds)
                if s>best[0]+0.01: best=(s,o)
            pal[i]=best[1]
    c=[h2l(x) for x in pal]
    print(theme,dict(zip(names,pal)),worst(pal),'white',round(min(cr(x,white) for x in c),2),'surface',round(min(cr(x,s2) for x in c for s2 in surf),2))
    out[theme+' · Dark']={'tiles':dict(zip(names,pal)),'minDeltaE':worst(pal),'minContrastWhiteIcon':round(min(cr(x,white) for x in c),2),'minContrastSurface':round(min(cr(x,s2) for x in c for s2 in surf),2)}
json.dump(out,open('tiles-dark.json','w'),indent=1)
