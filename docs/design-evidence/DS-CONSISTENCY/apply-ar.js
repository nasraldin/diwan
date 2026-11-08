const page=await figma.getNodeByIdAsync(PID); await figma.setCurrentPageAsync(page);
const tv=await figma.variables.getVariableByIdAsync('VariableID:279:15');
const tcol=await figma.variables.getVariableCollectionByIdAsync('VariableCollectionId:279:14');
const M=JSON.parse(tv.valuesByMode[tcol.modes[0].modeId]);
const lang=await figma.variables.getVariableCollectionByIdAsync('VariableCollectionId:13:18');
const fontVar=await figma.variables.getVariableByIdAsync('VariableID:13:19');
const AR=/[؀-ۿ]/, LAT=/[A-Za-z]{2,}/;
for (const s of ['Regular','Medium','SemiBold','Bold','Light']) { await figma.loadFontAsync({family:'Readex Pro',style:s}); await figma.loadFontAsync({family:'Geist',style:s}); }
const keep=new Set(M.keep);
const tr=(set,t)=> M.bySet[set+'::'+t] ?? M.global[t] ?? (keep.has(t)? t : null);
const st={variants:0,modeSet:0,textSet:0,propCreated:0,propRebound:0,fontBound:0,nestedDir:0}; const unmapped=new Set(); const errs=[];
for (const c of page.findAllWithCriteria({types:['COMPONENT']}).filter(c=>/Direction=RTL/.test(c.name))) {
 try {
  st.variants++;
  const set=c.parent.type==='COMPONENT_SET'?c.parent:null; const setName=set?set.name:c.name;
  for (const t of c.findAllWithCriteria({types:['TEXT']})) for (const f of t.getRangeAllFontNames(0,t.characters.length)) await figma.loadFontAsync(f);
  if (c.explicitVariableModes[lang.id]!=='13:3') { c.setExplicitVariableModeForCollection(lang,'13:3'); st.modeSet++; }
  for (const inst of c.findAllWithCriteria({types:['INSTANCE']})) { const pr=inst.componentProperties; const dk=Object.keys(pr).find(k=>k.split('#')[0]==='Direction'&&pr[k].type==='VARIANT'); if(dk&&pr[dk].value==='LTR'){ try{inst.setProperties({[dk]:'RTL'}); st.nestedDir++;}catch(e){errs.push('dir '+setName+': '+String(e).slice(0,60));} } }
  for (const t of c.findAllWithCriteria({types:['TEXT']})) {
    let p=t.parent, inInst=false; while(p&&p!==c){ if(p.type==='INSTANCE'){inInst=true;break;} p=p.parent; }
    for (const f of t.getRangeAllFontNames(0,t.characters.length)) await figma.loadFontAsync(f);
    if (!inInst && t.fontName!==figma.mixed && t.fontName.family==='Geist' && !(t.boundVariables&&t.boundVariables.fontFamily)) { try{ t.setBoundVariable('fontFamily',fontVar); st.fontBound++; }catch(e){ errs.push('font '+setName+': '+String(e).slice(0,60)); } }
    const s=t.characters; if(!LAT.test(s)||AR.test(s)) continue;
    const ar=tr(setName,s); if(ar===null){ unmapped.add(setName+'::'+s.slice(0,80)); continue; } if(ar===s) continue;
    const ref=!inInst&&t.componentPropertyReferences&&t.componentPropertyReferences.characters;
    if (ref&&set) { const arName=ref.split('#')[0]+' AR'; let key=Object.keys(set.componentPropertyDefinitions).find(k=>k.split('#')[0]===arName); if(!key){ key=set.addComponentProperty(arName,'TEXT',ar); st.propCreated++; } t.componentPropertyReferences=Object.assign({},t.componentPropertyReferences,{characters:key}); st.propRebound++; }
    else { t.characters=ar; st.textSet++; }
  }
 } catch(e) { errs.push(c.name.slice(0,50)+': '+String(e).slice(0,120)); }
}
return {page:page.name, st, unmapped:[...unmapped], errs:errs.slice(0,15)};
