const white=await figma.variables.importVariableByKeyAsync('8ff545650c8ce57b3746260bc777e77ff7c0b697');const ink=figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:1,g:1,b:1}},'color',white);
const ids=[];
const gradient={type:'GRADIENT_LINEAR',gradientTransform:[[0,1,0],[-1,0,1]],gradientStops:[{position:0,color:{r:0,g:0,b:0,a:1}},{position:.22,color:{r:0,g:0,b:0,a:1}},{position:.65,color:{r:.055,g:.059,b:.071,a:1}},{position:1,color:{r:.15,g:.16,b:.18,a:1}}]};
const page=await figma.getNodeByIdAsync(PAGE_ID);await figma.setCurrentPageAsync(page);const frames=page.children.filter(n=>n.type==='FRAME'&&n.name.includes('Light'));
function hasInstanceParent(n,root){let p=n.parent;while(p&&p!==root){if(p.type==='INSTANCE')return true;p=p.parent;}return false;}
for(const f of frames){let shell=f.children.find(n=>n.type==='COMPONENT');if(!shell)shell=f.children.find(n=>n.name==='Search notch');if(!shell)continue;shell.y=36;ids.push(shell.id);
const shape=shell.children.find(n=>n.type==='VECTOR');if(shape){shape.fills=[gradient];shape.strokes=[];ids.push(shape.id);}else{shell.fills=[gradient];ids.push(shell.id);}
for(const n of shell.findAllWithCriteria({types:['TEXT']})){if(hasInstanceParent(n,shell))continue;n.fills=[ink];ids.push(n.id);}
const icon=shell.children.find(n=>n.name==='Search icon');if(icon)for(const v of icon.findAllWithCriteria({types:['VECTOR']})){v.strokes=[ink];ids.push(v.id);}
const list=shell.children.find(n=>n.name==='Search results');if(list)for(const row of list.children){const fill=row.fills[0];if(fill?.type==='SOLID'&&!fill.boundVariables?.color){row.fills=[{type:'SOLID',color:{r:.14,g:.15,b:.17}}];ids.push(row.id);}}
const caret=shell.children.find(n=>n.name==='Input caret');if(caret){caret.fills=[ink];ids.push(caret.id);}
}
return {pageId:page.id,changedFrames:frames.length,mutatedNodeIds:ids};
