// DIW-776 · Settings modal row. Run with use_figma on the Desktop App file (hSP2B27tqrvRslqODuVMeU).
// Clones the four S09 "Appearance" frames into a new row and composes the modal from parts already in the file:
// the Scrim and effect style of the "Confirm Auto" dialog, Nav Item and Toolbar Search instances, library icons,
// colour variables and text styles. Nothing is drawn with raw colours. It is not idempotent: it adds a row each run.
const page = await figma.getNodeByIdAsync('1:8');
await figma.setCurrentPageAsync(page);
const section = await figma.getNodeByIdAsync('113:188');
await Promise.all([
  ...['Regular', 'Medium', 'SemiBold'].map(s => figma.loadFontAsync({ family: 'Geist', style: s })),
  ...['Regular', 'Medium'].map(s => figma.loadFontAsync({ family: 'Readex Pro', style: s })),
  ...['Regular', 'Medium'].map(s => figma.loadFontAsync({ family: 'Geist Mono', style: s })),
]);
const VAR = {
  group: 'VariableID:e7aea2a37944ff166402c77b2ecc7ca30eeb95fb/58:28',
  hairline: 'VariableID:70a3ecd7fce22f061c8f341141c17bd139a0aa36/58:23',
  subtle: 'VariableID:e062bb6c034a9926ea43c9c1edf5e84738f4446e/2:219',
  textPrimary: 'VariableID:ab695e92e633805147c7c139258a4d6424c32d91/2:321',
  textTertiary: 'VariableID:995819353eb1ecfc2e75fffd88e5dcd383d60f7e/96:60',
};
const V = {};
for (const [k, id] of Object.entries(VAR)) V[k] = await figma.variables.getVariableByIdAsync(id);
const paint = v => figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }, 'color', v);
const STYLE = { titleM: 'S:ca723c51f186cdcb5d4ac90a7c08545c77adeb61,13:141', overline: 'S:85bdfffb025adf2d63241893fa62e7a1261915cb,13:239' };
const KEYS = { Close: '2dd81a44aed2c6d999b11c5514ddfbd6a6372004', User: 'f3f0e3315ca77b4eb480d6f2058ebe580b8ceea0', Shield: '48fdc198c934f3185f4991f5a8c0ec5146b4ac24', Globe: '1b6ec44b824e2a112091314a7989f64eae871b40', Sparkle: 'da004e22bde17f52cfdde81cff36fbe74e1e106f', Eye: '247cb0854a8a1d83e354533c0be98e8ccd2fca73', Lock: '1133c7dd3b1d3a36e051c3ad34bf3ab8d50daca5', List: 'b8adc13071532ec753da937769313374c2a364ce', Message: 'f0c597b6724756589d3ce620fdc3d17438903f93', Key: 'c54ef538a7e8d00a2fb1a290692df4e4ec205a06', Flask: 'c6beade7704fa7e38a973a527d8e5f400ac23761' };
const IC = {};
for (const [k, key] of Object.entries(KEYS)) IC[k] = await figma.importComponentByKeyAsync(key);
const SRC = [['114:135521', 'en', 'Light'], ['114:136214', 'en', 'Dark'], ['114:136540', 'ar', 'Light'], ['114:136986', 'ar', 'Dark']];
const CONFIRM = { 'en-Light': '113:5212', 'en-Dark': '113:5765', 'ar-Light': '113:6317', 'ar-Dark': '113:7000' };
const T = {
  en: { title: 'Settings', search: 'Search settings', heading: 'Appearance', you: 'YOU', ws: 'WORKSPACE',
    youItems: ['Account', 'Sign-in and security', 'Appearance', 'Language', 'Keyboard', 'Assistant', 'Notifications', 'Notch', 'Preview features'],
    wsItems: ['Autonomy and policy', 'Agents and runs', 'Accounts', 'Machines and keys', 'Skills and connections', 'Projects', 'Privacy and data', 'Activity log'] },
  ar: { title: 'الإعدادات', search: 'ابحث في الإعدادات', heading: 'المظهر', you: 'أنت', ws: 'مساحة العمل',
    youItems: ['الحساب', 'تسجيل الدخول والأمان', 'المظهر', 'اللغة', 'لوحة المفاتيح', 'المساعد', 'الإشعارات', 'الشريط', 'الميزات التجريبية'],
    wsItems: ['الاستقلالية والسياسات', 'الوكلاء والتشغيلات', 'الحسابات', 'الأجهزة والمفاتيح', 'المهارات والاتصالات', 'المشاريع', 'الخصوصية والبيانات', 'سجل النشاط'] },
};
// Icons the old settings nav already uses, read from the untouched source frame (index = old nav order).
const srcNav0 = (await figma.getNodeByIdAsync('114:135521')).children.find(n => n.name === 'Settings nav').children.filter(n => n.type === 'INSTANCE');
const old = srcNav0.map(n => { const i = n.findOne(x => x.type === 'INSTANCE'); return i ? i.mainComponent : null; });
const ICONS = [IC.User, IC.Shield, IC.Eye, IC.Globe, IC.List, IC.Sparkle, old[3], IC.Message, IC.Flask, old[0], old[4], IC.Key, old[7], old[5], old[6], IC.Lock, old[9]];
const rowY = Math.round(section.height) + 20;
section.resizeWithoutConstraints(section.width, section.height + 1040);
const created = [];
const XS = [80, 1640, 3200, 4760];
let xi = 0;
for (const [id, lang, theme] of SRC) {
  const f = (await figma.getNodeByIdAsync(id)).clone();   // a clone of a section child lands on the page: move it back
  section.appendChild(f);
  f.x = XS[xi++]; f.y = rowY;
  f.name = `S09 · Settings · Modal · Appearance · ${lang.toUpperCase()} · ${theme}`;
  const rtl = lang === 'ar', t = T[lang];
  const nav = f.children.find(n => n.name === 'Settings nav');
  const col = f.children.find(n => n.name === 'Column');
  const toolbar = f.children.find(n => n.name === 'Toolbar actions');
  const toggle = f.children.find(n => n.name === 'Sidebar toggle');
  f.children.find(n => n.name === 'Breadcrumb').visible = false;
  const confirm = await figma.getNodeByIdAsync(CONFIRM[`${lang}-${theme}`]);
  const scrim = confirm.children.find(n => n.name === 'Scrim').clone();
  f.appendChild(scrim); scrim.x = 0; scrim.y = 0;
  const modal = figma.createAutoLayout('HORIZONTAL', { name: 'Settings modal' });
  f.appendChild(modal);
  modal.resize(1040, 780); modal.primaryAxisSizingMode = 'FIXED'; modal.counterAxisSizingMode = 'FIXED';
  modal.x = 200; modal.y = 60; modal.cornerRadius = 22; modal.clipsContent = true;
  modal.fills = [paint(V.group)]; modal.strokes = [paint(V.hairline)]; modal.strokeWeight = 1;
  await modal.setEffectStyleIdAsync(confirm.children.find(n => n.name === 'Dialog').effectStyleId);
  const list = figma.createAutoLayout('VERTICAL', { name: 'Section list', itemSpacing: 2 });
  list.paddingLeft = list.paddingRight = 12; list.paddingTop = 16; list.paddingBottom = 12; list.fills = [paint(V.subtle)];
  const content = figma.createAutoLayout('VERTICAL', { name: 'Content', itemSpacing: 8 });
  content.paddingLeft = content.paddingRight = 28; content.paddingTop = 16; content.paddingBottom = 24; content.fills = [];
  if (rtl) { modal.appendChild(content); modal.appendChild(list); } else { modal.appendChild(list); modal.appendChild(content); }
  list.resize(264, 780); list.layoutSizingHorizontal = 'FIXED'; list.layoutSizingVertical = 'FILL';
  content.layoutSizingHorizontal = 'FILL'; content.layoutSizingVertical = 'FILL';
  const label = async (chars, styleId, v, pad) => {
    const w = figma.createAutoLayout('VERTICAL', { name: 'Label' });
    list.appendChild(w); w.layoutSizingHorizontal = 'FILL'; w.fills = [];
    w.paddingLeft = w.paddingRight = 8; w.paddingTop = pad[0]; w.paddingBottom = pad[1];
    const n = figma.createText(); w.appendChild(n);
    await n.setTextStyleIdAsync(styleId); n.characters = chars; n.fills = [paint(v)];
    n.textAlignHorizontal = rtl ? 'RIGHT' : 'LEFT'; n.layoutSizingHorizontal = 'FILL';
  };
  await label(t.title, STYLE.titleM, V.textPrimary, [0, 10]);
  const search = toolbar.children.find(n => n.name === 'Toolbar Search').clone();
  list.appendChild(search); search.layoutSizingHorizontal = 'FILL';
  const navKids = nav.children.filter(n => n.type === 'INSTANCE');   // [8] is the Active one in the Appearance frames
  let k = 0;
  const item = (text, selected) => {
    const n = (selected ? navKids[8] : navKids[0]).clone();
    list.appendChild(n); n.layoutSizingHorizontal = 'FILL';
    n.setProperties({ 'Label#9:4': text, 'Icon#9:8': ICONS[k++].id });
  };
  await label(t.you, STYLE.overline, V.textTertiary, [12, 4]);
  t.youItems.forEach((l, i) => item(l, i === 2));
  await label(t.ws, STYLE.overline, V.textTertiary, [12, 4]);
  t.wsItems.forEach(l => item(l, false));
  const top = figma.createAutoLayout('HORIZONTAL', { name: 'Close row' });
  content.appendChild(top); top.layoutSizingHorizontal = 'FILL'; top.fills = [];
  top.primaryAxisAlignItems = rtl ? 'MIN' : 'MAX';
  const close = toggle.clone(); top.appendChild(close); close.name = 'Close';
  close.findOne(n => n.type === 'INSTANCE').swapComponent(IC.Close);
  content.appendChild(col); col.layoutSizingHorizontal = 'FILL';
  nav.remove();
  created.push(f.id);
}
// Second pass, in a later call (properties of fresh clones cannot be read in the call that made them):
//   search.setProperties({ 'Placeholder#83:44': t.search });
//   every FRAME wider than 700 inside `col` whose parent is a vertical auto-layout: layoutSizingHorizontal = 'FILL';
//   the first TEXT in col › Header: characters = t.heading.
return { createdNodeIds: created, mutatedNodeIds: [section.id], rowY };
