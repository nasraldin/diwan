const B = __B__;
const GRIDS = {"AI providers & agents":"256:21","Code hosts":"256:24","Editors, terminals & shells":"256:27","Platform, CI & quality":"256:30","Languages & frameworks":"256:33","Collaboration":"256:36"};
const page = await figma.getNodeByIdAsync('1:5'); await figma.setCurrentPageAsync(page);
await figma.loadFontAsync({family:'Geist',style:'Regular'});
const ts = await figma.variables.getVariableByIdAsync('VariableID:2:73');
const tpaint = figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:0,g:0,b:0}},'color',ts);
const root = await figma.getNodeByIdAsync('256:14');
const existing = new Map(root.findAllWithCriteria({types:['COMPONENT_SET']}).map(s=>[s.name,s]));
const WHITE={type:'SOLID',color:{r:1,g:1,b:1}};
function scaleKids(n){ if('children' in n) for(const k of n.children){ if('constraints' in k) k.constraints={horizontal:'SCALE',vertical:'SCALE'}; } }
function makeArt(svg){ const a=figma.createNodeFromSvg(svg); const s=20/Math.max(a.width,a.height); a.rescale(s); a.name='Artwork'; a.fills=[]; a.clipsContent=false; scaleKids(a); return a; }
function place(comp, art){ comp.appendChild(art); art.x=(20-art.width)/2; art.y=(20-art.height)/2; art.constraints={horizontal:'SCALE',vertical:'SCALE'}; }
function recolorWhite(node){ for(const n of node.findAll(x=>'fills' in x && Array.isArray(x.fills))){ if(n.type==='FRAME' && n.name==='Artwork') continue; const f=n.fills.map(p=>p.type==='SOLID'?Object.assign({},p,{color:{r:1,g:1,b:1}}):p); n.fills=f; } }
function nextDark(node){ for(const n of node.findAll(x=>'fills' in x && Array.isArray(x.fills))){ if(n.name==='Artwork') continue; n.fills=n.fills.map(p=>{ if(p.type==='SOLID') return Object.assign({},p,{color:{r:1,g:1,b:1}}); if(p.type.startsWith('GRADIENT')) return Object.assign({},p,{gradientStops:p.gradientStops.map(s=>Object.assign({},s,{color:{r:0,g:0,b:0,a:s.color.a}}))}); return p; }); } }
const created=[], skipped=[];
for (const b of B) {
  const setName='Brand/'+b.name;
  if (existing.has(setName)) { skipped.push(b.name); continue; }
  const L=figma.createComponent(); L.resize(20,20); L.fills=[]; L.clipsContent=false;
  let D;
  if (b.alias) {
    const base = existing.get('Brand/'+b.alias);
    const bl = base.children.find(c=>c.name==='Appearance=Light'), bd = base.children.find(c=>c.name==='Appearance=Dark');
    const il=bl.createInstance(); L.appendChild(il); il.x=0; il.y=0; il.constraints={horizontal:'SCALE',vertical:'SCALE'};
    D=figma.createComponent(); D.resize(20,20); D.fills=[]; D.clipsContent=false;
    const id=bd.createInstance(); D.appendChild(id); id.x=0; id.y=0; id.constraints={horizontal:'SCALE',vertical:'SCALE'};
  } else {
    place(L, makeArt(b.light));
    if (b.mode==='file') { D=figma.createComponent(); D.resize(20,20); D.fills=[]; D.clipsContent=false; place(D, makeArt(b.dark)); }
    else { D=L.clone(); if (b.mode==='mono') recolorWhite(D); if (b.mode==='nextjs') nextDark(D); }
  }
  L.name='Appearance=Light'; D.name='Appearance=Dark';
  const cell = figma.createAutoLayout('VERTICAL',{name:'Cell · '+b.name, itemSpacing:10});
  cell.paddingTop=16; cell.paddingBottom=12; cell.counterAxisAlignItems='CENTER'; cell.fills=[];
  await figma.getNodeByIdAsync(GRIDS[b.cat]).then(g=>g.appendChild(cell));
  cell.counterAxisSizingMode='FIXED'; cell.resize(120, cell.height);
  const sw = figma.createFrame(); sw.name='Swatch'; sw.resize(88,44); sw.fills=[]; sw.cornerRadius=10; sw.clipsContent=true; cell.appendChild(sw);
  const rl=figma.createRectangle(); rl.name='On light'; rl.resize(44,44); rl.fills=[WHITE]; rl.strokes=[{type:'SOLID',color:{r:0.89,g:0.9,b:0.92}}]; rl.strokeAlign='INSIDE'; sw.appendChild(rl);
  const rd=figma.createRectangle(); rd.name='On dark'; rd.resize(44,44); rd.x=44; rd.fills=[{type:'SOLID',color:{r:0,g:0,b:0}}]; sw.appendChild(rd);
  const set = figma.combineAsVariants([L,D], sw);
  set.name=setName; set.fills=[]; set.strokes=[]; set.x=0; set.y=0; set.resize(88,44);
  L.x=12; L.y=12; D.x=56; D.y=12;
  set.description = b.name+' brand mark'+(b.alias?' (uses the '+b.alias+' mark)':'')+'. Source: '+b.src+'.'+(b.note?' '+b.note:'')+' Appearance=Light on light surfaces, Dark on dark surfaces and the notch. Keep original colours; never tint, mirror or overprint.';
  const t=figma.createText(); t.fontName={family:'Geist',style:'Regular'}; t.fontSize=12; t.lineHeight={unit:'PIXELS',value:16}; t.characters=b.name; t.fills=[tpaint]; cell.appendChild(t);
  existing.set(setName,set);
  created.push({name:b.name, set:set.id, key:set.key, light:L.id, lightKey:L.key, dark:D.id, darkKey:D.key});
}
return {created, skipped};
