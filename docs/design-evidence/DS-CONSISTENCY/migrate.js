const page=await figma.getNodeByIdAsync(PID); await figma.setCurrentPageAsync(page);
const tv=await figma.variables.getVariableByIdAsync('VariableID:279:15'); const tcol=await figma.variables.getVariableCollectionByIdAsync('VariableCollectionId:279:14');
const M=JSON.parse(tv.valuesByMode[tcol.modes[0].modeId]); const keep=new Set(M.keep);
const AR=/[؀-ۿ]/, LAT=/[A-Za-z]{2,}/;
const tr=(set,t)=> AR.test(t)||!LAT.test(t) ? t : (M.bySet[set+'::'+t] ?? M.global[t] ?? (keep.has(t)? t : null));
for (const s of ['Regular','Medium','SemiBold','Bold','Light']) { await figma.loadFontAsync({family:'Readex Pro',style:s}); await figma.loadFontAsync({family:'Geist',style:s}); }
let fixed=0, checked=0; const miss=new Set(); const errs=[];
const insts=page.findAllWithCriteria({types:['INSTANCE']});
for (const i of insts) {
  const m=await i.getMainComponentAsync(); if(!m||m.remote||!/Direction=RTL/.test(m.name)||m.parent.type!=='COMPONENT_SET') continue;
  const set=m.parent; const defs=set.componentPropertyDefinitions; const props=i.componentProperties;
  for (const k of Object.keys(props)) { const base=k.split('#')[0]; if(props[k].type!=='TEXT'||base.endsWith(' AR')) continue;
    const arK=Object.keys(props).find(x=>x.split('#')[0]===base+' AR'); if(!arK) continue; checked++;
    const v=props[k].value, d=defs[k]&&defs[k].defaultValue, arV=props[arK].value, arD=defs[arK]&&defs[arK].defaultValue;
    if (v===d || arV!==arD) continue;
    const ar=tr(set.name, v); if(ar===null){ miss.add(set.name+'::'+v.slice(0,60)); continue; }
    try { for (const t of i.findAllWithCriteria({types:['TEXT']})) for (const f of t.getRangeAllFontNames(0,t.characters.length)) await figma.loadFontAsync(f); i.setProperties({[arK]:ar}); fixed++; } catch(e){ errs.push(set.name+': '+String(e).slice(0,80)); }
  }
}
return {page:page.name, instances:insts.length, checked, fixed, miss:[...miss].slice(0,40), errs:errs.slice(0,5)};
