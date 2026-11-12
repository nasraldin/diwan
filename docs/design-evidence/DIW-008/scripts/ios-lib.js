// ===== iOS builder lib (DIW-008) =====
// Built and run through the official Figma MCP (Plugin API) in the iOS & iPadOS file (QdwuJKU1XuAwM1mKcXFUMS).
// While building, this function's source is stored on the file root as shared plugin data ('diwan', 'ios-lib')
// and each row script loads it with:
//   const L = await (new Function('return (' + figma.root.getSharedPluginData('diwan','ios-lib') + ')'))()();
// Text is cloned from styled samples (shared plugin data 'ios-style-samples', a hidden frame on the Archive page)
// because importStyleByKeyAsync started failing for text styles mid-session (see README › Pitfalls).
// iPhone 16 Pro 402 × 874. Rows: label at ROW_Y(i), frames at +60; columns EN·Light, EN·Dark, AR·Light, AR·Dark.
// Component, icon and variable keys are the published Diwan — Design System keys.
async function LIB(){
const KEY = { Check:'b65621e0bc257e1edaf0614b8aee925e11c8765e', SetupProg:'a0204316b688008ba7aaf25e50707330ef914249', Help:'906b270a24eb3fa2a3b2d0e2ef39f23e799437cf', Step:'78fb482cd266abcf47b75133269f348ec97d8ead', FieldStatus:'f1d29695f68958439a3ef470893d789ddf256816', Pw:'481812fe3cf9717284eaef9ccebe538a34b825b0', Token:'268c3d0397471b6c46111d1273b258ddabddcd05', Textarea:'5524109bb9b0668860d87e8cf2c7bd6058006361', Chip:'f4d8f92ff3f0101b0c9240a9ebddc5d742496127', Attach:'b869c998d073e7f73a2eadd4e6c02fa8b22f596e', CWC:'66556a9c3ea90c620ecb5fd682592483e11a90d2', Pill:'3c347067b3aec5d0ef4d5fdb814832a1ffb315de', Library:'78c1d05fdbe0323cc9d34d25a8c17969c300ee0f', Budget:'c0c385f0891ba3d467b95657f57ffc0697c4ad93', Delivery:'b2a136faeb557e72352f58f359e43c44fda66a09', Channel:'82ba2e35c6d476f7682337d889aa6342a3f218c9', Thread:'77676ee40502d5b00a5b8d6b797e0bf8bece296e', Panel:'ef2d13ad16f8c2ae8240c6f3afd03fb93d3ae327', Autonomy:'eed56bbdecb209b948234ab003dd4508a3028bd6', Push:'96d74f3182775be840b61ab909ab6e2253914d6b', Live:'cfa7c245c15ce4ff3587561da3ce21c57ff675b1', Island:'d39fe8e4154ede6eac2823d207b32d99bc4ccd94', Widget:'6bc31562bd05869e44a3d4100b3d58a2dfe09d80', ColHead:'ff882b1f40794513f57ce7fab3174d585462e9fa', Review:'4caf3697e04bc84e6b3554338836cd2332b72ae9', ProposedTask:'beabe6f566d058addd140151acf11de08592a78d', RuleRow:'8c251bac63733c4ce512f0125c98426bfe34a7c3', Scope:'071e4a9fb6e7b9cf46293421e7505e8a1ac0fed9', Health:'4e121b9a7095ee0e9e0b3f946174b828fae8f7e4', ProjectCard:'5e46915819e842aa7a1f74256bb969f509ce4640', AppIcon:'b44211b8048413231e5d42b64d6bf7657157f21b', Symbol:'d31244af136524b02243c77a60f6f5eef6d96f6d', Radio:'932e03a53f94c4e6462fafe403419e91a683abc3', Select:'c2176360352cf75eeb10db33d6f20c8cd83bb623', Secret:'0905be5a65ec6a09cea8ee35dc087806e7526c6c', TabBar:'add5674f28733b7f0c2492ffc49657466c098179', Nav:'5a5e9281dccb755f3b30396df81d439c7db29dda', Sheet:'70889f86f422d0a8c2c26332ba49e9a640d78285', Swipe:'a78c5552d0e586a630a3a8e26841f6396269f641', Approval:'f23043d900b2cbaf0771f5049d3dd110057a0260', Question:'c10ee07b40bacc97e6461cbbfb490a6363b7cdc1', TaskC:'a7274d91623fe1ca58c5b35d80cce06bb6b81c6c', Run:'64a63584d42b7e2b7841218868633f18d14974d0', Agent:'92c6b888e3d1479a067f71e004bb8b51c330b2e0', Meter:'324fa77ff2958222f9eb8969177fb91ffc568022', Banner:'e3ad5b736a2f5c47aa740add720328dcaa823e57', Empty:'08c6524d61c29b2c909b8ec11b78ab16d487e10a', SecHead:'a1c801be9e48252d4775c4e032a2a3d7bdb05379', Status:'a668de1024f1c9c8656bdd5623f0bec0a9f58901', Count:'e82c4405aa863198fd53f7ff418683a94e3137fd', Button:'b66703f515f7c25cbfa4a536e03f43e850622470', Capsule:'f0f13dddd1a08acd6aece9ce1704bd7df274ad70', Glass:'1c69679375adf03094693d14bfe43c3731510c4a', Field:'e19a252670cd06df8c91a4c70e9adfa8df36405d', Seg2:'7c05e9e7100e90b0f4e0557b9d6446e603ab1c3a', Seg3:'5d2e8b691cf8cecc005c70b4777ea00dc0787d79', QR:'571558ee5578bdda8aad273ea8506324cabc0e49', Lockup:'0a7ffa2fbf0a8b38494041fcfb386956a5ed882e', Toast:'d5b7075172ce4743576ba2187210b313d2d677a0', Notif:'2721fb0555e1e814ff0fdbe33b3a1a515e74e933', DAvatar:'8eefaca63fa630c24d0dd5bbf62efe65a7b21627', Chat:'e378a7d63d7b59f9cb1784d6a796d23cfc277468', Confirm:'ad9c35f9a7e31eec5e9e0df53991d74c44e5ca8d', Source:'b7e5774908a599cc4202c47ee9840688698e116e', Composer:'d2ac1b6d071a50bdc6fb9f4d67edc1ae19947eb6', Suggest:'9e41400e9a503b68558a877cb5f8dff879ef87b7', Timeline:'c00d550c63ddbe9fb0f852783f9c4d06310f3529', Criteria:'d850905be27c5eb45435e4e72af2c63f98e47e3f', Ring:'03b923f454450925f454c2944487412266195b50', KV:'8a3800e8b8b471498456db310f864d97ce296b19', Dialog:'98f42a7b9971e94cc4ad8f0707a228da63330fcb', Device:'4a18ec8254fb9d2cf6396b8f36efb27321db468c', Disclosure:'3baa909b3a5b745e9befe24449f1a59701c2af7e', SRow:'9606219bc52d7d18b397ebf0a7f50c181a99280e', Error:'675dca62bfbffbffa21d62786332c662de12d3ec', Skeleton:'75843729c7315f759c9aceac381fc54dad5a7c5f', AnsweredBy:'827596eece68f98a741d9090ba9ff65e901e83bb', Tag:'e271f980753add5b33b0cf59ea9afb90617ba58f', Progress:'9cf1d61644b9884de5a380e9e9dbe277e9cfbde3', Alert:'8893522dabeb42c7ad75cb35bd137714040aae71', Tab:'c1596118fa0575cc9d4505ec2b9b94d7e11078ab', Recovery:'c9da1f5f719b9138161bb79843cb9d51dff514bf', Menu:'d3656ed191e818e96a417b1650c2d78cd94c11e5', MenuItem:'9d9aa032df9e8458af73d9a41a4ec26e920ecd5d', TaskCard:'a11d2267d9623fd7257099d0500c51ffa9280f93', Checkbox:'ca931223dfa0be68afbcb74b13ba26ac07cb7fe5', Toggle:'3b6ff2a6a2a7886fe82a0c78dd3a193ae8a23406', DiffFile:'9f82322408089109a94dfdf9d40ab94d642a4191', DiffLine:'18b2b7fe92b8347d6cbd56caf66216bc84f9409a', Evidence:'340d3d1d5dd6540499a1054c85d10bee3648e675', Policy:'6f899250f79cc898483015a4181a86f23560100f', Criterion:'6a9337a7467732337eaadf3ca6be738cde4c0b61', Avatar:'f78ed73b3812eb149f3dc3298faffc87473ec9e9', Option:'8d9a39ae9799ce709f2ed371c2b179982d4c89ee' };
const IK = { Home:'887c20a05be59eb1f9835a1fa86b46c6ac5cd71f', Inbox:'301169bcd9a705afbb967df4ff245d3681275ec7', Search:'13471101d7cf75ae58855fbb9f2a178299ec9500', Plus:'68812e5d9131616ec7eed5434e859c2c5964b654', Check:'53bbdeed87fdc0e5190faf0710e45afdf4721d6a', Close:'2dd81a44aed2c6d999b11c5514ddfbd6a6372004', ChevronRight:'9f6a0ae78a25dd8aa615f9d8977d8a501b7b3425', ChevronLeft:'7246156b1ef42b6d5402d2973256c6876070f8f8', ChevronDown:'b3a541a9dda4ef51d9e7cf68e11f00ff46873910', Pause:'0820455e549c9a97ce88a2bd67629dfdd2271ad7', Play:'5b3afcf912e2e4a9bce274f3e31519991cd948ab', Stop:'6565f4daee8cb34951b8f9f509f564ccf5b4d871', Retry:'1a17deebd15337df2a341f985245133b25d022df', Sparkle:'da004e22bde17f52cfdde81cff36fbe74e1e106f', Shield:'48fdc198c934f3185f4991f5a8c0ec5146b4ac24', Lock:'1133c7dd3b1d3a36e051c3ad34bf3ab8d50daca5', Clock:'a70efe28c6dfd262e02647422944a7a529f1f0f3', Alert:'dc6b3b5857fda4a59581b6d68aa19098b342af1f', Question:'dc3ad76f637277b44ef5dbeed41be176b1265820', More:'299ae1956942770aeccba7c6eb5557a46c20fb78', Send:'f7b7333bb5d2ab9180ffb69e9ed99d9ba838ae37', SendRTL:'49279971301e8db75e5cb49f30d2d4c9364cd670', Moon:'f00d40f8f84274acfa8fcd35047471385b1b3c79', Eye:'247cb0854a8a1d83e354533c0be98e8ccd2fca73', Server:'c9021e1bfd4c4d0ee9f2b55b409ec4305e080296', Laptop:'7d3af106ac96aa768449eaade935912d10173212', Key:'c54ef538a7e8d00a2fb1a290692df4e4ec205a06', Fingerprint:'10194edd9993bf19751d93caa3798521d011a953', Globe:'1b6ec44b824e2a112091314a7989f64eae871b40', Mic:'a570b603920acbe7c91c5ba2fae3b6f29dd5e7ba', Bell:'1b2d88fd9dc9f3fd3d11cf73b9140de3401e2ce5', Offline:'96103d395bba42e061e6889439350d410511e5b4', Merge:'f22685b98c527092f1d4fff3b4a5614f3e0db106', Diff:'22c0cc518a5eb7e1cbe1ab3f492a528b5f18e531', Arrow:'618697e46d5b45b959092d575bc05860382235d4', ArrowL:'882a9771132a71cfd5bb3316fad09ef500b1e5be', Copy:'3e2a9ef8738bf469de3dda6eceb93bcdfe4ef364', Download:'3aefeac9dbab1f5f04e121fbcf782fcf50703bbe', Hand:'05ee1923abb8840de70c467a553e8d26f31b5430', Settings:'2549ce02b8b54ba5ab8afc144a89a66a4e538f57', User:'f3f0e3315ca77b4eb480d6f2058ebe580b8ceea0', List:'b8adc13071532ec753da937769313374c2a364ce', Paperclip:'4d95d47d94899fa37d77604c1d5f8079a4afbdf6', Agent:'b97d7fc82ceffad0d0a742ed5b52b65fa35c43f2', Zap:'c5be754763c7042238956291fce5bf444757960a', Ban:'8e2bf923e96dbaf21af4b988fbea6e234e40627c', Folder:'8b3569ab911328eed0a259fca186f093ca95832d', Terminal:'4fdac840e754a2ab65b5c1bee2f390d9050eee64', Board:'f6f8c8231d1fce7b0c3713edbd345d0ce16a725c', Usage:'2859cc56b2934cca79252b1829e30e7dd1ad3615', Message:'f0c597b6724756589d3ce620fdc3d17438903f93' };
const VK = { canvas:'dcdca0f0f970d030247506ad315aebd4cfe20c84', tp:'ab695e92e633805147c7c139258a4d6424c32d91', ts:'f865378f301c89bd203358aaa47f591b80e4ab18', tt:'995819353eb1ecfc2e75fffd88e5dcd383d60f7e', ta:'1e703552d80f36afdc8e911e8924ef2a649d2b62', td:'18b6f21366df525fdd44ac8d7e9054c7f4a41030', tsu:'3dae84bc85de71a42c1a44fded316438e88b06dc', tw:'fb23618829bf725a57c06f3ce1e538a4ec7c1659', group:'e7aea2a37944ff166402c77b2ecc7ca30eeb95fb', hair:'70a3ecd7fce22f061c8f341141c17bd139a0aa36', sel:'90846790325b78750a9c11e5e72c5242622f44b3', glass:'fbef2e31d6a2fee8bae7288a4272ee70641955d1', edge:'d787aed8a08e4bd21d87e06b8b57978a199ba7f7', surface:'e8c0075f41757b3d1dad0ab187c280e0c31416c3', muted:'cc03919077794513cf378948058c52c920c72970', subtle:'e062bb6c034a9926ea43c9c1edf5e84738f4446e', accSub:'6d3f6215a46e745cf363237f42bdc8f89c708571', warnSub:'728b62c7fcf3f835625f3e67df502addcdfac7f4', dangSub:'3f66f304dda9b21b1ad0879cff2652855687a4b3', succSub:'c89ef09ffb72d4f5ad3b86e7a892fab619893ef3', input:'b4c57ab43d9e0c19fa522e8340b0853245fca91f', focus:'6383b84db0bb5d59cb3293a26cc1f12bd1a04878', border:'d8da0d3ecaa397151e433c798dab45b1a4c82f5c', icon:'962c37821ae9676d790814180a779e250a54a4fb', iconAcc:'759ad103d84c2b5d654ebdbf446d07d5faffafce', accent:'180c3eaab6e032ad748efec82ce296923d06e253', inverse:'9ba4a92b36a29216e1f0024d2f4ffea9cd775a2d' };
// Style names used by the scripts → library iOS text styles (Title/L and Title/M only label the canvas)
const SK = { 'Title/L':'98e7844a343db4504813dc3a16a647ebfe25652e', 'Title/M':'ca723c51f186cdcb5d4ac90a7c08545c77adeb61', 'Large':'e9a4eebee36ae05c492db993a41e578f0879886c', 'Title 2':'492f560f6ce9ea87996d3b53b4a2d99bf736a547', 'Body/M':'a45937505c80d44dd893c62a55b693255143e27d', 'Body/M Strong':'2698e1faf942f224bfa8c01ec86642cd6673f4dc', 'Callout':'50f719383731a11fb355963d7a2c88e9584c2b3e', 'Body/S':'5a86cf30d9fe485043093982d671faea2231e4ae', 'Body/S Strong':'acfbcb7934482be7330a7f0a3a74748a998b4a76', 'Footnote':'9e60cc278d7fb784fe1c75003562a75de4dfd777', 'Caption':'1498ea173de8ff9e67a598556432646b4a5f3648', 'Caption Strong':'5e3c488c23721b9ad0288004b88578c8922b2146', 'Overline':'85bdfffb025adf2d63241893fa62e7a1261915cb', 'Mono/M':'06118bd9f6e2200b5f71a42d4add0a718661c9f3', 'Mono/S':'d8f1ca3befc9b7305d9ebb0506bbe14014181997' };
const COLS = [['en','Light',80],['en','Dark',602],['ar','Light',1124],['ar','Dark',1646]];
const W = 402, HH = 874, RLM = '‏';
await Promise.all([...['Regular','Medium','SemiBold','Bold'].map(s=>figma.loadFontAsync({family:'Geist',style:s})), ...['Regular','Medium','SemiBold','Bold'].map(s=>figma.loadFontAsync({family:'Readex Pro',style:s})), ...['Regular','Medium'].map(s=>figma.loadFontAsync({family:'Geist Mono',style:s}))]);
const V = {}, S = {}, SETS = {}, DEFS = {}, ICON = {};
await Promise.all(Object.entries(VK).map(async ([k,key]) => { V[k] = await figma.variables.importVariableByKeyAsync(key); }));
async function imp(key) { for (let i = 0; i < 4; i++) { try { return await figma.importStyleByKeyAsync(key); } catch (e) { await new Promise(r => setTimeout(r, 400 * (i + 1))); } } return null; }
const SID = JSON.parse(figma.root.getSharedPluginData('diwan','ios-styles') || '{}');
async function st(name) { if (!S[name] && SID[SK[name]]) S[name] = await figma.getStyleByIdAsync(SID[SK[name]]); if (!S[name]) S[name] = await imp(SK[name]); if (S[name] && !SID[SK[name]]) { SID[SK[name]] = S[name].id; figma.root.setSharedPluginData('diwan','ios-styles', JSON.stringify(SID)); } if (!S[name]) throw new Error('style ' + name + ' could not be imported'); return S[name]; }
const COLOR = await figma.variables.getVariableCollectionByIdAsync(V.canvas.variableCollectionId);
const LANG = await figma.variables.getVariableCollectionByIdAsync((await figma.variables.importVariableByKeyAsync('4001ed7f6f611f9ab73a4e01b4b0d33072ec6ecc')).variableCollectionId);
async function set(name) { if (!SETS[name]) { SETS[name] = await figma.importComponentSetByKeyAsync(KEY[name]); DEFS[name] = SETS[name].componentPropertyDefinitions; } return SETS[name]; }
async function ic(name) { if (!ICON[name]) ICON[name] = await figma.importComponentByKeyAsync(IK[name]); return ICON[name]; }
let AR = false, TH = 'Light';
const tx = (en, ar) => (AR ? ar : en);
const created = [];
function paint(v, o) { const p = figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:0,g:0,b:0}}, 'color', V[v]); return o == null ? p : {...p, opacity:o}; }
const SAMPLES = JSON.parse(figma.root.getSharedPluginData('diwan','ios-style-samples') || '{}');
// Arabic frames get Readex Pro from the Language mode (the styles bind font/sans), so there is no font override there.
async function T(chars, style='Body/S', color='tp', o={}) {
  let t; if (SAMPLES[style]) { const s0 = await figma.getNodeByIdAsync(SAMPLES[style]); t = s0.clone(); t.visible = true; } else { t = figma.createText(); await t.setTextStyleIdAsync((await st(style)).id); }
  for (const s of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(s.fontName);
  t.textAutoResize = 'WIDTH_AND_HEIGHT'; t.textTruncation = 'DISABLED';
  const mono = style.startsWith('Mono') || o.mono;
  if (o.mono && !style.startsWith('Mono')) t.fontName = {family:'Geist Mono', style:'Regular'};
  else if (!AR && /[؀-ۿ]/.test(chars) && !mono) { const st0 = t.fontName.style; t.fontName = {family:'Readex Pro', style: st0 === 'Regular' ? 'Regular' : (st0 === 'Bold' ? 'Bold' : (st0 === 'SemiBold' ? 'SemiBold' : 'Medium'))}; }
  t.characters = chars; t.fills = [paint(color)];
  const rtl = o.dir === 'rtl' || (o.dir !== 'ltr' && AR && !mono);
  t.textAlignHorizontal = o.align || (rtl ? 'RIGHT' : 'LEFT');
  t.name = o.name || chars.slice(0, 40); return t;
}
function pad(f, p) { const [t,r,b,l] = typeof p === 'number' ? [p,p,p,p] : p.length === 2 ? [p[0],p[1],p[0],p[1]] : p; f.paddingTop = t; f.paddingBottom = b; if (AR) { f.paddingLeft = r; f.paddingRight = l; } else { f.paddingLeft = l; f.paddingRight = r; } }
function H(kids, o={}) { const f = figma.createAutoLayout('HORIZONTAL', {name:o.name||'Row', itemSpacing:o.gap ?? 8}); f.fills = []; const k = kids.filter(Boolean); for (const c of (AR && !o.noflip ? k.reverse() : k)) f.appendChild(c); f.counterAxisAlignItems = o.align || 'CENTER'; if (o.justify) f.primaryAxisAlignItems = o.justify; if (o.pad != null) pad(f, o.pad); return f; }
function Vt(kids, o={}) { const f = figma.createAutoLayout('VERTICAL', {name:o.name||'Column', itemSpacing:o.gap ?? 8}); f.fills = []; for (const c of kids.filter(Boolean)) f.appendChild(c); f.counterAxisAlignItems = o.align || (AR ? 'MAX' : 'MIN'); if (o.pad != null) pad(f, o.pad); return f; }
function fw(n) { n.layoutSizingHorizontal = 'FILL'; if (n.type === 'TEXT') n.textAutoResize = 'HEIGHT'; return n; }
function fwAll(p) { for (const c of p.children) fw(c); return p; }
function surface(f, o={}) { f.fills = [paint(o.fill || 'group')]; f.strokes = [paint(o.stroke || 'hair')]; f.strokeWeight = 1; f.strokeAlign = 'INSIDE'; f.cornerRadius = o.radius ?? 16; return f; }
function divider() { const r = figma.createRectangle(); r.name = 'Divider'; r.resize(100, 1); r.fills = [paint('hair')]; return r; }
function card(rows, o={}) { const k = []; rows.filter(Boolean).forEach((r,i) => { if (i && !o.noDiv) k.push(divider()); k.push(r); }); const c = Vt(k, {name:o.name||'Group', gap:o.gap ?? 0, pad:o.pad ?? [0,16]}); surface(c, o); fwAll(c); return c; }
// props: value or [en, ar]. "X AR" is filled from the pair when the component has it.
async function I(name, variant={}, props={}) {
  const st = await set(name), defs = DEFS[name], want = {...variant};
  if (defs.Direction && !want.Direction) want.Direction = AR ? 'RTL' : 'LTR';
  const comp = st.children.find(c => Object.entries(want).every(([k,v]) => c.variantProperties[k] === v)) || st.children.find(c => Object.entries(variant).every(([k,v]) => c.variantProperties[k] === v)) || st.defaultVariant;
  const inst = comp.createInstance(), p = {};
  const full = k => Object.keys(defs).find(d => d.split('#')[0] === k);
  for (const [k,v] of Object.entries(props)) {
    const f = full(k); if (!f) throw new Error(`${name} has no property ${k}`);
    if (defs[f].type === 'INSTANCE_SWAP') { p[f] = (await ic(v)).id; continue; }
    if (Array.isArray(v)) { const fa = full(k + ' AR'); if (fa) { p[f] = v[0]; p[fa] = v[1]; } else p[f] = AR ? v[1] : v[0]; }
    else p[f] = v;
  }
  if (Object.keys(p).length) inst.setProperties(p);
  return inst;
}
async function icon(name, size=16, color) { const i = (await ic(name)).createInstance(); i.resize(size, size); if (color) for (const v of i.findAll(n => 'strokes' in n && n.strokes.length)) v.strokes = [paint(color)]; return i; }
async function btn(label, variant='Secondary', size='MD', iconName) { const p = {Label: label, 'Show icon': !!iconName}; if (iconName) p.Icon = iconName; return I('Button', {Variant:variant, Size:size, State:'Default'}, p); }
async function cap(label, variant='Prominent', size='LG', o={}) { const p = {Label: label, 'Label AR': label, 'Loading label': label, 'Loading label AR': label, 'Show key': false, 'Show icon': !!o.icon}; if (o.icon) p.Icon = o.icon; return I('Capsule', {Variant:variant, Size:size, State:o.state||'Default'}, p); }
async function glassBtn(name, size='MD') { return I('Glass', {Size:size, State:'Default'}, {Icon:name}); }
async function secHead(label, action) { return action ? I('SecHead', {}, {Label:label, Action:action, 'Show action':true}) : I('SecHead', {}, {Label:label, 'Show action':false}); }
async function tag(label, tone='Neutral') { return I('Tag', {Tone:tone}, {Label:label}); }
async function page(name, after) { let p = figma.root.children.find(x => x.name === name); if (!p) { p = figma.createPage(); p.name = name; if (after) { const i = figma.root.children.findIndex(x => x.name === after); figma.root.insertChild(i + 1, p); } } await figma.setCurrentPageAsync(p); return p; }
async function section(name, title, sub) {
  let s = figma.currentPage.children.find(n => n.type === 'SECTION' && n.name === name);
  if (!s) {
    const others = figma.currentPage.children; const y = others.length ? Math.max(...others.map(n => n.y + n.height)) + 400 : 0;
    s = figma.createSection(); s.name = name; s.x = 0; s.y = y; s.resizeWithoutConstraints(2128, 300);
    AR = false; const t = await T(title, 'Title/L'); s.appendChild(t); t.x = 80; t.y = 80;
    const d = await T(sub, 'Body/S', 'ts'); s.appendChild(d); d.x = 80; d.y = 120; d.resize(1900, d.height); d.textAutoResize = 'HEIGHT';
    for (const [l, th, x] of COLS) { const c = await T(`${l === 'en' ? 'EN' : 'AR'} · ${th}`, 'Caption Strong', 'tt'); s.appendChild(c); c.x = x; c.y = 200; }
  }
  return s;
}
const ROW_Y = i => 290 + i * 1120;
async function rowLabel(s, i, label) { AR = false; const y = ROW_Y(i); const old = s.findChild(n => n.name === `Row ${i}`); if (old) old.remove(); const t = await T(label, 'Title/M'); t.name = `Row ${i}`; s.appendChild(t); t.x = 80; t.y = y; const need = y + 60 + HH + 160; if (s.height < need) s.resizeWithoutConstraints(s.width, need); created.push(t.id); }
// One iPhone frame with background, status bar and Color/Language modes. Re-running replaces the frame of the same name.
async function phone(s, i, col, name, o={}) {
  const [lang, th, x] = col; AR = lang === 'ar'; TH = th;
  const fname = `${name} · ${AR ? 'AR' : 'EN'} · ${th}`;
  const old = s.findChild(n => n.name === fname); if (old) old.remove();
  const f = figma.createFrame(); s.appendChild(f); f.name = fname; f.resize(W, HH); f.x = x; f.y = ROW_Y(i) + 60; f.cornerRadius = 48; f.clipsContent = true;
  f.setExplicitVariableModeForCollection(COLOR, COLOR.modes.find(m => m.name === th).modeId);
  f.setExplicitVariableModeForCollection(LANG, LANG.modes.find(m => (AR ? /عرب|Arab/ : /English/).test(m.name)).modeId);
  f.fills = [paint('canvas')];
  if (!o.plain) for (const [n, c, ex, ey, ew, eh] of [['Violet',{r:.702,g:.42,b:.961},-120,-140,360,320],['Blue',{r:.294,g:.278,b:.902},220,-120,300,280],['Cyan',{r:.133,g:.827,b:.933},-140,560,340,320]]) { const e = figma.createEllipse(); f.appendChild(e); e.name = `Aurora · ${n}`; e.resize(ew, eh); e.x = AR ? W - ex - ew : ex; e.y = ey; e.fills = [{type:'SOLID', color:c}]; e.opacity = 0.3; e.effects = [{type:'LAYER_BLUR', radius:110, visible:true}]; }
  await statusBar(f, o.dark);
  created.push(f.id); return f;
}
async function statusBar(f, onDark) {
  const col = onDark ? 'inverse' : 'tp';
  const time = await T('9:41', 'Body/M Strong', col, {dir:'ltr', name:'Time'}); time.fontName = {family:'Geist', style:'SemiBold'};
  const bar = figma.createFrame(); bar.name = 'Status bar'; bar.fills = []; bar.resize(W, 54); f.appendChild(bar); bar.x = 0; bar.y = 0;
  bar.appendChild(time); time.x = AR ? W - 52 - time.width : 52; time.y = 18;
  const island = figma.createRectangle(); island.name = 'Dynamic Island'; island.resize(126, 37); island.cornerRadius = 19; island.fills = [{type:'SOLID', color:{r:0,g:0,b:0}}]; bar.appendChild(island); island.x = (W - 126) / 2; island.y = 11;
  const g = figma.createFrame(); g.name = 'Indicators'; g.fills = []; g.resize(68, 13); bar.appendChild(g); g.x = AR ? 40 : W - 40 - 68; g.y = 22;
  [3,5,8,11].forEach((h,k) => { const r = figma.createRectangle(); r.resize(3, h); r.cornerRadius = 1; r.fills = [paint(col)]; g.appendChild(r); r.x = k * 4.5; r.y = 12 - h; });
  const w = figma.createEllipse(); w.resize(15, 15); w.arcData = {startingAngle: -2.36, endingAngle: -0.785, innerRadius: 0.55}; w.fills = [paint(col)]; g.appendChild(w); w.x = 22; w.y = 0;
  const b = figma.createRectangle(); b.resize(25, 12); b.cornerRadius = 3.5; b.fills = []; b.strokes = [paint(col, 0.4)]; b.strokeWeight = 1; g.appendChild(b); b.x = 41; b.y = 0;
  const bf = figma.createRectangle(); bf.resize(19, 8); bf.cornerRadius = 2; bf.fills = [paint(col)]; g.appendChild(bf); bf.x = 44; bf.y = 2;
}
function homeIndicator(f, onDark) { const r = figma.createRectangle(); r.name = 'Home indicator'; r.resize(144, 5); r.cornerRadius = 3; r.fills = [paint(onDark ? 'inverse' : 'tp')]; f.appendChild(r); r.x = (W - 144) / 2; r.y = HH - 13; }
// Bottom fade under floating bars (the desktop "Scroll edge" pattern)
function scrollEdge(f, h=150) { const fill = figma.createRectangle(); fill.name = 'Fill'; fill.resize(W, h); fill.fills = [paint('canvas')]; const m = figma.createRectangle(); m.name = 'Fade mask'; m.resize(W, h); m.fills = [{type:'GRADIENT_LINEAR', gradientTransform:[[0,1,0],[-1,0,1]], gradientStops:[{color:{r:0,g:0,b:0,a:0},position:0},{color:{r:0,g:0,b:0,a:.96},position:.55},{color:{r:0,g:0,b:0,a:1},position:1}]}]; m.isMask = true; f.appendChild(m); f.appendChild(fill); const g = figma.group([m, fill], f); g.name = 'Scroll edge'; g.x = 0; g.y = HH - h; return g; }
async function nav(f, title, sub) { const n = await I('Nav', {}, {Title:title, Subtitle:sub}); f.appendChild(n); n.x = 0; n.y = 54; return n; }
function body(f, y, kids, o={}) { const c = Vt(kids, {name:'Content', gap:o.gap ?? 20, pad:[0,16]}); f.appendChild(c); c.resize(W, c.height); c.primaryAxisSizingMode = 'AUTO'; c.counterAxisSizingMode = 'FIXED'; c.x = 0; c.y = y; fwAll(c); for (const k of c.children) if (k.type === 'FRAME' && k.layoutMode === 'VERTICAL') fwAll(k); return c; }
// Tab Bar with the Inbox badge set to the screen's count (0 hides it)
async function tabBar(f, sel, badge) { const t = await I('TabBar', {Selected:sel}); f.appendChild(t); t.x = (W - t.width) / 2; t.y = HH - 34 - t.height; if (badge !== undefined) { const tt = t.findOne(n => n.type === 'FRAME' && n.name === 'Inbox').findAll(n => n.type === 'TEXT').find(x => /^\d+$/.test(x.characters)); const b = tt.parent; if (!badge) b.visible = false; else { for (const s of tt.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(s.fontName); tt.characters = String(badge); } } return t; }
function scrim(f, o=0.32) { const r = figma.createRectangle(); r.name = 'Scrim'; r.resize(W, HH); r.fills = [{type:'SOLID', color:{r:0,g:0,b:0}, opacity:o}]; f.appendChild(r); return r; }
async function setText(inst, map) { for (const [name, val] of Object.entries(map)) { const t = inst.findOne(n => n.type === 'TEXT' && n.name === name); if (!t) throw new Error('no text ' + name + ' in ' + inst.name); for (const s of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(s.fontName); t.characters = Array.isArray(val) ? (AR ? val[1] : val[0]) : val; } return inst; }
function round(n) { n.cornerRadius = 14; n.clipsContent = true; n.strokes = [paint('hair')]; n.strokeWeight = 1; n.strokeAlign = 'INSIDE'; return n; }
async function head(en, ar, n, tone='Attention') { return H([await T(tx(en, ar), 'Body/M Strong'), n != null ? await I('Count', {Tone: tone}, {Count: String(n)}) : null], {gap: 8, name: 'Header'}); }
// Menus are built from Menu Items in a frame that copies the library Menu's fill, effects, padding and radius 12
async function menu(items, w=250) { const ref = await I('Menu'); const m = figma.createAutoLayout('VERTICAL', {name: 'Menu', itemSpacing: ref.itemSpacing}); m.fills = ref.fills; m.strokes = ref.strokes; m.strokeWeight = ref.strokeWeight; m.effects = ref.effects; m.cornerRadius = 12; m.paddingTop = ref.paddingTop; m.paddingBottom = ref.paddingBottom; m.paddingLeft = ref.paddingLeft; m.paddingRight = ref.paddingRight; ref.remove();
  for (const it of items) { if (it === '-') { const d = figma.createRectangle(); d.name = 'Separator'; d.resize(10, 1); d.fills = [paint('hair')]; m.appendChild(d); d.layoutSizingHorizontal = 'FILL'; continue; } const [en, ar, icn, state, type] = it; const x = await I('MenuItem', {Type: type || 'Item', State: state || 'Default'}, {Label: [en, ar], 'Show shortcut': false, 'Show icon': !!icn, ...(icn ? {Icon: icn} : {})}); m.appendChild(x); x.layoutSizingHorizontal = 'FILL'; }
  m.resize(w, m.height); m.counterAxisSizingMode = 'FIXED'; return m; }
// Notification Item has no text properties: its title, body and meta are text overrides
async function nItem(sev, title, bodyText, meta, o={}) { const x = await I('Notif', {Severity: sev, Read: o.read ? 'True' : 'False', Mode: o.mode || 'Default'}); await setText(x, {title: title, body: bodyText, meta: meta}); return x; }
// Bottom Sheet with real content laid over its Content slot (the slot's placeholder is hidden)
async function sheet(f, detent, props, kids, o={}) {
  scrim(f, 0.3);
  const sh = await I('Sheet', {Detent: detent}, props); f.appendChild(sh); sh.x = 0;
  const t = sh.findOne(n => n.type === 'TEXT' && n.name === 'Title'); const sp = sh.findOne(n => n.name === 'spacer'); if (sp) sp.visible = false; t.layoutGrow = 1; t.textAutoResize = 'HEIGHT';
  const cont = sh.findOne(n => n.name === 'Content'); cont.fills = []; cont.strokes = []; for (const k of cont.children) k.visible = false;
  const acts = sh.children[sh.children.length - 1];
  if (o.hideActions) acts.visible = false;
  if (o.noFaceId) { const ic = acts.findOne(n => n.type === 'INSTANCE' && n.name === 'Icon'); if (ic) ic.visible = false; }
  if (o.noSecondary) acts.children[1].visible = false;
  sh.y = HH - sh.height;
  const c = Vt(kids, {gap: 12, name: 'Sheet content'}); f.appendChild(c); c.resize(362, c.height); c.counterAxisSizingMode = 'FIXED'; c.x = 20; c.y = sh.y + cont.y; fwAll(c);
  for (const k of c.children) if (k.type === 'FRAME' && k.layoutMode === 'VERTICAL') fwAll(k);
  return sh; }
// Chat Bubble wraps at 420 px in the library; on iPhone long messages wrap at 290 px
async function bubble(sender, en, ar, avatar=true) { const b = await I('Chat', {Sender: sender}, {Message: [en, ar], 'Show avatar': avatar}); const m = b.findOne(x => x.type === 'TEXT' && x.name === 'Message'); if (m.width > 290) { m.textAutoResize = 'HEIGHT'; m.resize(290, m.height); } return b; }
const isAR = () => AR;
return { bubble, sheet, setText, round, head, menu, nItem, T, H, Vt, fw, fwAll, surface, divider, card, I, icon, ic, btn, cap, glassBtn, secHead, tag, page, section, rowLabel, phone, homeIndicator, scrollEdge, nav, body, tabBar, scrim, paint, pad, tx, isAR, created, COLS, W, HH, RLM, V, S, ROW_Y, set, DEFS };
}
// ===== end lib =====
