// ===== S17 builder lib (DIW-018) — pasted at the top of every row script =====
// Since 12 November 2026 it is also stored in the Desktop file as shared plugin data `diwan/s17-desk`, wrapped as
// `async function S17D(){ …this file…; return { T, H, Vt, I, IA, prepare, … } }`; a row script loads it with
// `const L = await (new Function('return (' + figma.root.getSharedPluginData('diwan', 's17-desk') + ')'))()();`
const SECTION_ID = '162:3';
const PAGE_ID = '162:2';
const SRC = [ // S09 · Settings · Approvals frames: [id, lang, theme, x]
  ['113:11953', 'en', 'Light', 80], ['113:12278', 'en', 'Dark', 1640],
  ['113:12601', 'ar', 'Light', 3200], ['113:13046', 'ar', 'Dark', 4760],
];
const VAR_IDS = {
  'text/primary': 'VariableID:ab695e92e633805147c7c139258a4d6424c32d91/2:321',
  'text/secondary': 'VariableID:f865378f301c89bd203358aaa47f591b80e4ab18/2:327',
  'text/tertiary': 'VariableID:995819353eb1ecfc2e75fffd88e5dcd383d60f7e/96:60',
  'text/accent': 'VariableID:1e703552d80f36afdc8e911e8924ef2a649d2b62/96:46',
  'text/danger': 'VariableID:18b6f21366df525fdd44ac8d7e9054c7f4a41030/2:369',
  'text/success': 'VariableID:3dae84bc85de71a42c1a44fded316438e88b06dc/2:357',
  'text/warning': 'VariableID:fb23618829bf725a57c06f3ce1e538a4ec7c1659/2:363',
  'material/group': 'VariableID:e7aea2a37944ff166402c77b2ecc7ca30eeb95fb/58:28',
  'material/hairline': 'VariableID:70a3ecd7fce22f061c8f341141c17bd139a0aa36/58:23',
  'material/selected': 'VariableID:90846790325b78750a9c11e5e72c5242622f44b3/167:4',
  'material/glass-thick': 'VariableID:fbef2e31d6a2fee8bae7288a4272ee70641955d1/58:11',
  'material/glass-edge': 'VariableID:d787aed8a08e4bd21d87e06b8b57978a199ba7f7/58:17',
  'bg/subtle': 'VariableID:e062bb6c034a9926ea43c9c1edf5e84738f4446e/2:219',
  'bg/muted': 'VariableID:cc03919077794513cf378948058c52c920c72970/2:225',
  'bg/surface': 'VariableID:e8c0075f41757b3d1dad0ab187c280e0c31416c3/2:207',
  'bg/accent-subtle': 'VariableID:6d3f6215a46e745cf363237f42bdc8f89c708571/96:44',
  'bg/warning-subtle': 'VariableID:728b62c7fcf3f835625f3e67df502addcdfac7f4/2:261',
  'bg/danger-subtle': 'VariableID:3f66f304dda9b21b1ad0879cff2652855687a4b3/2:273',
  'bg/success-subtle': 'VariableID:c89ef09ffb72d4f5ad3b86e7a892fab619893ef3/2:255',
  'border/input': 'VariableID:b4c57ab43d9e0c19fa522e8340b0853245fca91f/172:18',
  'border/accent': 'VariableID:973692c6c7c51f6327d4b37c0b8d770354e10de5/96:50',
  'border/focus': 'VariableID:6383b84db0bb5d59cb3293a26cc1f12bd1a04878/96:52',
  'border/default': 'VariableID:d8da0d3ecaa397151e433c798dab45b1a4c82f5c/2:405',
  'icon/default': 'VariableID:962c37821ae9676d790814180a779e250a54a4fb/2:381',
  'icon/accent': 'VariableID:759ad103d84c2b5d654ebdbf446d07d5faffafce/96:48',
};
const STYLES = {
  'Title/L': 'S:98e7844a343db4504813dc3a16a647ebfe25652e,13:128',
  'Title/M': 'S:ca723c51f186cdcb5d4ac90a7c08545c77adeb61,13:141',
  'Body/M': 'S:7e9964751036983392a41ff00ea832b7852280d4,13:166',
  'Body/M Strong': 'S:24ac0e7fa96c22e58c7b6922e2f0279052939a26,13:178',
  'Body/S': 'S:af59631a6360add090d18bb956f9567185b0d2e7,13:190',
  'Body/S Strong': 'S:a60adbded5c3fd11a2664fef2ea69ad8ff14796a,13:202',
  'Caption': 'S:d8cb13178d7639cb9efb171ae4cf970a4ce76a4e,13:214',
  'Caption Strong': 'S:643f1651c7799d4cd09e27deb3a00f7b7ad38d3d,13:226',
  'Overline': 'S:85bdfffb025adf2d63241893fa62e7a1261915cb,13:239',
  'Mono/M': 'S:06118bd9f6e2200b5f71a42d4add0a718661c9f3,2:598',
  'Mono/S': 'S:d8f1ca3befc9b7305d9ebb0506bbe14014181997,2:604',
};
const KEYS = {
  Button: 'b66703f515f7c25cbfa4a536e03f43e850622470', Tag: 'e271f980753add5b33b0cf59ea9afb90617ba58f',
  TextField: 'e19a252670cd06df8c91a4c70e9adfa8df36405d', Select: 'c2176360352cf75eeb10db33d6f20c8cd83bb623',
  Toggle: '3b6ff2a6a2a7886fe82a0c78dd3a193ae8a23406', Toast: 'd5b7075172ce4743576ba2187210b313d2d677a0',
  Timeline: 'c00d550c63ddbe9fb0f852783f9c4d06310f3529', Seg2: '7c05e9e7100e90b0f4e0557b9d6446e603ab1c3a',
  Progress: '9cf1d61644b9884de5a380e9e9dbe277e9cfbde3', StatusBadge: 'a668de1024f1c9c8656bdd5623f0bec0a9f58901',
  CountBadge: 'e82c4405aa863198fd53f7ff418683a94e3137fd', Checkbox: 'ca931223dfa0be68afbcb74b13ba26ac07cb7fe5',
  Tab: 'c1596118fa0575cc9d4505ec2b9b94d7e11078ab', Banner: 'e3ad5b736a2f5c47aa740add720328dcaa823e57',
  EmptyState: '08c6524d61c29b2c909b8ec11b78ab16d487e10a', HelpCard: '906b270a24eb3fa2a3b2d0e2ef39f23e799437cf',
  KeyValue: '8a3800e8b8b471498456db310f864d97ce296b19', ApprovalCompact: 'f23043d900b2cbaf0771f5049d3dd110057a0260',
  SectionHeader: 'a1c801be9e48252d4775c4e032a2a3d7bdb05379', NavItem: 'fb569b67a44483f8d6a0dcff6e56550562ddef94',
  Radio: '932e03a53f94c4e6462fafe403419e91a683abc3', Skeleton: '75843729c7315f759c9aceac381fc54dad5a7c5f',
  ErrorState: '675dca62bfbffbffa21d62786332c662de12d3ec', MenuItem: '9d9aa032df9e8458af73d9a41a4ec26e920ecd5d',
};
const ICONS = {
  Plus: '68812e5d9131616ec7eed5434e859c2c5964b654', Sparkle: 'da004e22bde17f52cfdde81cff36fbe74e1e106f',
  Download: '3aefeac9dbab1f5f04e121fbcf782fcf50703bbe', Message: 'f0c597b6724756589d3ce620fdc3d17438903f93',
  Check: '53bbdeed87fdc0e5190faf0710e45afdf4721d6a', Lock: '1133c7dd3b1d3a36e051c3ad34bf3ab8d50daca5',
  Retry: '1a17deebd15337df2a341f985245133b25d022df', Eye: '247cb0854a8a1d83e354533c0be98e8ccd2fca73',
  Search: '13471101d7cf75ae58855fbb9f2a178299ec9500', ChevronRight: '9f6a0ae78a25dd8aa615f9d8977d8a501b7b3425',
  ChevronDown: 'b3a541a9dda4ef51d9e7cf68e11f00ff46873910', Globe: '1b6ec44b824e2a112091314a7989f64eae871b40',
  Close: '2dd81a44aed2c6d999b11c5514ddfbd6a6372004', User: 'f3f0e3315ca77b4eb480d6f2058ebe580b8ceea0',
  Clock: 'a70efe28c6dfd262e02647422944a7a529f1f0f3', Copy: '3e2a9ef8738bf469de3dda6eceb93bcdfe4ef364',
  List: 'b8adc13071532ec753da937769313374c2a364ce', Shield: '48fdc198c934f3185f4991f5a8c0ec5146b4ac24',
};

await Promise.all([
  ...['Regular', 'Medium', 'SemiBold'].map(s => figma.loadFontAsync({ family: 'Geist', style: s })),
  ...['Regular', 'Medium', 'SemiBold'].map(s => figma.loadFontAsync({ family: 'Readex Pro', style: s })),
  ...['Regular', 'Medium'].map(s => figma.loadFontAsync({ family: 'Geist Mono', style: s })),
]);
const V = {};
// Variable ids change when the library is republished; keys (the part after "VariableID:") don't
await Promise.all(Object.entries(VAR_IDS).map(async ([k, id]) => { V[k] = await figma.variables.importVariableByKeyAsync(id.split(':')[1].split('/')[0]); }));
const SETS = {}, DEFS = {}, ICON = {};
await Promise.all(Object.entries(KEYS).map(async ([k, key]) => { SETS[k] = await figma.importComponentSetByKeyAsync(key); DEFS[k] = SETS[k].componentPropertyDefinitions; }));
await Promise.all(Object.entries(ICONS).map(async ([k, key]) => { ICON[k] = await figma.importComponentByKeyAsync(key); }));

// Text styles: importStyleByKeyAsync and getStyleByIdAsync can both fail for library styles in a session
// ("Unable to create style for key …"). So T() clones a text in the section that already has the style, which keeps it.
const SAMPLE = {};
{ const secN = await figma.getNodeByIdAsync(SECTION_ID); const texts = secN.findAll(n => n.type === 'TEXT' && typeof n.textStyleId === 'string' && n.textStyleId && typeof n.fontName === 'object');
  for (const k of Object.keys(STYLES)) { const key = STYLES[k].slice(2).split(',')[0]; const hit = texts.find(t => t.textStyleId.startsWith('S:' + key + ',') && t.fontName.family !== 'Readex Pro') || texts.find(t => t.textStyleId.startsWith('S:' + key + ',')); if (hit) SAMPLE[k] = hit; } }
const LANG_COLL = 'VariableCollectionId:48118e4eebb86ae2b53991c2ef665d15126024fa/13:97', AR_MODE = '13:3'; // Language collection; mode العربية
let AR = false;
const tx = (en, ar) => (AR ? ar : en);
const created = [];
function paint(name, opacity) {
  const p = figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }, 'color', V[name]);
  return opacity == null ? p : { ...p, opacity };
}
async function T(chars, style = 'Body/S', color = 'text/primary', o = {}) {
  let t;
  if (SAMPLE[style]) { t = SAMPLE[style].clone(); figma.currentPage.appendChild(t); await figma.loadFontAsync(t.fontName); t.layoutGrow = 0; t.layoutAlign = 'INHERIT'; t.textAutoResize = 'WIDTH_AND_HEIGHT'; t.textDecoration = 'NONE'; }
  else { t = figma.createText(); await t.setTextStyleIdAsync(STYLES[style]); }
  const mono = style.startsWith('Mono') || o.mono;
  if (o.mono && !style.startsWith('Mono')) t.fontName = { family: 'Geist Mono', style: 'Regular' };
  await figma.loadFontAsync(t.fontName);
  t.characters = chars;
  // Keep the library style: Arabic frames get Readex Pro from their Language mode. In English frames, Arabic-led text takes the
  // Arabic mode on the text itself; an English sentence with an Arabic word gets Readex Pro on that run only.
  if (!AR && !mono && /[؀-ۿ]/.test(chars)) {
    const nAr = (chars.match(/[؀-ۿ]/g) || []).length, nLat = (chars.match(/[A-Za-z]/g) || []).length;
    if (nAr >= nLat) t.setExplicitVariableModeForCollection(await figma.variables.getVariableCollectionByIdAsync(LANG_COLL), AR_MODE);
    else { const re = /[؀-ۿ](?:[؀-ۿ‏\s،]*[؀-ۿ])?/g; let m; while ((m = re.exec(chars))) t.setRangeFontName(m.index, m.index + m[0].length, { family: 'Readex Pro', style: t.fontName.style }); }
  }
  t.fills = [paint(color)];
  const rtlText = o.dir === 'rtl' || (o.dir !== 'ltr' && AR && !mono);
  t.textAlignHorizontal = o.align || (rtlText ? 'RIGHT' : 'LEFT');
  if (o.strike) t.textDecoration = 'STRIKETHROUGH';
  t.name = o.name || chars.slice(0, 40);
  return t;
}
function pad(f, p) {
  const [t, r, b, l] = typeof p === 'number' ? [p, p, p, p] : p.length === 2 ? [p[0], p[1], p[0], p[1]] : p;
  f.paddingTop = t; f.paddingBottom = b;
  if (AR) { f.paddingLeft = r; f.paddingRight = l; } else { f.paddingLeft = l; f.paddingRight = r; }
}
function H(children, o = {}) {
  const f = figma.createAutoLayout('HORIZONTAL', { name: o.name || 'Row', itemSpacing: o.gap ?? 8 });
  f.fills = [];
  const kids = children.filter(Boolean);
  for (const c of (AR && !o.noflip ? kids.reverse() : kids)) f.appendChild(c);
  f.counterAxisAlignItems = o.align || 'CENTER';
  if (o.justify) f.primaryAxisAlignItems = o.justify;
  if (o.pad != null) pad(f, o.pad);
  return f;
}
function Vt(children, o = {}) {
  const f = figma.createAutoLayout('VERTICAL', { name: o.name || 'Column', itemSpacing: o.gap ?? 8 });
  f.fills = [];
  for (const c of children.filter(Boolean)) f.appendChild(c);
  f.counterAxisAlignItems = o.align || (AR ? 'MAX' : 'MIN');
  if (o.pad != null) pad(f, o.pad);
  return f;
}
// FILL width inside an auto-layout parent (wrapping text gets HEIGHT auto-resize)
function fw(n) { n.layoutSizingHorizontal = 'FILL'; if (n.type === 'TEXT') n.textAutoResize = 'HEIGHT'; return n; }
function fwAll(parent) { for (const c of parent.children) fw(c); return parent; }
function surface(f, o = {}) {
  f.fills = [paint(o.fill || 'material/group')];
  f.strokes = [paint(o.stroke || 'material/hairline')]; f.strokeWeight = 1; f.strokeAlign = 'INSIDE';
  f.cornerRadius = o.radius ?? 14;
  return f;
}
function divider() {
  const r = figma.createRectangle(); r.name = 'Divider'; r.resize(100, 1); r.fills = [paint('material/hairline')];
  return r;
}
// A grouped card: rows separated by hairlines, like the S09 groups
function card(rows, o = {}) {
  const kids = [];
  rows.filter(Boolean).forEach((r, i) => { if (i) kids.push(divider()); kids.push(r); });
  const c = Vt(kids, { name: o.name || 'Group', gap: 0, pad: o.pad ?? [0, 16] });
  surface(c, o);
  fwAll(c);
  return c;
}
async function I(name, variant = {}, props = {}) {
  const set = SETS[name], defs = DEFS[name];
  const want = { ...variant };
  if (defs.Direction && !want.Direction) want.Direction = AR ? 'RTL' : 'LTR';
  const comp = set.children.find(c => Object.entries(want).every(([k, v]) => c.variantProperties[k] === v))
    || set.children.find(c => Object.entries(variant).every(([k, v]) => c.variantProperties[k] === v)) || set.defaultVariant;
  const inst = comp.createInstance();
  const p = {};
  for (const [k, v] of Object.entries(props)) {
    const full = Object.keys(defs).find(d => d.split('#')[0] === k);
    if (!full) throw new Error(`${name} has no property ${k}`);
    p[full] = defs[full].type === 'INSTANCE_SWAP' ? ICON[v].id : v;
  }
  if (Object.keys(p).length) inst.setProperties(p);
  return inst;
}
function icon(name, size = 16) { const i = ICON[name].createInstance(); i.resize(size, size); return i; }
async function btn(label, variant = 'Secondary', size = 'SM', iconName) {
  const props = { Label: label, 'Show icon': !!iconName };
  if (iconName) props.Icon = iconName;
  return I('Button', { Variant: variant, Size: size, State: 'Default' }, props);
}
async function tag(label, tone = 'Neutral') { return I('Tag', { Tone: tone }, { Label: label }); }
async function secHead(label, action) {
  return I('SectionHeader', {}, action ? { Label: label, Action: action, 'Show action': true } : { Label: label, 'Show action': false });
}
// Input-looking box (single line) for editor fields
async function field(text, o = {}) {
  const t = await T(text, o.style || 'Body/S', o.color || 'text/primary', { dir: o.dir, mono: o.mono });
  const f = H([t], { name: o.name || 'Field', pad: [8, 10], gap: 6 });
  surface(f, { fill: 'bg/surface', stroke: o.focus ? 'border/focus' : 'border/input', radius: 8 });
  if (o.focus) f.strokeWeight = 1.5;
  fw(t);
  return f;
}
// Clone one S09 Approvals frame into the S17 section and turn it into a Languages & text screen
async function prepare(src, rowName, y, o = {}) {
  const [srcId, lang, theme, x] = src;
  AR = lang === 'ar';
  const section = await figma.getNodeByIdAsync(SECTION_ID);
  const f = (await figma.getNodeByIdAsync(srcId)).clone();
  section.appendChild(f);
  f.x = x; f.y = y;
  f.name = `S17 · Languages · ${rowName} · ${AR ? 'AR' : 'EN'} · ${theme}`;
  const bc = f.findOne(n => n.type === 'INSTANCE' && n.name === 'Breadcrumb');
  const bcDefs = Object.keys(bc.componentProperties);
  const bcRight = bc.x + bc.width;
  const crumb = o.crumb || ['Languages & text', 'اللغات والنصوص']; // [en, ar]: the breadcrumb has Current and Current AR
  bc.setProperties({ [bcDefs.find(k => k.split('#')[0] === 'Current')]: crumb[0], [bcDefs.find(k => k.split('#')[0] === 'Current AR')]: crumb[1] });
  if (AR) bc.x = bcRight - bc.width; // keep the RTL breadcrumb anchored at its start (right) edge
  const nav = f.children.find(c => c.name === 'Settings nav');
  for (const it of nav.children) if (it.type === 'INSTANCE' && it.componentProperties.State.value === 'Active') it.setProperties({ State: 'Default' });
  const appearance = nav.children[8];
  const item = appearance.clone();
  nav.insertChild(9, item);
  const labelKey = Object.keys(item.componentProperties).find(k => k.split('#')[0] === 'Label'); const labelArKey = Object.keys(item.componentProperties).find(k => k.split('#')[0] === 'Label AR');
  const iconKey = Object.keys(item.componentProperties).find(k => k.startsWith('Icon'));
  item.setProperties({ [labelKey]: 'Languages & text', [labelArKey]: 'اللغات والنصوص', [iconKey]: ICON.Message.id, State: 'Active' });
  item.name = 'Nav Item · Languages & text';
  const col = f.children.find(c => c.name === 'Column');
  if (!o.keep) for (const c of [...col.children]) c.remove();
  if (o.wide) {
    nav.visible = false;
    col.resize(1128, col.height);
    col.x = AR ? 16 : 296;
  }
  col.counterAxisAlignItems = AR ? 'MAX' : 'MIN';
  created.push(f.id);
  return { f, col, nav };
}
function add(col, ...blocks) { for (const b of blocks.filter(Boolean)) { col.appendChild(b); b.layoutSizingHorizontal = 'FILL'; if (b.type === 'TEXT') b.textAutoResize = 'HEIGHT'; } }
async function header(title, desc, right) {
  const left = Vt([await T(title, 'Title/L'), desc ? await T(desc, 'Body/S', 'text/secondary') : null], { gap: 4 });
  return H([left, right], { justify: 'SPACE_BETWEEN', align: 'MIN', name: 'Header' });
}
async function rowLabel(label, y) {
  const section = await figma.getNodeByIdAsync(SECTION_ID);
  AR = false;
  const t = await T(label, 'Title/L');
  section.appendChild(t); t.x = 80; t.y = y;
  const need = y + 60 + 900 + 160;
  if (section.height < need) section.resizeWithoutConstraints(section.width, need);
  created.push(t.id);
}
const ROW_Y = i => 290 + i * 1120; // label y; frame at +60
// Timeline: use Kind 'Step' for Diwan events ('Decision' adds a Why? link)

// ----- Added 12 November 2026 for the remaining rows (B steps 1, 2, 4; loading, error, locked, pack disabled; S09 packs) -----
// Like I(), but a value can be a pair [en, ar]: it fills both `X` and `X AR` when the component has both, else picks by language.
async function IA(name, variant = {}, props = {}) {
  const defs = DEFS[name], p = {};
  for (const [k, v] of Object.entries(props)) {
    if (!Array.isArray(v)) { p[k] = v; continue; }
    if (Object.keys(defs).some(d => d.split('#')[0] === k + ' AR')) { p[k] = v[0]; p[k + ' AR'] = v[1]; } else p[k] = tx(v[0], v[1]);
  }
  return I(name, variant, p);
}
const RLM = '‏';
const arLatin = s => (AR && /^[A-Za-z0-9#$⁦]/.test(s) ? RLM + s : s); // Arabic line that starts with Latin text
async function radio(en, ar, selected, state = 'Default') { return IA('Radio', { Selected: selected ? 'true' : 'false', State: state }, { Label: [/^[\u0600-\u06FF]/.test(en) ? '\u200E' + en : en, arLatin(ar)] }); }
// A choice card, as in B step 3: library Radio (+ tag), description lines; the chosen one is tinted
async function option(label, lines, selected, o = {}) {
  const head = H([await radio(label[0], label[1], selected), o.tag ? await tag(o.tag[0], o.tag[1]) : null], { gap: 8, name: 'Title' });
  const texts = [];
  for (const [i, l] of lines.entries()) texts.push(await T(l, i === 0 ? 'Body/S' : 'Caption', i === 0 ? 'text/secondary' : 'text/tertiary'));
  const body = texts.length ? Vt(texts, { gap: 4, name: 'Text', pad: [0, 0, 0, 28] }) : null;
  const f = Vt([head, body], { gap: 6, name: 'Option', pad: 16 });
  f.fills = [paint(selected ? 'material/selected' : 'material/group')];
  f.strokes = [selected ? paint('border/accent') : paint('material/hairline', 0.07)]; f.strokeWeight = selected ? 1.5 : 1; f.strokeAlign = 'INSIDE'; f.cornerRadius = 14;
  if (body) { fw(body); fwAll(body); }
  return f;
}
async function stepHeader(n, title, desc) {
  return Vt([await T(tx(`STEP ${n} OF 4`, `الخطوة ${n} من 4`), 'Overline', 'text/tertiary'), await T(title, 'Title/L'), desc ? await T(desc, 'Body/S', 'text/secondary') : null], { gap: 6, name: 'Header' });
}
async function stepFooter(back, next) {
  return H([back ? await btn(back, 'Ghost', 'MD') : null, await btn(next, 'Primary', 'MD')], { gap: 8, name: 'Footer', justify: AR ? 'MIN' : 'MAX' });
}
// ===== end lib =====
