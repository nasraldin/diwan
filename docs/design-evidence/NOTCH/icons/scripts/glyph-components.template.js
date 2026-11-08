const G = __G__;
const page = await figma.getNodeByIdAsync('1:5'); await figma.setCurrentPageAsync(page);
await figma.loadFontAsync({family:'Geist',style:'Regular'});
const grid = await figma.getNodeByIdAsync('4:7');
const tmpl = await figma.getNodeByIdAsync('4:86');
const iconVar = await figma.variables.getVariableByIdAsync('VariableID:2:82');
const existing = new Set(grid.children.map(c=>c.name));
const created=[]; const skipped=[];
for (const [name, lucide, svg] of G) {
  if (existing.has('Cell · '+name)) { skipped.push(name); continue; }
  const cell = tmpl.clone(); grid.appendChild(cell); cell.name = 'Cell · '+name;
  const comp = cell.children.find(n=>n.type==='COMPONENT'); const label = cell.children.find(n=>n.type==='TEXT');
  for (const k of [...comp.children]) k.remove();
  const art = figma.createNodeFromSvg(svg); art.rescale(20/24);
  const vecs = art.findAll(n=>'strokes' in n && n.type!=='FRAME' && n.type!=='GROUP');
  for (const v of vecs) {
    const p = figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:0,g:0,b:0}}, 'color', iconVar);
    v.strokes=[p]; v.strokeWeight=1.4583332538604736; v.strokeCap='ROUND'; v.strokeJoin='ROUND'; if (v.fills && v.fills.length) v.fills=[];
  }
  const kids=[...art.children];
  for (const k of kids) { const x=k.x, y=k.y; comp.appendChild(k); k.x=x; k.y=y; }
  art.remove();
  comp.name='Icon/'+name; comp.description = name+' icon. 20×20, 1.75 stroke (Lucide '+lucide+', ISC). Swap via the Icon property on Diwan components.';
  label.characters = name;
  created.push({name, cell:cell.id, comp:comp.id, key:comp.key, vectors:vecs.length});
}
return {created, skipped, gridChildren: grid.children.length};
