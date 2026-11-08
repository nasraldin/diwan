import json,re,sys
m=json.load(open('dl/manifest.json'))
def clean(s):
    s=re.sub(r'<\?xml.*?\?>','',s,flags=re.S); s=re.sub(r'<!--.*?-->','',s,flags=re.S); s=re.sub(r'<title>.*?</title>','',s,flags=re.S)
    s=re.sub(r'\sstyle="[^"]*"','',s,count=1)  # root style
    return re.sub(r'\s+',' ',s).strip()
out=[]
for b in m['brands']:
    s=clean(open('dl/'+b['file']).read()); mode='same'
    col=b.get('mono'); hx=b.get('hex')
    if b['name']=='Linear': s=s.replace('fill="#fff"','fill="#000000"',1); mode='mono'
    if b['name'] in ('Deno','Rust','Vercel'): mode='mono'
    if col:
        mode='mono'
        if 'currentColor' in s: s=s.replace('currentColor','#'+col)
        elif not re.search(r'fill=',s): s=s.replace('<svg','<svg fill="#'+col+'"',1)
    if hx and not re.search(r'fill=',s): s=s.replace('<svg','<svg fill="#'+hx+'"',1)
    dark=None
    if 'darkFile' in b: dark=clean(open('dl/'+b['darkFile']).read()); mode='file'
    if b['name']=='Next.js': mode='nextjs'
    src=b['source']; ref=b['url'].split('/')
    srcdesc = f"{src} ({b['license']})" + (f" · {b['url'].split('/')[-1]} @{b['url'].split('/')[5][:7]}" if 'raw.githubusercontent' in b['url'] else f" · {b['url']}")
    out.append(dict(name=b['name'],cat=b['category'],mode=mode,light=s,dark=dark,alias=b.get('alias'),src=srcdesc,note=b.get('note','')))
json.dump(out,open('brands.json','w'))
# batches
batches=[];cur=[];size=0
for e in out:
    sz=len(e['light'])+len(e['dark'] or '')
    if e['alias']: sz=100
    if cur and size+sz>26000: batches.append(cur);cur=[];size=0
    cur.append(e);size+=sz
batches.append(cur)
for i,bt in enumerate(batches): print(i,len(bt),sum(len(e['light']) for e in bt),[e['name'] for e in bt][:3])
json.dump(batches,open('batches.json','w'))
