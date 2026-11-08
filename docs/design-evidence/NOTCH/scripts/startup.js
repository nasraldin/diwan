const page=await figma.getNodeByIdAsync('2:147');await figma.setCurrentPageAsync(page);for(const n of [...page.children]){removed.push(n.id);n.remove();}page.name='02 · Brand startup & interaction';const bodySvg="<svg width=\"512\" height=\"512\" viewBox=\"0 0 512 512\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">
<path d=\"M68 71C68 65.6667 70.6667 63 76 63H253C360 63 443 148 443 256C443 364 360 448 253 448H79C73 448 70 445 70 439V395L146 321H268C315 321 353 286 353 244C353 202 315 166 268 166H163C151 166 145 172 145 184V303L68 380V71Z\" fill=\"url(#paint0_linear_27_14)\"/>
<path d=\"M68 371V71C68 65.6667 70.6667 63 76 63H253C360 63 443 148 443 256C433 191 363 152 258 152C193 152 145 154 118 176C91 198 73 266 68 371Z\" fill=\"url(#paint1_linear_27_14)\"/>
<path d=\"M70 395L146 321H268C323 326 383 321 437.6 302.8C417.65 387.31 343.95 448 253 448H79C73 448 70 445 70 439V395Z\" fill=\"url(#paint2_linear_27_14)\"/>


<defs>
<filter id=\"filter0_d_27_14\" x=\"179\" y=\"195\" width=\"62\" height=\"94\" filterUnits=\"userSpaceOnUse\" color-interpolation-filters=\"sRGB\">
<feFlood flood-opacity=\"0\" result=\"BackgroundImageFix\"/>
<feColorMatrix in=\"SourceAlpha\" type=\"matrix\" values=\"0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0\" result=\"hardAlpha\"/>
<feOffset/>
<feGaussianBlur stdDeviation=\"9\"/>
<feComposite in2=\"hardAlpha\" operator=\"out\"/>
<feColorMatrix type=\"matrix\" values=\"0 0 0 0 0.133 0 0 0 0 0.827 0 0 0 0 0.933 0 0 0 0.75 0\"/>
<feBlend mode=\"normal\" in2=\"BackgroundImageFix\" result=\"effect1_dropShadow_27_14\"/>
<feBlend mode=\"normal\" in=\"SourceGraphic\" in2=\"effect1_dropShadow_27_14\" result=\"shape\"/>
</filter>
<filter id=\"filter1_d_27_14\" x=\"254\" y=\"195\" width=\"62\" height=\"94\" filterUnits=\"userSpaceOnUse\" color-interpolation-filters=\"sRGB\">
<feFlood flood-opacity=\"0\" result=\"BackgroundImageFix\"/>
<feColorMatrix in=\"SourceAlpha\" type=\"matrix\" values=\"0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0\" result=\"hardAlpha\"/>
<feOffset/>
<feGaussianBlur stdDeviation=\"9\"/>
<feComposite in2=\"hardAlpha\" operator=\"out\"/>
<feColorMatrix type=\"matrix\" values=\"0 0 0 0 0.133 0 0 0 0 0.827 0 0 0 0 0.933 0 0 0 0.75 0\"/>
<feBlend mode=\"normal\" in2=\"BackgroundImageFix\" result=\"effect1_dropShadow_27_14\"/>
<feBlend mode=\"normal\" in=\"SourceGraphic\" in2=\"effect1_dropShadow_27_14\" result=\"shape\"/>
</filter>
<linearGradient id=\"paint0_linear_27_14\" x1=\"143\" y1=\"166\" x2=\"413\" y2=\"396\" gradientUnits=\"userSpaceOnUse\">
<stop stop-color=\"#4C38E3\"/>
<stop offset=\"1\" stop-color=\"#233FD0\"/>
</linearGradient>
<linearGradient id=\"paint1_linear_27_14\" x1=\"73\" y1=\"66\" x2=\"383\" y2=\"346\" gradientUnits=\"userSpaceOnUse\">
<stop stop-color=\"#B36BF5\"/>
<stop offset=\"0.4\" stop-color=\"#6A7DF6\"/>
<stop offset=\"0.65\" stop-color=\"#2FC8F0\"/>
<stop offset=\"1\" stop-color=\"#22D3EE\"/>
</linearGradient>
<linearGradient id=\"paint2_linear_27_14\" x1=\"78\" y1=\"426\" x2=\"438\" y2=\"396\" gradientUnits=\"userSpaceOnUse\">
<stop stop-color=\"#3C6EF3\"/>
<stop offset=\"0.38\" stop-color=\"#27CDF1\"/>
<stop offset=\"0.7\" stop-color=\"#3F7BF2\"/>
<stop offset=\"1\" stop-color=\"#4B47E6\"/>
</linearGradient>
<linearGradient id=\"paint3_linear_27_14\" x1=\"197\" y1=\"213\" x2=\"197\" y2=\"271\" gradientUnits=\"userSpaceOnUse\">
<stop stop-color=\"#007EC7\"/>
<stop offset=\"1\" stop-color=\"#007EC7\"/>
</linearGradient>
<linearGradient id=\"paint4_linear_27_14\" x1=\"272\" y1=\"213\" x2=\"272\" y2=\"271\" gradientUnits=\"userSpaceOnUse\">
<stop stop-color=\"#007EC7\"/>
<stop offset=\"1\" stop-color=\"#007EC7\"/>
</linearGradient>
</defs>
</svg>
";const boards=[];
const poses=[['Before',0,0,0,200,330,0],['Glow',.15,.18,0,200,330,0],['Diwan outline',.35,.35,0,200,330,0],['Eyes waking',.65,.45,.2,200,330,0],['Awake',.9,.45,1,200,330,0],['Blink',1.2,.35,.1,200,330,0],['Reopen',1.4,.35,1,200,330,0],['Compress',1.65,.25,1,130,320,0],['Rise',1.9,.15,1,80,140,.3],['Dock',2.2,.05,1,48,40,.85],['Rest',2.6,0,1,44,34,1]];
for(const dark of [true,false]){const set=[];for(let i=0;i<poses.length;i++){const[name,time,glow,eye,size,y,dock]=poses[i];const f=track(figma.createFrame());page.appendChild(f);f.name=`Brand · ${name} · ${dark?'Dark':'Light'} · MacBook`;f.x=80+(dark?0:1520);f.y=120+i*1080;device(f,dark,false);const g=box(f,'Brand glow',720-size, y-size*.25,size*2,size*1.5,[fill('accent')],size/2);g.effects=[{type:'LAYER_BLUR',radius:45,visible:true}];g.opacity=glow;
const shell=box(f,'Notch enclosure',720-(190*dock)/2,36,Math.max(1,190*dock),44,[rgb(0,0,0)],16);shell.topLeftRadius=0;shell.topRightRadius=0;shell.opacity=dock;
const body=track(figma.createNodeFromSvg(bodySvg));f.appendChild(body);body.name='Diwan · native mark';body.resize(size,size);body.x=720-size/2;body.y=y;body.opacity=i===0?0:i===1?.15:i===2?.45:1;
if(i===2)for(const v of body.findAllWithCriteria({types:['VECTOR']})){v.fills=[];v.strokes=[fill('accent')];v.strokeWeight=1;}
for(let k=0;k<2;k++){const ew=size*26/512,eh=size*58/512*Math.max(.04,eye);const e=box(f,k?'Diwan eye end':'Diwan eye start',body.x+size*(k?272:197)/512,body.y+size*242/512-eh/2,ew,eh,[rgb(0,.494,.78)],ew/2);e.opacity=eye?1:0;}
set.push({id:f.id,time,name});boards.push({id:f.id,name:f.name});}
for(let i=0;i<set.length-1;i++){const f=await figma.getNodeByIdAsync(set[i].id);f.reactions=[{trigger:{type:'AFTER_TIMEOUT',timeout:.01},actions:[{type:'NODE',navigation:'NAVIGATE',destinationId:set[i+1].id,transition:{type:'SMART_ANIMATE',duration:set[i+1].time-set[i].time-.01,easing:{type:'EASE_IN_AND_OUT'}}}]}];}
const rest=await figma.getNodeByIdAsync(set[10].id);const variants=['Hover · eyes follow pointer','Pressed · eyes acknowledge','Thinking · asymmetric blink','Answer ready · open search','Reduced motion · static mark'];let previous=rest;
for(let k=0;k<variants.length;k++){const f=track(rest.clone());page.appendChild(f);f.name=`Interaction · ${variants[k]} · ${dark?'Dark':'Light'}`;f.x=3120+(dark?0:1520);f.y=120+k*1080;f.reactions=[];const eyes=f.children.filter(n=>n.name.startsWith('Diwan eye'));for(const e of eyes){if(k===0)e.x+=1.5;if(k===1){e.resize(e.width,e.height*.45);e.y+=1.2;}if(k===2&&e.name.endsWith('end')){e.resize(e.width,e.height*.2);e.y+=1.8;}}
if(k!==4){previous.reactions=[{trigger:{type:k===0?'ON_HOVER':'ON_CLICK'},actions:[{type:'NODE',navigation:'NAVIGATE',destinationId:f.id,transition:{type:'SMART_ANIMATE',duration:.18,easing:{type:'EASE_OUT'}}}]}];previous=f;}else{const g=f.children.find(n=>n.name==='Brand glow');g.opacity=0;}
boards.push({id:f.id,name:f.name});}
const endpoint=track((await figma.getNodeByIdAsync(dark?'12:293':'12:479')).clone());page.appendChild(endpoint);endpoint.name='Search endpoint · '+(dark?'Dark':'Light');endpoint.x=3120+(dark?0:1520);endpoint.y=6600;endpoint.reactions=[];boards.push({id:endpoint.id,name:endpoint.name});previous.reactions=[{trigger:{type:'ON_CLICK'},actions:[{type:'NODE',navigation:'NAVIGATE',destinationId:endpoint.id,transition:{type:'SMART_ANIMATE',duration:.35,easing:{type:'EASE_OUT'}}}]}];}
return {pageId:page.id,boards,createdNodeIds:ids,removedNodeIds:removed};
