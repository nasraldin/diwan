import colorsys,json
exec(open('cvd.py').read().split("names=")[0])
def hexl(l): return '#%02x%02x%02x'%tuple(round(unlin(x)*255) for x in l)
def hx2rgb(h): h=h.lstrip('#'); return [int(h[i:i+2],16)/255 for i in (0,2,4)]
def crh(a,b): return cr(h2l(a),h2l(b))
# accents
indigo={'50':'#f1f0fe','200':'#c9c7fb','300':'#a9a7ff','400':'#8b88ff','500':'#5f5ce8','600':'#4b47e6','700':'#3a36c9','800':'#2d2a9e','950':'#1f1d45'}
bases={'Blue':'#4461d6','Green':'#1fa971','Amber':'#e09a1e','Rose':'#e1475b','Violet':'#8b5cf6'}
def match(base,target):
    r,g,b=hx2rgb(base); h,l,s=colorsys.rgb_to_hls(r,g,b); lo,hi=0.0,1.0; t=lum(h2l(target))
    for _ in range(40):
        mid=(lo+hi)/2; rgb=colorsys.hls_to_rgb(h,mid,min(1,s*1.05)); L=lum([lin(x*255) for x in rgb])
        if L<t: lo=mid
        else: hi=mid
    rgb=colorsys.hls_to_rgb(h,(lo+hi)/2,min(1,s*1.05)); return '#%02x%02x%02x'%tuple(round(x*255) for x in rgb)
acc={'Indigo':indigo}
for n,b in bases.items(): acc[n]={k:match(b,v) for k,v in indigo.items()}
chk={}
for n,r in acc.items():
    chk[n]={'white on 600':round(crh('#ffffff',r['600']),2),'white on 500':round(crh('#ffffff',r['500']),2),'700 on white':round(crh(r['700'],'#ffffff'),2),'700 on subtle50':round(crh(r['700'],r['50']),2),'300 on dark group':round(crh(r['300'],'#24272f'),2),'600 focus on white':round(crh(r['600'],'#ffffff'),2),'400 focus on dark':round(crh(r['400'],'#14161a'),2)}
# status-derived tokens
fin=json.load(open('cvd-final.json'))
def adjust(hx,bgs,need,darken):
    r,g,b=hx2rgb(hx); h,l,s=colorsys.rgb_to_hls(r,g,b)
    for i in range(200):
        c='#%02x%02x%02x'%tuple(round(x*255) for x in colorsys.hls_to_rgb(h,l,s))
        if all(crh(c,bg)>=need for bg in bgs): return c
        l=max(0,l-0.005) if darken else min(1,l+0.005)
    return c
def mix(hx,bg,a): A,B=hx2rgb(hx),hx2rgb(bg); return '#%02x%02x%02x'%tuple(round((A[i]*a+B[i]*(1-a))*255) for i in range(3))
themes={}
cur={'Light':{'running':'#3349bd','needs-you':'#c07c0c','review':'#7444db','done':'#1a9564','failed':'#c33045','idle':'#747c8a'},'Dark':{'running':'#6680e0','needs-you':'#f5c062','review':'#b79bf3','done':'#6fcfa3','failed':'#f08a97','idle':'#a3aab6'}}
def derive(p,mode):
    lb=['#ffffff','#f6f7f9'] if mode=='Light' else ['#24272f','#14161a']; surf='#ffffff' if mode=='Light' else '#14161a'; dk=mode=='Light'
    t={f'status/{k}':v for k,v in p.items()}
    for tok,st in (('text/success','done'),('text/warning','needs-you'),('text/danger','failed'),('text/review','review')): t[tok]=adjust(p[st],lb,4.5,dk)
    for tok,st in (('icon/success','done'),('icon/warning','needs-you'),('icon/danger','failed')): t[tok]=p[st]
    for tok,st in (('bg/success-subtle','done'),('bg/warning-subtle','needs-you'),('bg/danger-subtle','failed'),('bg/review-subtle','review'),('bg/running-subtle','running')): t[tok]=mix(p[st],surf,0.12 if dk else 0.2)
    for i,st in enumerate(['running','needs-you','done','review','failed']): t[f'chart/series/{i+1}']=p[st]
    t['border/warning']=p['needs-you']; t['bg/danger']=adjust(p['failed'],['#ffffff'],4.5,True) if dk else p['failed']
    return t
for k,v in fin.items(): themes[k.replace('-','–')]=derive(v['palette'],k.split(' · ')[1])
# high contrast
hcL={k:adjust(v,['#ffffff','#f6f7f9'],4.5,True) for k,v in cur['Light'].items()}; hcD={k:adjust(v,['#24272f','#0d0f12'],7.0,False) for k,v in cur['Dark'].items()}
HL=derive(hcL,'Light'); HL.update({'text/secondary':'#262a32','text/tertiary':'#3d434e','border/default':'#747c8a','border/strong':'#262a32','border/input':'#3d434e','material/hairline':'#101218@0.32','icon/default':'#262a32','material/glass':'#ffffff@0.92','material/glass-thick':'#ffffff@0.96'})
HD=derive(hcD,'Dark'); HD.update({'text/secondary':'#e2e5ea','text/tertiary':'#cdd2da','border/default':'#a3aab6','border/strong':'#eef0f3','border/input':'#cdd2da','material/hairline':'#ffffff@0.36','icon/default':'#e2e5ea','bg/canvas':'#0d0f12','material/glass':'#1c1f26@0.92','material/glass-thick':'#2c303a@0.96'})
themes['High contrast · Light']=HL; themes['High contrast · Dark']=HD
hcchk={'light secondary on white':round(crh('#262a32','#ffffff'),1),'light tertiary on white':round(crh('#3d434e','#ffffff'),1),'light border on white':round(crh('#747c8a','#ffffff'),1),'dark secondary on group':round(crh('#e2e5ea','#24272f'),1),'dark tertiary on group':round(crh('#cdd2da','#24272f'),1),'dark border on canvas':round(crh('#a3aab6','#0d0f12'),1),'min status light':round(min(crh(v,'#f6f7f9') for v in hcL.values()),2),'min status dark':round(min(crh(v,'#24272f') for v in hcD.values()),2)}
textchk={k:{tok:round(min(crh(t[tok],b) for b in (['#ffffff','#f6f7f9'] if 'Light' in k else ['#24272f','#14161a'])),2) for tok in ('text/success','text/warning','text/danger','text/review')} for k,t in themes.items()}
json.dump({'accents':acc,'themes':themes,'checks':{'accent':chk,'highContrast':hcchk,'statusText':textchk,'colourVision':{k:{'minDeltaE':v['minDeltaE'],'minContrast':v['minContrast']} for k,v in fin.items()},'currentPalette':{'Light':{'prot':11.5,'deut':8.9,'trit':18.1,'norm':24.1},'Dark':{'prot':10.9,'deut':5.4,'trit':10.9,'norm':20.6}}}},open('theme-tokens.json','w'),indent=1,ensure_ascii=False)
print(json.dumps(chk)); print(hcchk); print(textchk)
print(json.dumps({'accents':acc,'themes':themes},separators=(',',':'),ensure_ascii=False))
