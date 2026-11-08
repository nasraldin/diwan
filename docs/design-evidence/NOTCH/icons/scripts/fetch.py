import sys, os, json, hashlib, urllib.request, re
sys.path.insert(0, os.path.dirname(__file__)); from catalog import *
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
def get(url):
    req=urllib.request.Request(url,headers={'User-Agent':'diwan-icon-fetch'})
    return urllib.request.urlopen(req,timeout=30).read()
res={'brands':[],'glyphs':[],'errors':[]}
seen={}
def fetch(url,fn):
    if url in seen: return seen[url]
    try:
        b=get(url); s=b.decode('utf-8')
        if '<svg' not in s or re.search(r'<script|javascript:|on\w+=', s, re.I): raise Exception('invalid/unsafe svg')
        open(os.path.join(out,fn),'w').write(s); seen[url]=(fn,hashlib.sha256(b).hexdigest(),len(b)); return seen[url]
    except Exception as e:
        res['errors'].append([url,str(e)]); return None
slug=lambda n: re.sub(r'[^a-z0-9]+','-',n.lower()).strip('-')
for (name,cat,src,lic,url,extra) in BRANDS:
    r=fetch(url,slug(name)+'.svg'); e=dict(name=name,category=cat,source=src,license=lic,url=url,**extra)
    if r: e.update(file=r[0],sha256=r[1],bytes=r[2])
    if 'dark' in extra:
        r2=fetch(extra['dark'],slug(name)+'-dark.svg')
        if r2: e.update(darkFile=r2[0],darkSha256=r2[1])
    res['brands'].append(e)
for (name,n) in GLYPHS:
    r=fetch(luc(n),'glyph-'+slug(name)+'.svg'); e=dict(name=name,lucide=n,url=luc(n),license='ISC',source='lucide')
    if r: e.update(file=r[0],sha256=r[1])
    res['glyphs'].append(e)
json.dump(res,open(os.path.join(out,'manifest.json'),'w'),indent=1)
print(len(res['brands']),len(res['glyphs']),res['errors'])
