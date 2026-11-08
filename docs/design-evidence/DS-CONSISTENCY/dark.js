const page=await figma.getNodeByIdAsync(PID); await figma.setCurrentPageAsync(page);
await figma.loadFontAsync({family:'Geist',style:'SemiBold'}); await figma.loadFontAsync({family:'Geist',style:'Regular'});
const colorCol=await figma.variables.getVariableCollectionByIdAsync('VariableCollectionId:2:51');
const V=async id=>figma.variables.getVariableByIdAsync(id);
const canvas=await V('VariableID:2:52'), tp=await V('VariableID:2:72'), ts=await V('VariableID:2:73'), border=await V('VariableID:2:86');
const paint=v=>figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:0,g:0,b:0}},'color',v);
const NAME=page.name+' · Dark preview';
for (const n of page.children.filter(n=>n.name===NAME)) n.remove();
const skip=n=>/^(Icon|Brand|Logo)\//.test(n.name)||/^\.?Deprecated/.test(n.name)||n.name==='Icon Slot';
const roots=page.findAllWithCriteria({types:['COMPONENT_SET','COMPONENT']}).filter(c=>{ if(c.type==='COMPONENT'&&c.parent.type==='COMPONENT_SET') return false; if(skip(c)) return false; let p=c.parent; while(p&&p.type!=='PAGE'){ if(p.type==='COMPONENT'||p.type==='COMPONENT_SET'||p.type==='INSTANCE') return false; p=p.parent; } return true; });
if(!roots.length) return {page:page.name, roots:0};
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for (const r of roots){ const b=r.absoluteBoundingBox; x0=Math.min(x0,b.x); y0=Math.min(y0,b.y); x1=Math.max(x1,b.x+b.width); y1=Math.max(y1,b.y+b.height); }
let px1=-Infinity; for (const n of page.children) px1=Math.max(px1, n.x+n.width);
const PAD=120;
const fr=figma.createFrame(); fr.name=NAME; page.appendChild(fr);
fr.resize((x1-x0)+PAD*2, (y1-y0)+PAD*2+60); fr.x=px1+400; fr.y=y0-PAD-60; fr.fills=[paint(canvas)]; fr.cornerRadius=32; fr.clipsContent=false;
fr.setExplicitVariableModeForCollection(colorCol, colorCol.modes.find(m=>m.name==='Dark').modeId);
const t=figma.createText(); t.fontName={family:'Geist',style:'SemiBold'}; t.fontSize=28; t.characters='Dark preview · '+page.name; t.fills=[paint(tp)]; fr.appendChild(t); t.x=PAD; t.y=48;
const s=figma.createText(); s.fontName={family:'Geist',style:'Regular'}; s.fontSize=14; s.characters='Instances of every component on this page in the Dark colour mode, in the same positions as the masters on the left. Edit the masters, never these.'; s.fills=[paint(ts)]; fr.appendChild(s); s.x=PAD; s.y=88;
let n=0; const errs=[];
for (const r of roots) {
  const variants = r.type==='COMPONENT_SET' ? r.children : [r];
  for (const v of variants) { try { const b=v.absoluteBoundingBox; const i=v.createInstance(); fr.appendChild(i); i.x=b.x-x0+PAD; i.y=b.y-y0+PAD+60; n++; } catch(e){ errs.push(v.name.slice(0,40)+': '+String(e).slice(0,60)); } }
  if (r.type==='COMPONENT_SET') { const b=r.absoluteBoundingBox; const lab=figma.createText(); lab.fontName={family:'Geist',style:'Regular'}; lab.fontSize=12; lab.characters=r.name; lab.fills=[paint(ts)]; fr.appendChild(lab); lab.x=b.x-x0+PAD; lab.y=b.y-y0+PAD+60-20; }
}
return {page:page.name, frame:fr.id, roots:roots.length, instances:n, errs:errs.slice(0,5), size:[Math.round(fr.width),Math.round(fr.height)]};
