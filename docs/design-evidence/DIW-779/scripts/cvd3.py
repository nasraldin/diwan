import itertools,colorsys,json
exec(open('cvd.py').read().split("names=")[0])
names=['running','needs-you','review','done','failed','idle']
bgs={'Light':['#ffffff','#f6f7f9'],'Dark':['#14161a','#24272f']}
W={'Red-green':{'needs-you':(42,58),'review':(288,322),'done':(186,206),'failed':(6,24)},'Blue-yellow':{'needs-you':(20,36),'review':(268,292),'done':(135,160),'failed':(340,358)}}
start={'Red-green · Light':['#2f49c4','#8a6d00','#a12fa8','#00809a','#b8320a','#747c8a'],'Red-green · Dark':['#6f8cf0','#f0e442','#e58fd6','#4cc9f0','#ff7a45','#a3aab6'],'Blue-yellow · Light':['#2f49c4','#a34a00','#7b2fb3','#167a3e','#c9183a','#747c8a'],'Blue-yellow · Dark':['#7d95f5','#ff9d4d','#c79bf7','#3ecf7a','#ff5c7a','#a3aab6']}
K={'Red-green':['norm','prot','deut'],'Blue-yellow':['norm','trit']}
def score(c,kinds): return min(dE(a,b,k) for a,b in itertools.combinations(c,2) for k in kinds)
out={}
for key,pal in start.items():
    theme,mode=key.split(' · '); kinds=K[theme]; pal=pal[:]
    def opts(role):
        lo,hi=W[theme][role]; r=[]
        for h in range(lo,hi+1,4):
            for s in (0.5,0.65,0.8,0.95,1.0):
                for v in ([0.4,0.5,0.6,0.7,0.8,0.9] if mode=='Light' else [0.75,0.85,0.95,1.0]):
                    rgb=colorsys.hsv_to_rgb(h/360,s,v); hx='#%02x%02x%02x'%tuple(round(x*255) for x in rgb)
                    if all(cr(h2l(hx),h2l(b))>=3.0 for b in bgs[mode]): r.append(hx)
        return r
    for it in range(4):
        for role in ('needs-you','review','done','failed'):
            i=names.index(role); best=(score([h2l(x) for x in pal],kinds),pal[i])
            for o in opts(role):
                t=pal[:]; t[i]=o; s=score([h2l(x) for x in t],kinds)
                if s>best[0]+0.01: best=(s,o)
            pal[i]=best[1]
    c=[h2l(x) for x in pal]; worst={}
    for kd in ['norm','prot','deut','trit']:
        d=min(((dE(a,b,kd),names[i],names[j]) for (i,a),(j,b) in itertools.combinations(enumerate(c),2))); worst[kd]=(round(d[0],1),d[1],d[2])
    print(key,dict(zip(names,pal)),worst,'contrast',round(min(cr(x,h2l(b)) for x in c for b in bgs[mode]),2))
    out[key]={'palette':dict(zip(names,pal)),'minDeltaE':{k:v[0] for k,v in worst.items()},'minContrast':round(min(cr(x,h2l(b)) for x in c for b in bgs[mode]),2)}
json.dump(out,open('cvd-final.json','w'),indent=1)
