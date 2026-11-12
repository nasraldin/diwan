// ===== Web builder lib (DIW-011) =====
// Runs through the official Figma MCP (Plugin API) in Diwan — Web (ZFszKuWVvrpmZtWZzb3Pf7).
// The function's source is stored on the file root as shared plugin data ('diwan', 'web-lib') and loaded with:
//   const L = await (new Function('return (' + figma.root.getSharedPluginData('diwan','web-lib') + ')'))()();
// Text is cloned from styled samples (shared plugin data 'web-style-samples': a hidden frame on the Archive page),
// because importStyleByKeyAsync can fail mid-session; a clone keeps the library style.
// Breakpoints (frame = the browser viewport, no browser chrome):
//   xl 1440 × 900  (≥ 1200: expanded sidebar, full toolbar, docked panel)
//   l  1024 × 768  (1024–1199: collapsed rail, panel over the content)
//   m   768 × 1024 (768–1023: collapsed rail, compact toolbar, one column, panel over a scrim)
//   s   390 × 844  (< 768: top bar, sidebar as a drawer, panels and dialogs full screen)
// Every frame is auto-layout from the root down (sidebar | main | panel; main = toolbar over a clipped scroller), so a
// frame can be resized anywhere inside its breakpoint's range and its content reflows. Overlays are absolute with
// stretch constraints. Columns: EN·Light, EN·Dark, AR·Light, AR·Dark. Arabic frames set the Language mode, so Readex Pro
// comes from the text styles (never set fontName on a styled text).
async function WEB(){
const KEY = { Sidebar:'cf11b9d874f2ccc453c02353846f61294d7150a7', Crumb:'28de8b09a07e4fb4f9d980b255f690daaa578c0e', AskBtn:'96922126041920cd2c7db6f04dedbf3c82783367', PauseBtn:'f5ad34cf7adfb6a868c8ebe05d0f3901a74125ed', TSearch:'29287a8432aa743dfeaf5ea50365bb3ac6386412', Meter:'324fa77ff2958222f9eb8969177fb91ffc568022', Run:'64a63584d42b7e2b7841218868633f18d14974d0', TaskC:'a7274d91623fe1ca58c5b35d80cce06bb6b81c6c', Approval:'f23043d900b2cbaf0771f5049d3dd110057a0260', ApprovalFull:'587b8dd442de159bf9c9f9e5f4cded71c120a473', Question:'c10ee07b40bacc97e6461cbbfb490a6363b7cdc1', Glass:'1c69679375adf03094693d14bfe43c3731510c4a', Capsule:'f0f13dddd1a08acd6aece9ce1704bd7df274ad70', Count:'e82c4405aa863198fd53f7ff418683a94e3137fd', Banner:'e3ad5b736a2f5c47aa740add720328dcaa823e57', Empty:'08c6524d61c29b2c909b8ec11b78ab16d487e10a', Toast:'d5b7075172ce4743576ba2187210b313d2d677a0', Dialog:'98f42a7b9971e94cc4ad8f0707a228da63330fcb', Skeleton:'75843729c7315f759c9aceac381fc54dad5a7c5f', Disp:'c73f67cc7f78996230f76b84ebdebf2c50585418', Lockup:'0a7ffa2fbf0a8b38494041fcfb386956a5ed882e', Button:'b66703f515f7c25cbfa4a536e03f43e850622470', Field:'e19a252670cd06df8c91a4c70e9adfa8df36405d', Pw:'481812fe3cf9717284eaef9ccebe538a34b825b0', Tag:'e271f980753add5b33b0cf59ea9afb90617ba58f', Status:'a668de1024f1c9c8656bdd5623f0bec0a9f58901', Tab:'c1596118fa0575cc9d4505ec2b9b94d7e11078ab', Chip:'f4d8f92ff3f0101b0c9240a9ebddc5d742496127', ColHead:'ff882b1f40794513f57ce7fab3174d585462e9fa', ColumnRail:'26242729d32cf6dfebd765d68f8681f282f65b45', TaskCard:'a11d2267d9623fd7257099d0500c51ffa9280f93', Agent:'92c6b888e3d1479a067f71e004bb8b51c330b2e0', DiffFile:'9f82322408089109a94dfdf9d40ab94d642a4191', DiffLine:'18b2b7fe92b8347d6cbd56caf66216bc84f9409a', Review:'4caf3697e04bc84e6b3554338836cd2332b72ae9', Select:'c2176360352cf75eeb10db33d6f20c8cd83bb623', RuleRow:'8c251bac63733c4ce512f0125c98426bfe34a7c3', Panel:'ef2d13ad16f8c2ae8240c6f3afd03fb93d3ae327', AH:'2aa646d8a9a3e0e3d76aa85b168b9ba1176dae0d', Suggest:'9e41400e9a503b68558a877cb5f8dff879ef87b7', Composer:'d2ac1b6d071a50bdc6fb9f4d67edc1ae19947eb6', Chat:'e378a7d63d7b59f9cb1784d6a796d23cfc277468', Source:'b7e5774908a599cc4202c47ee9840688698e116e', AnsweredBy:'827596eece68f98a741d9090ba9ff65e901e83bb', Confirm:'ad9c35f9a7e31eec5e9e0df53991d74c44e5ca8d', Seg2:'7c05e9e7100e90b0f4e0557b9d6446e603ab1c3a', SideHead:'86cf7e2a7cb28871bb44aa1e9d313413cc3c1de9', Alert:'8893522dabeb42c7ad75cb35bd137714040aae71', Criterion:'6a9337a7467732337eaadf3ca6be738cde4c0b61', KV:'8a3800e8b8b471498456db310f864d97ce296b19', Disclosure:'3baa909b3a5b745e9befe24449f1a59701c2af7e', Textarea:'5524109bb9b0668860d87e8cf2c7bd6058006361', DAvatar:'8eefaca63fa630c24d0dd5bbf62efe65a7b21627', Symbol:'d31244af136524b02243c77a60f6f5eef6d96f6d', Evidence:'340d3d1d5dd6540499a1054c85d10bee3648e675', Policy:'6f899250f79cc898483015a4181a86f23560100f', Recovery:'c9da1f5f719b9138161bb79843cb9d51dff514bf', Menu:'d3656ed191e818e96a417b1650c2d78cd94c11e5', MenuItem:'9d9aa032df9e8458af73d9a41a4ec26e920ecd5d', Checkbox:'ca931223dfa0be68afbcb74b13ba26ac07cb7fe5', Toggle:'3b6ff2a6a2a7886fe82a0c78dd3a193ae8a23406', Progress:'9cf1d61644b9884de5a380e9e9dbe277e9cfbde3', Ring:'03b923f454450925f454c2944487412266195b50', Timeline:'c00d550c63ddbe9fb0f852783f9c4d06310f3529', Avatar:'f78ed73b3812eb149f3dc3298faffc87473ec9e9', Step:'78fb482cd266abcf47b75133269f348ec97d8ead', Error:'675dca62bfbffbffa21d62786332c662de12d3ec', Device:'4a18ec8254fb9d2cf6396b8f36efb27321db468c', Help:'906b270a24eb3fa2a3b2d0e2ef39f23e799437cf', Token:'268c3d0397471b6c46111d1273b258ddabddcd05' };
const IK = { Home:'887c20a05be59eb1f9835a1fa86b46c6ac5cd71f', Board:'f6f8c8231d1fce7b0c3713edbd345d0ce16a725c', Agent:'b97d7fc82ceffad0d0a742ed5b52b65fa35c43f2', Usage:'2859cc56b2934cca79252b1829e30e7dd1ad3615', Settings:'2549ce02b8b54ba5ab8afc144a89a66a4e538f57', Inbox:'301169bcd9a705afbb967df4ff245d3681275ec7', Sidebar:'8a0c607cc9b98002a631e46df73d73b33b7a64d3', Search:'13471101d7cf75ae58855fbb9f2a178299ec9500', Plus:'68812e5d9131616ec7eed5434e859c2c5964b654', Check:'53bbdeed87fdc0e5190faf0710e45afdf4721d6a', Close:'2dd81a44aed2c6d999b11c5514ddfbd6a6372004', ChevronRight:'9f6a0ae78a25dd8aa615f9d8977d8a501b7b3425', ChevronLeft:'7246156b1ef42b6d5402d2973256c6876070f8f8', ChevronDown:'b3a541a9dda4ef51d9e7cf68e11f00ff46873910', Pause:'0820455e549c9a97ce88a2bd67629dfdd2271ad7', Play:'5b3afcf912e2e4a9bce274f3e31519991cd948ab', Retry:'1a17deebd15337df2a341f985245133b25d022df', Sparkle:'da004e22bde17f52cfdde81cff36fbe74e1e106f', Shield:'48fdc198c934f3185f4991f5a8c0ec5146b4ac24', Lock:'1133c7dd3b1d3a36e051c3ad34bf3ab8d50daca5', Clock:'a70efe28c6dfd262e02647422944a7a529f1f0f3', Alert:'dc6b3b5857fda4a59581b6d68aa19098b342af1f', Question:'dc3ad76f637277b44ef5dbeed41be176b1265820', More:'299ae1956942770aeccba7c6eb5557a46c20fb78', Send:'f7b7333bb5d2ab9180ffb69e9ed99d9ba838ae37', Eye:'247cb0854a8a1d83e354533c0be98e8ccd2fca73', Server:'c9021e1bfd4c4d0ee9f2b55b409ec4305e080296', Laptop:'7d3af106ac96aa768449eaade935912d10173212', Key:'c54ef538a7e8d00a2fb1a290692df4e4ec205a06', Fingerprint:'10194edd9993bf19751d93caa3798521d011a953', Globe:'1b6ec44b824e2a112091314a7989f64eae871b40', Mic:'a570b603920acbe7c91c5ba2fae3b6f29dd5e7ba', Bell:'1b2d88fd9dc9f3fd3d11cf73b9140de3401e2ce5', Offline:'96103d395bba42e061e6889439350d410511e5b4', Merge:'f22685b98c527092f1d4fff3b4a5614f3e0db106', Diff:'22c0cc518a5eb7e1cbe1ab3f492a528b5f18e531', Arrow:'618697e46d5b45b959092d575bc05860382235d4', ArrowL:'882a9771132a71cfd5bb3316fad09ef500b1e5be', Copy:'3e2a9ef8738bf469de3dda6eceb93bcdfe4ef364', User:'f3f0e3315ca77b4eb480d6f2058ebe580b8ceea0', List:'b8adc13071532ec753da937769313374c2a364ce', Zap:'c5be754763c7042238956291fce5bf444757960a', Ban:'8e2bf923e96dbaf21af4b988fbea6e234e40627c', Branch:'d67624521e9a08af26ee272224800eb6a6502c82', PR:'8ac420fe3a93a52f1f6c6d5c15ed68ffe493e8a7', Coins:'58aa189e662cc0e33976d3bcb839dfe32465a879', Flask:'c6beade7704fa7e38a973a527d8e5f400ac23761', Terminal:'4fdac840e754a2ab65b5c1bee2f390d9050eee64', External:'7fcd78628375d566173206dd836a74464f869620', ArrowUp:'d3314b21999ead87837f8c16143cc02939739100', Message:'f0c597b6724756589d3ce620fdc3d17438903f93', Hand:'05ee1923abb8840de70c467a553e8d26f31b5430', Moon:'f00d40f8f84274acfa8fcd35047471385b1b3c79' };
const VK = { canvas:'dcdca0f0f970d030247506ad315aebd4cfe20c84', tp:'ab695e92e633805147c7c139258a4d6424c32d91', ts:'f865378f301c89bd203358aaa47f591b80e4ab18', tt:'995819353eb1ecfc2e75fffd88e5dcd383d60f7e', ta:'1e703552d80f36afdc8e911e8924ef2a649d2b62', td:'18b6f21366df525fdd44ac8d7e9054c7f4a41030', tsu:'3dae84bc85de71a42c1a44fded316438e88b06dc', tw:'fb23618829bf725a57c06f3ce1e538a4ec7c1659', group:'e7aea2a37944ff166402c77b2ecc7ca30eeb95fb', hair:'70a3ecd7fce22f061c8f341141c17bd139a0aa36', sel:'90846790325b78750a9c11e5e72c5242622f44b3', glass:'fbef2e31d6a2fee8bae7288a4272ee70641955d1', edge:'d787aed8a08e4bd21d87e06b8b57978a199ba7f7', surface:'e8c0075f41757b3d1dad0ab187c280e0c31416c3', muted:'cc03919077794513cf378948058c52c920c72970', subtle:'e062bb6c034a9926ea43c9c1edf5e84738f4446e', accSub:'6d3f6215a46e745cf363237f42bdc8f89c708571', warnSub:'728b62c7fcf3f835625f3e67df502addcdfac7f4', dangSub:'3f66f304dda9b21b1ad0879cff2652855687a4b3', succSub:'c89ef09ffb72d4f5ad3b86e7a892fab619893ef3', input:'b4c57ab43d9e0c19fa522e8340b0853245fca91f', focus:'6383b84db0bb5d59cb3293a26cc1f12bd1a04878', border:'d8da0d3ecaa397151e433c798dab45b1a4c82f5c', bAcc:'973692c6c7c51f6327d4b37c0b8d770354e10de5', icon:'962c37821ae9676d790814180a779e250a54a4fb', iconAcc:'759ad103d84c2b5d654ebdbf446d07d5faffafce', accent:'180c3eaab6e032ad748efec82ce296923d06e253', inverse:'9ba4a92b36a29216e1f0024d2f4ffea9cd775a2d' };
const BP = { xl:{w:1440,h:900,label:'1440'}, l:{w:1024,h:768,label:'1024'}, m:{w:768,h:1024,label:'768'}, s:{w:390,h:844,label:'390'} };
const ORDER = ['xl','l','m','s'];
const COLX = [80, 1620, 3160, 4700];
const COLS = [['en','Light'],['en','Dark'],['ar','Light'],['ar','Dark']];
const RLM = '‏', LRI = '⁦', PDI = '⁩';
await Promise.all([...['Regular','Medium','SemiBold','Bold'].map(s=>figma.loadFontAsync({family:'Geist',style:s})), ...['Regular','Medium','SemiBold','Bold'].map(s=>figma.loadFontAsync({family:'Readex Pro',style:s})), ...['Regular','Medium'].map(s=>figma.loadFontAsync({family:'Geist Mono',style:s}))]);
const V = {}, SETS = {}, DEFS = {}, ICON = {};
await Promise.all(Object.entries(VK).map(async ([k,key]) => { V[k] = await figma.variables.importVariableByKeyAsync(key); }));
const COLOR = await figma.variables.getVariableCollectionByIdAsync(V.canvas.variableCollectionId);
const LANG = await figma.variables.getVariableCollectionByIdAsync((await figma.variables.importVariableByKeyAsync('4001ed7f6f611f9ab73a4e01b4b0d33072ec6ecc')).variableCollectionId);
const AR_MODE = LANG.modes.find(m => /عرب|Arab/.test(m.name)).modeId, EN_MODE = LANG.modes.find(m => /English/.test(m.name)).modeId;
const EFF0 = JSON.parse(figma.root.getSharedPluginData('diwan','web-effects') || '{}'); const EFF = {}; let SHADOW = null;
// Effect style ids go stale between sessions: re-import by key; fall back to the library Menu's shadow
for (const [n, id] of Object.entries(EFF0)) { try { const st = await figma.importStyleByKeyAsync(id.slice(2).split(',')[0]); EFF[n] = st.id; } catch (e) { EFF[n] = null; } }
const SAMPLES = JSON.parse(figma.root.getSharedPluginData('diwan','web-style-samples') || '{}');
const SNODE = {};
async function set(name) { if (!SETS[name]) { if (!KEY[name]) throw new Error('no key ' + name); SETS[name] = await figma.importComponentSetByKeyAsync(KEY[name]); DEFS[name] = SETS[name].componentPropertyDefinitions; } return SETS[name]; }
async function ic(name) { if (!ICON[name]) { if (!IK[name]) throw new Error('no icon ' + name); ICON[name] = await figma.importComponentByKeyAsync(IK[name]); } return ICON[name]; }
let AR = false, TH = 'Light', BPK = 'xl';
{ const ms = await figma.importComponentSetByKeyAsync(KEY.Menu); const mi = ms.defaultVariant.createInstance(); SHADOW = mi.effects; mi.remove(); }
const tx = (en, ar) => (AR ? ar : en);
const created = [];
function paint(v, o) { const p = figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:0,g:0,b:0}}, 'color', V[v]); return o == null ? p : {...p, opacity:o}; }
// Styled text. Arabic frames get Readex Pro from the Language mode. In English frames, Arabic-led text gets the Arabic
// Language mode on the text itself; an English line with an Arabic word gets Readex Pro on that run only.
async function T(chars, style='Body/S', color='tp', o={}) {
  if (!SNODE[style]) { if (!SAMPLES[style]) throw new Error('no sample for style ' + style); SNODE[style] = await figma.getNodeByIdAsync(SAMPLES[style]); }
  const t = SNODE[style].clone(); t.visible = true;
  await figma.loadFontAsync(t.fontName);
  t.textAutoResize = 'WIDTH_AND_HEIGHT'; t.textTruncation = 'DISABLED';
  t.characters = chars;
  const mono = style.startsWith('Mono');
  if (!AR && !mono && /[؀-ۿ]/.test(chars)) {
    const nAr = (chars.match(/[؀-ۿ]/g) || []).length, nLat = (chars.match(/[A-Za-z]/g) || []).length;
    if (nAr >= nLat) t.setExplicitVariableModeForCollection(LANG, AR_MODE);
    else { const re = /[؀-ۿ](?:[؀-ۿ‏\s،]*[؀-ۿ])?/g; let m; while ((m = re.exec(chars))) t.setRangeFontName(m.index, m.index + m[0].length, {family:'Readex Pro', style:t.fontName.style}); }
  }
  t.fills = [paint(color)];
  const rtl = o.dir === 'rtl' || (o.dir !== 'ltr' && AR && !mono);
  t.textAlignHorizontal = o.align || (rtl ? 'RIGHT' : 'LEFT');
  t.name = o.name || chars.slice(0, 40); return t;
}
function pad(f, p) { const [t,r,b,l] = typeof p === 'number' ? [p,p,p,p] : p.length === 2 ? [p[0],p[1],p[0],p[1]] : p; f.paddingTop = t; f.paddingBottom = b; if (AR) { f.paddingLeft = r; f.paddingRight = l; } else { f.paddingLeft = l; f.paddingRight = r; } }
function H(kids, o={}) { const f = figma.createAutoLayout('HORIZONTAL', {name:o.name||'Row', itemSpacing:o.gap ?? 8}); f.fills = []; const k = kids.filter(Boolean); for (const c of (AR && !o.noflip ? k.reverse() : k)) f.appendChild(c); f.counterAxisAlignItems = o.align || 'CENTER'; if (o.justify) f.primaryAxisAlignItems = o.justify; if (o.pad != null) pad(f, o.pad); if (o.wrap) { f.layoutWrap = 'WRAP'; f.counterAxisSpacing = o.wrapGap ?? f.itemSpacing; } return f; }
function Vt(kids, o={}) { const f = figma.createAutoLayout('VERTICAL', {name:o.name||'Column', itemSpacing:o.gap ?? 8}); f.fills = []; for (const c of kids.filter(Boolean)) f.appendChild(c); f.counterAxisAlignItems = o.align || (AR ? 'MAX' : 'MIN'); if (o.pad != null) pad(f, o.pad); return f; }
function fw(n) { n.layoutSizingHorizontal = 'FILL'; if (n.type === 'TEXT') n.textAutoResize = 'HEIGHT'; return n; }
function fwAll(p) { for (const c of p.children) if (c.layoutPositioning !== 'ABSOLUTE') fw(c); return p; }
function grow(n) { n.layoutGrow = 1; return n; }
function spacer() { const s = figma.createFrame(); s.name = 'Flex'; s.fills = []; s.resize(1, 1); return s; }
function surface(f, o={}) { f.fills = [paint(o.fill || 'group')]; f.strokes = [paint(o.stroke || 'hair')]; f.strokeWeight = 1; f.strokeAlign = 'INSIDE'; f.cornerRadius = o.radius ?? 16; if (o.shadow) { let ok = false; if (EFF[o.shadow]) { try { f.effectStyleId = EFF[o.shadow]; ok = true; } catch (e) { EFF[o.shadow] = null; } } if (!ok && SHADOW) f.effects = SHADOW; } return f; }
function divider() { const r = figma.createRectangle(); r.name = 'Divider'; r.resize(100, 1); r.fills = [paint('hair')]; return r; }
function card(rows, o={}) { const k = []; rows.filter(Boolean).forEach((r,i) => { if (i && o.div) k.push(divider()); k.push(r); }); const c = Vt(k, {name:o.name||'Card', gap:o.gap ?? 12, pad:o.pad ?? 16}); surface(c, o); fwAll(c); return c; }
// props: value or [en, ar]; "X AR" is filled from the pair when the component has it (exact name match).
async function I(name, variant={}, props={}) {
  const st = await set(name), defs = DEFS[name], want = {...variant};
  if (defs.Direction && !want.Direction) want.Direction = AR ? 'RTL' : 'LTR';
  const comp = st.children.find(c => Object.entries(want).every(([k,v]) => c.variantProperties[k] === v)) || st.children.find(c => Object.entries(variant).every(([k,v]) => c.variantProperties[k] === v)) || st.defaultVariant;
  const inst = comp.createInstance(); await setP(inst, props, defs); return inst;
}
async function setP(inst, props, defs) {
  defs = defs || inst.componentProperties; const p = {};
  const full = k => Object.keys(defs).find(d => d.split('#')[0] === k);
  for (const [k,v] of Object.entries(props)) {
    const f = full(k); if (!f) throw new Error(`${inst.name} has no property ${k}`);
    if (defs[f].type === 'INSTANCE_SWAP') { p[f] = (await ic(v)).id; continue; }
    if (Array.isArray(v)) { const fa = full(k + ' AR'); p[f] = AR ? v[1] : v[0]; if (fa) p[fa] = v[1]; }
    else p[f] = v;
  }
  if (Object.keys(p).length) inst.setProperties(p); return inst;
}
async function setText(inst, map) { for (const [name, val] of Object.entries(map)) { const t = inst.findOne(n => n.type === 'TEXT' && n.name === name); if (!t) throw new Error('no text ' + name + ' in ' + inst.name); for (const s of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(s.fontName); t.characters = Array.isArray(val) ? (AR ? val[1] : val[0]) : val; } return inst; }
async function icon(name, size=16, color) { const i = (await ic(name)).createInstance(); i.resize(size, size); if (color) for (const v of i.findAll(n => 'strokes' in n && n.strokes.length)) v.strokes = [paint(color)]; return i; }
async function btn(label, variant='Secondary', size='MD', iconName, state='Default') { const p = {Label: label, 'Show icon': !!iconName}; if (iconName) p.Icon = iconName; return I('Button', {Variant:variant, Size:size, State:state}, p); }
async function cap(label, variant='Prominent', size='MD', o={}) { const L0 = Array.isArray(label) ? label : [label, label]; const p = {Label: L0, 'Loading label': L0, 'Show key': !!o.key, 'Show icon': !!o.icon}; if (o.key) p.Key = o.key; if (o.icon) p.Icon = o.icon; return I('Capsule', {Variant:variant, Size:size, State:o.state||'Default'}, p); }
async function glass(name, size='MD') { return I('Glass', {Size:size, State:'Default'}, {Icon:name}); }
async function count(n, tone='Attention') { return I('Count', {Tone:tone}, {Count:String(n)}); }
async function tag(label, tone='Neutral') { return I('Tag', {Tone:tone}, {Label:label}); }
async function head(en, ar, n, tone='Attention', right) { const r = H([H([await T(tx(en, ar), 'Body/M Strong'), n != null ? await count(n, tone) : null], {gap:8, name:'Title'}), right ? spacer() : null, right || null], {gap:8, name:'Section head'}); if (right) { r.children.find(c => c.name === 'Flex').layoutGrow = 1; } return r; }
async function menu(items, w=240) { const ref = await I('Menu'); const m = figma.createAutoLayout('VERTICAL', {name:'Menu', itemSpacing:ref.itemSpacing}); m.fills = ref.fills; m.strokes = ref.strokes; m.strokeWeight = ref.strokeWeight; m.effects = ref.effects; m.cornerRadius = 12; m.paddingTop = ref.paddingTop; m.paddingBottom = ref.paddingBottom; m.paddingLeft = ref.paddingLeft; m.paddingRight = ref.paddingRight; ref.remove();
  for (const it of items) { if (it === '-') { const d = divider(); m.appendChild(d); d.layoutSizingHorizontal = 'FILL'; continue; } const [en, ar, icn, state, type] = it; const x = await I('MenuItem', {Type: type || 'Item', State: state || 'Default'}, {Label: [en, ar], 'Show shortcut': false, 'Show icon': !!icn, ...(icn ? {Icon: icn} : {})}); m.appendChild(x); x.layoutSizingHorizontal = 'FILL'; }
  m.resize(w, m.height); m.counterAxisSizingMode = 'FIXED'; return m; }
// ---------- canvas: page, section per breakpoint, rows ----------
async function page(name, after) { let p = figma.root.children.find(x => x.name === name); if (!p) { p = figma.createPage(); p.name = name; if (after) { const i = figma.root.children.findIndex(x => x.name === after); figma.root.insertChild(i + 1, p); } } await figma.setCurrentPageAsync(p); return p; }
const ROWH = k => BP[k].h + 200;
async function section(screen, bpk, title, sub) {
  const name = `${screen} · ${BP[bpk].label}`;
  let s = figma.currentPage.children.find(n => n.type === 'SECTION' && n.name === name);
  if (!s) {
    const others = figma.currentPage.children; const y = others.length ? Math.max(...others.map(n => n.y + n.height)) + 400 : 0;
    s = figma.createSection(); s.name = name; s.x = 0; s.y = y; s.resizeWithoutConstraints(COLX[3] + 1440 + 80, 300);
    const a = AR; AR = false; const t = await T(`${title} · ${BP[bpk].label} × ${BP[bpk].h}`, 'Title/L'); s.appendChild(t); t.x = 80; t.y = 80;
    const d = await T(sub, 'Body/S', 'ts'); s.appendChild(d); d.x = 80; d.y = 124; d.textAutoResize = 'HEIGHT'; d.resize(3000, d.height);
    for (let i = 0; i < 4; i++) { const [l, th] = COLS[i]; const c = await T(`${l === 'en' ? 'EN' : 'AR'} · ${th}`, 'Caption Strong', 'tt'); s.appendChild(c); c.x = COLX[i]; c.y = 200; } AR = a;
  }
  return s;
}
const ROW_Y = (k, i) => 260 + i * ROWH(k);
async function rowLabel(s, k, i, label) { const a = AR; AR = false; const y = ROW_Y(k, i); const old = s.findChild(n => n.name === `Row ${i}`); if (old) old.remove(); const t = await T(label, 'Title/M'); t.name = `Row ${i}`; s.appendChild(t); t.x = 80; t.y = y; const need = y + 50 + BP[k].h + 150; if (s.height < need) s.resizeWithoutConstraints(s.width, need); AR = a; }
// ---------- one viewport frame ----------
function aurora(f) { const w = f.width, h = f.height, sc = Math.min(1, w / 1440) * 0.6 + 0.4; for (const [n, c, ex, ey, ew, eh] of [['Violet',{r:.702,g:.42,b:.961},-160,-220,760,620],['Blue',{r:.294,g:.278,b:.902},w-460,-260,640,520],['Cyan',{r:.133,g:.827,b:.933},-220,h-380,700,560]]) { const e = figma.createEllipse(); f.appendChild(e); e.layoutPositioning = 'ABSOLUTE'; e.name = `Aurora · ${n}`; e.resize(ew*sc, eh*sc); e.x = AR ? w - ex - ew*sc : ex; e.y = ey; e.fills = [{type:'SOLID', color:c}]; e.opacity = 0.3; e.effects = [{type:'LAYER_BLUR', radius:140, visible:true}]; e.constraints = {horizontal: n === 'Blue' ? (AR ? 'MIN' : 'MAX') : (AR ? 'MAX' : 'MIN'), vertical: n === 'Cyan' ? 'MAX' : 'MIN'}; } }
async function frame(s, k, i, col, name, o={}) {
  const [lang, th] = COLS[col]; AR = lang === 'ar'; TH = th; BPK = k;
  const {w, h} = BP[k];
  const fname = `${name} · ${BP[k].label} · ${AR ? 'AR' : 'EN'} · ${th}`;
  const old = s.findChild(n => n.name === fname); if (old) old.remove();
  const f = figma.createAutoLayout('HORIZONTAL', {name: fname, itemSpacing: 0}); s.appendChild(f);
  f.primaryAxisSizingMode = 'FIXED'; f.counterAxisSizingMode = 'FIXED'; f.resize(w, h); f.counterAxisAlignItems = 'MIN';
  f.x = COLX[col]; f.y = ROW_Y(k, i) + 50; f.cornerRadius = 12; f.clipsContent = true;
  f.minWidth = {xl:1200, l:1024, m:768, s:320}[k]; if (k !== 'xl') f.maxWidth = {l:1199, m:1023, s:767}[k];
  f.setExplicitVariableModeForCollection(COLOR, COLOR.modes.find(m => m.name === th).modeId);
  f.setExplicitVariableModeForCollection(LANG, AR ? AR_MODE : EN_MODE);
  f.fills = [paint('canvas')]; f.strokes = [paint('hair')]; f.strokeWeight = 1; f.strokeAlign = 'OUTSIDE';
  if (!o.plain) aurora(f);
  created.push(f.id); return f;
}
// Append children in reading order; Arabic reverses the horizontal order of the root.
function rootAdd(f, kids) { const k = kids.filter(Boolean); for (const c of (AR ? k.reverse() : k)) { f.appendChild(c); } return f; }
// Absolute overlay that stretches with the frame (scrim, dialog layer, drawer layer)
function overlay(f, name, o={}) { const l = figma.createAutoLayout(o.dir || 'VERTICAL', {name, itemSpacing: 0}); f.appendChild(l); l.layoutPositioning = 'ABSOLUTE'; l.x = 0; l.y = 0; l.resize(f.width, f.height); l.primaryAxisSizingMode = 'FIXED'; l.counterAxisSizingMode = 'FIXED'; l.constraints = {horizontal:'STRETCH', vertical:'STRETCH'}; l.fills = o.scrim ? [{type:'SOLID', color:{r:0,g:0,b:0}, opacity: o.scrim}] : []; l.primaryAxisAlignItems = o.main || 'CENTER'; l.counterAxisAlignItems = o.cross || 'CENTER'; if (o.pad != null) pad(l, o.pad); return l; }
// ---------- shell ----------
const NAV = [['Home','الرئيسية','Home'],['Board','اللوحة','Board'],['Agents','الوكلاء','Agent'],['Usage','الاستهلاك','Usage'],['Settings','الإعدادات','Settings']];
async function sidebar(o={}) {
  const sb = await I('Sidebar', {Mode: o.collapsed ? 'Collapsed' : 'Expanded'});
  const wc = sb.findOne(n => n.name === 'Window controls'); if (wc) wc.visible = false;
  const navs = sb.findAll(n => n.type === 'INSTANCE' && n.name === 'Nav Item');
  for (let k = 0; k < navs.length && k < NAV.length; k++) { const [en, ar, icn] = NAV[k]; await setP(navs[k], {Label: [en, ar], Icon: icn, State: o.nav === en ? 'Active' : 'Default', 'Show count': false}); }
  const ws = sb.findOne(n => n.type === 'INSTANCE' && n.name === 'Workspace Switcher'); if (ws) await setP(ws, {Name: ['Work','العمل'], Meta: o.paused ? ['2 projects · paused','مشروعان · متوقفة مؤقتًا'] : ['2 projects · 3 running','مشروعان · 3 قيد التشغيل'], Initial: ['W','ع']});
  const gh = sb.findAll(n => n.type === 'INSTANCE' && n.name === 'Sidebar Group Header'); if (gh[0]) await setP(gh[0], {Label: ['PROJECTS','المشاريع']}); if (gh[1]) await setP(gh[1], {Label: ['MACHINES','الأجهزة']});
  const projs = sb.findAll(n => n.type === 'INSTANCE' && n.name === 'Project Item');
  if (projs[0]) await setP(projs[0], {Name: ['Ajrly','أجرلي'], State: o.project === 'Ajrly' ? 'Active' : 'Default', Running: '2', 'Show running': !o.paused});
  if (projs[1]) await setP(projs[1], {Name: ['Auvra','أوفرا'], State: o.project === 'Auvra' ? 'Active' : 'Default', Running: '1', 'Show running': !o.paused});
  const runners = sb.findAll(n => n.type === 'INSTANCE' && n.name === 'Runner Item');
  if (runners[0]) await setP(runners[0], {Name: ['This Mac','جهاز Mac هذا'], Meta: o.offline ? ['Last seen 10:42','آخر ظهور 10:42'] : ['2 runs','تشغيلان'], ...(o.offline ? {State: 'Offline'} : {})}).catch(() => setP(runners[0], {Name: ['This Mac','جهاز Mac هذا'], Meta: ['2 runs','تشغيلان']}));
  if (runners[1]) await setP(runners[1], {Name: 'Mac mini', Meta: ['1 run','تشغيل واحد']});
  const acc = sb.findOne(n => n.type === 'INSTANCE' && n.name === 'Account Row'); if (acc) await setP(acc, {Name: ['Nasr Aldin','نصر الدين'], Meta: ['Owner','المالك']});
  const tg = sb.findOne(n => n.name === 'Sidebar toggle'); if (tg) await setP(tg, {Icon: AR ? 'Sidebar' : 'Sidebar'});
  sb.name = 'Sidebar'; return sb;
}
// Sidebar column: an 8 px inset holder that fills the frame's height
async function sideHolder(o={}) { const sb = await sidebar(o); const hold = figma.createAutoLayout('VERTICAL', {name:'Sidebar holder', itemSpacing:0}); hold.fills = []; hold.paddingTop = hold.paddingBottom = 8; hold.paddingLeft = AR ? 0 : 8; hold.paddingRight = AR ? 8 : 0; hold.appendChild(sb); sb.layoutSizingVertical = 'FILL'; return hold; }
// Toolbar (desktop/web): breadcrumb at the start; search, Pause all and Ask Diwan at the end. Compact on m; top bar on s.
async function toolbar(o={}) {
  const k = BPK; const kids = [];
  if (k === 's') {
    const menuB = await glass('Sidebar', 'MD'); menuB.name = 'Open navigation';
    const title = await T(tx(o.title[0], o.title[1]), 'Title/S', 'tp'); title.name = 'Page title';
    const parts = [menuB, title, spacer(), o.noSearch ? null : await glass('Search', 'MD'), await inboxBtn(o.inbox), await glass('Sparkle', 'MD')];
    const r = H(parts, {gap: 8, name: 'Top bar', pad: [8, 12, 8, 12]}); r.children.find(c => c.name === 'Flex').layoutGrow = 1; title.layoutGrow = 0;
    for (const c of r.children) if (c.name === 'Glass Icon Button' || c.name === 'Open navigation') c.name = c.name;
    return r;
  }
  const crumb = o.crumbs ? await I('Crumb', {}, {'Level 1': o.crumbs[0], 'Level 2': o.crumbs[1], Current: o.crumbs[2]}) : null;
  if (crumb && k === 'm' && o.crumbs) { /* m keeps the full breadcrumb; it fits at 768 */ }
  const search = k === 'm' ? await glass('Search', 'MD') : await I('TSearch', {}, {Placeholder: ['Search or ask Diwan…','ابحث أو اسأل ديوان…'], 'Show shortcut': k === 'xl' && !o.compact});
  if (k === 'l' || o.compact) { search.resize(220, search.height); }
  const pause = await I('PauseBtn', {State: o.paused ? 'Paused' : 'Running'});
  const ask = await I('AskBtn');
  const acts = H([search, pause, ask], {gap: 8, name: 'Toolbar actions'});
  const r = H([crumb, spacer(), acts], {gap: 12, name: 'Toolbar', pad: [12, 16, 8, 16]}); r.children.find(c => c.name === 'Flex').layoutGrow = 1;
  return r;
}
async function inboxBtn(n) { const g = await glass('Inbox', 'MD'); g.name = 'Inbox'; if (!n) return g; const w = figma.createFrame(); w.name = 'Inbox'; w.fills = []; w.clipsContent = false; w.resize(g.width, g.height); w.appendChild(g); g.x = 0; g.y = 0; const c = await count(n); w.appendChild(c); c.x = AR ? -6 : g.width - c.width + 6; c.y = -5; return w; }
// Main column: toolbar over a clipped scroller. Returns {main, scroll, content}.
// content max width: reading pages 1280 (layout/content-max); boards fill.
function mainCol() { const m = figma.createAutoLayout('VERTICAL', {name:'Main', itemSpacing:0}); m.fills = []; return m; }
async function shell(f, o={}) {
  const k = BPK; const side = k === 's' ? null : await sideHolder({collapsed: k !== 'xl', nav: o.nav, project: o.project, paused: o.paused, offline: o.offline});
  const main = mainCol(); const panel = o.panel && k === 'xl' ? o.panel : null;
  rootAdd(f, [side, main, panel]);
  if (side) side.layoutSizingVertical = 'FILL';
  main.layoutSizingHorizontal = 'FILL'; main.layoutSizingVertical = 'FILL';
  if (panel) { panel.layoutSizingVertical = 'FILL'; }
  const tb = await toolbar(o); main.appendChild(tb); tb.layoutSizingHorizontal = 'FILL';
  const scroll = figma.createAutoLayout('VERTICAL', {name:'Scroll', itemSpacing:0}); scroll.fills = []; scroll.clipsContent = true; main.appendChild(scroll); scroll.layoutSizingHorizontal = 'FILL'; scroll.layoutSizingVertical = 'FILL';
  const gut = k === 's' ? 16 : k === 'xl' ? 16 : 24;
  pad(scroll, [o.top ?? (k === 's' ? 8 : 12), k === 's' ? 16 : 24, 32, gut]);
  scroll.counterAxisAlignItems = AR ? 'MAX' : 'MIN';
  const content = Vt([], {name: 'Content', gap: o.gap ?? 24}); scroll.appendChild(content); content.layoutSizingHorizontal = 'FILL'; if (!o.fill) content.maxWidth = 1280;
  if (o.fill) { content.layoutSizingVertical = 'FILL'; }
  return {main, scroll, content, side, toolbar: tb};
}
// Docked/overlay panel (Inbox | Assistant). xl: docked 400 at the end edge; l/m: over the content at the end edge; s: full screen.
async function panelFrame(o={}) {
  const p = figma.createAutoLayout('VERTICAL', {name:'Panel', itemSpacing:0}); surface(p, {fill:'surface', stroke:'hair', radius: BPK === 's' ? 0 : 20, shadow:'Shadow/MD'}); p.clipsContent = true;
  p.resize(BPK === 's' ? BP.s.w : 400, 100); p.counterAxisSizingMode = 'FIXED';
  return p;
}
function panelHolder(p) { const h = figma.createAutoLayout('VERTICAL', {name:'Panel holder', itemSpacing:0}); h.fills = []; h.paddingTop = h.paddingBottom = 8; h.paddingLeft = AR ? 8 : 0; h.paddingRight = AR ? 0 : 8; h.appendChild(p); p.layoutSizingVertical = 'FILL'; return h; }
// Overlay a panel over the content (l, m: end edge with an optional scrim; s: full screen)
function overPanel(f, p, o={}) { const k = BPK; const l = overlay(f, 'Panel layer', {dir:'HORIZONTAL', scrim: k === 'm' || o.scrim ? 0.24 : 0, main: AR ? 'MIN' : 'MAX', cross: 'MIN'}); if (k === 's') { l.appendChild(p); p.layoutSizingHorizontal = 'FILL'; p.layoutSizingVertical = 'FILL'; } else { const h = panelHolder(p); if (o.top) h.paddingTop = o.top; l.appendChild(h); h.layoutSizingVertical = 'FILL'; } return l; }
// Drawer (s; or the sidebar overlay on l/m): expanded sidebar over a scrim
async function drawer(f, o={}) { const l = overlay(f, 'Navigation drawer', {dir:'HORIZONTAL', scrim: 0.32, main: AR ? 'MAX' : 'MIN', cross:'MIN'}); const h = await sideHolder({...o, collapsed:false}); l.appendChild(h); h.layoutSizingVertical = 'FILL'; return l; }
// Dialog layer: centred on l/xl/m, full width at the bottom on s
function dialogLayer(f, kid, o={}) { const k = BPK; const l = overlay(f, 'Dialog layer', {scrim: 0.32, main: k === 's' && !o.center ? 'MAX' : 'CENTER', cross: 'CENTER', pad: k === 's' ? [16, 12, 16, 12] : 24}); l.appendChild(kid); if (k === 's') kid.layoutSizingHorizontal = 'FILL'; return l; }
function toastLayer(f, t) { const l = overlay(f, 'Toast layer', {main:'MAX', cross:'CENTER', pad:[0, 16, 24, 16]}); l.appendChild(t); return l; }
const isAR = () => AR, bp = () => BPK, theme = () => TH;
function addKeys(o, i) { Object.assign(KEY, o); if (i) Object.assign(IK, i); }
return { T, H, Vt, fw, fwAll, grow, spacer, surface, divider, card, I, setP, setText, icon, ic, btn, cap, glass, count, tag, head, menu, page, section, rowLabel, frame, rootAdd, overlay, sidebar, sideHolder, toolbar, inboxBtn, shell, panelFrame, panelHolder, overPanel, drawer, dialogLayer, toastLayer, paint, pad, tx, isAR, bp, theme, addKeys, created, BP, ORDER, COLS, COLX, ROW_Y, ROWH, RLM, LRI, PDI, V, EFF, COLOR, LANG, set, DEFS };
}
// ===== end lib =====
