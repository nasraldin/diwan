import itertools, colorsys, json, sys
def lin(c): c/=255; return c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4
def unlin(v): v=max(0,min(1,v)); return 12.92*v if v<=0.0031308 else 1.055*v**(1/2.4)-0.055
def h2l(h): h=h.lstrip('#'); return [lin(int(h[i:i+2],16)) for i in (0,2,4)]
M={'prot':[[0.152286,1.052583,-0.204868],[0.114503,0.786281,0.099216],[-0.003882,-0.048116,1.051998]],
   'deut':[[0.367322,0.860646,-0.227968],[0.280085,0.672501,0.047413],[-0.011820,0.042940,0.968881]],
   'trit':[[1.255528,-0.076749,-0.178779],[-0.078411,0.930809,0.147602],[0.004733,0.691367,0.303900]],
   'norm':[[1,0,0],[0,1,0],[0,0,1]]}
def sim(l,k): m=M[k]; return [max(0,min(1,sum(m[i][j]*l[j] for j in range(3)))) for i in range(3)]
def lab(l):
    x=0.4124*l[0]+0.3576*l[1]+0.1805*l[2]; y=0.2126*l[0]+0.7152*l[1]+0.0722*l[2]; z=0.0193*l[0]+0.1192*l[1]+0.9505*l[2]
    f=lambda t: t**(1/3) if t>0.008856 else 7.787*t+16/116
    fx,fy,fz=f(x/0.95047),f(y),f(z/1.08883); return (116*fy-16,500*(fx-fy),200*(fy-fz))
def dE(a,b,k): A,B=lab(sim(a,k)),lab(sim(b,k)); return sum((p-q)**2 for p,q in zip(A,B))**.5
def lum(l): return 0.2126*l[0]+0.7152*l[1]+0.0722*l[2]
def cr(a,b): la,lb=lum(a),lum(b); return (max(la,lb)+0.05)/(min(la,lb)+0.05)
def mind(cols,kinds): return min(dE(a,b,k) for a,b in itertools.combinations(cols,2) for k in kinds)
names=['running','needs-you','review','done','failed','idle']
cur={'Light':['#3349bd','#c07c0c','#7444db','#1a9564','#c33045','#747c8a'],'Dark':['#6680e0','#f5c062','#b79bf3','#6fcfa3','#f08a97','#a3aab6']}
bgs={'Light':['#ffffff','#f6f7f9'],'Dark':['#14161a','#24272f']}
print('current palette, min pairwise dE:')
for m in cur:
    c=[h2l(x) for x in cur[m]]
    print(' ',m,{k:round(mind(c,[k]),1) for k in M}, 'min contrast', round(min(cr(x,h2l(b)) for x in c for b in bgs[m]),2))
def cands(mode):
    out=[]
    for hue in range(0,360,12):
        for s in (0.55,0.75,0.95):
            for v in ([0.45,0.6,0.75,0.9] if mode=='Light' else [0.7,0.85,1.0]):
                r,g,b=colorsys.hsv_to_rgb(hue/360,s,v); hx='#%02x%02x%02x'%(round(r*255),round(g*255),round(b*255)); l=h2l(hx)
                if all(cr(l,h2l(bg))>=3.0 for bg in bgs[mode]): out.append((hx,l))
    return out
res={}
for theme,kinds in (('Red-green',['norm','prot','deut']),('Blue-yellow',['norm','trit'])):
    for mode in ('Light','Dark'):
        C=cands(mode); fixed=[h2l(cur[mode][0]),h2l(cur[mode][5])]  # running, idle kept
        # greedy + refinement: pick 4 colours maximising min distance
        best=None
        pool=[c for c in C if min(dE(c[1],f,k) for f in fixed for k in kinds)>=18]
        import random; random.seed(1)
        for trial in range(400):
            pick=[]; 
            cand=pool[:]; random.shuffle(cand)
            for c in cand:
                if all(min(dE(c[1],p[1],k) for k in kinds)>=22 for p in pick): pick.append(c)
                if len(pick)==4: break
            if len(pick)<4: continue
            sc=mind(fixed+[p[1] for p in pick],kinds)
            if not best or sc>best[0]: best=(sc,pick)
        sc,pick=best
        # assign roles by hue closeness to semantic hue (needs-you ~45 yellow/orange, review ~270, done ~150-200, failed ~0-20)
        def hue(hx): r,g,b=[int(hx[i:i+2],16)/255 for i in (1,3,5)]; return colorsys.rgb_to_hsv(r,g,b)[0]*360
        target={'needs-you':45,'review':285,'done':190,'failed':10}
        bestp=min(itertools.permutations(pick),key=lambda p: sum(min(abs(hue(c[0])-t),360-abs(hue(c[0])-t)) for c,t in zip(p,target.values())))
        pal=[cur[mode][0],bestp[0][0],bestp[1][0],bestp[2][0],bestp[3][0],cur[mode][5]]
        c=[h2l(x) for x in pal]
        res[f'{theme} · {mode}']=pal
        print(theme,mode,dict(zip(names,pal)),{k:round(mind(c,[k]),1) for k in M},'contrast',round(min(cr(x,h2l(b)) for x in c for b in bgs[mode]),2))
json.dump(res,open(sys.argv[1],'w'))
