// ===== iPad builder lib (DIW-013) =====
// Runs through the official Figma MCP (Plugin API) in Diwan — iOS & iPadOS (QdwuJKU1XuAwM1mKcXFUMS), on top of the
// iPhone lib (../../DIW-008/scripts/ios-lib.js). Both are stored on the file root as shared plugin data and loaded with:
//   const L = await (new Function('return (' + figma.root.getSharedPluginData('diwan','ios-lib') + ')'))()();
//   const P = await (new Function('return (' + figma.root.getSharedPluginData('diwan','ipad-lib') + ')'))()(L);
// iPad Pro 13": 1032 × 1376 portrait, 1376 × 1032 landscape; Split View ½ is 688 wide (⅓ uses the iPhone layout).
// One state and orientation per row; columns EN·Light, EN·Dark, AR·Light, AR·Dark at a 1536 px pitch.
// Content of each state is cloned from the matching iPhone frame (same language and theme), so copy, Arabic and
// library instances stay identical between iPhone and iPad; the iPad shell is the library Sidebar, Breadcrumb,
// Toolbar Search, Pause Button and Ask Diwan Button.
async function IPAD(L){
const { T, H, Vt, I, ic, paint, fwAll, created, COLS, COLOR, LANG, tx } = L;
L.addKeys({ Sidebar:'cf11b9d874f2ccc453c02353846f61294d7150a7', Crumb:'28de8b09a07e4fb4f9d980b255f690daaa578c0e', AskBtn:'96922126041920cd2c7db6f04dedbf3c82783367', PauseBtn:'f5ad34cf7adfb6a868c8ebe05d0f3901a74125ed', TSearch:'29287a8432aa743dfeaf5ea50365bb3ac6386412', SideHead:'86cf7e2a7cb28871bb44aa1e9d313413cc3c1de9', ColumnRail:'26242729d32cf6dfebd765d68f8681f282f65b45' });
const AR = () => L.isAR();
const IPX = [80, 1616, 3152, 4688];
const ICOLS = COLS.map((c, i) => [c[0], c[1], IPX[i]]);
const IROW_Y = i => 290 + i * 1600;
async function ipadSection(name, title, sub) {
  let s = figma.currentPage.children.find(n => n.type === 'SECTION' && n.name === name);
  if (!s) {
    const others = figma.currentPage.children; const y = others.length ? Math.max(...others.map(n => n.y + n.height)) + 400 : 0;
    s = figma.createSection(); s.name = name; s.x = 0; s.y = y; s.resizeWithoutConstraints(6224, 300);
    L.mode(false, 'Light'); const t = await T(title, 'Title/L'); s.appendChild(t); t.x = 80; t.y = 80;
    const d = await T(sub, 'Body/S', 'ts'); s.appendChild(d); d.x = 80; d.y = 120; d.resize(5900, d.height); d.textAutoResize = 'HEIGHT';
    for (const [l, th, x] of ICOLS) { const c = await T(`${l === 'en' ? 'EN' : 'AR'} · ${th}`, 'Caption Strong', 'tt'); s.appendChild(c); c.x = x; c.y = 200; }
  }
  return s;
}
async function ipadRow(s, i, label) { L.mode(false, 'Light'); const y = IROW_Y(i); const old = s.findChild(n => n.name === `Row ${i}`); if (old) old.remove(); const t = await T(label, 'Title/M'); t.name = `Row ${i}`; s.appendChild(t); t.x = 80; t.y = y; const need = y + 60 + 1376 + 200; if (s.height < need) s.resizeWithoutConstraints(s.width, need); created.push(t.id); }
// The library Status Bar, Device=iPad (published 12 November 2026): 24 pt, no island, stretched to the frame width.
async function ipadStatus(f, onDark) {
  const s = await I('StatusBar', {Device: 'iPad', Style: onDark ? 'On dark' : 'Default'}); f.appendChild(s); s.name = 'Status Bar';
  s.resize(f.width, 24); s.x = 0; s.y = 0;
}
// One iPad frame. orient 'L' or 'P', or a number (Split View width). Re-running replaces the frame of the same name.
async function ipad(s, i, col, name, orient, o={}) {
  const [lang, th, x] = col; L.mode(lang === 'ar', th); const ar = AR();
  const [w, h] = orient === 'L' ? [1376, 1032] : orient === 'P' ? [1032, 1376] : [orient, o.h || 1032];
  const oname = orient === 'L' ? 'Landscape' : orient === 'P' ? 'Portrait' : (o.oname || `${w} wide`);
  const fname = `${name} · ${oname} · ${ar ? 'AR' : 'EN'} · ${th}`;
  const old = s.findChild(n => n.name === fname); if (old) old.remove();
  const f = figma.createFrame(); s.appendChild(f); f.name = fname; f.resize(w, h); f.x = x + (o.dx || 0); f.y = IROW_Y(i) + 60; f.cornerRadius = 24; f.clipsContent = true;
  f.setExplicitVariableModeForCollection(COLOR, COLOR.modes.find(m => m.name === th).modeId);
  f.setExplicitVariableModeForCollection(LANG, LANG.modes.find(m => (ar ? /عرب|Arab/ : /English/).test(m.name)).modeId);
  f.fills = [paint('canvas')];
  if (!o.plain) for (const [n, c, ex, ey, ew, eh] of [['Violet',{r:.702,g:.42,b:.961},-160,-220,760,620],['Blue',{r:.294,g:.278,b:.902},w-400,-260,640,520],['Cyan',{r:.133,g:.827,b:.933},-220,h-500,700,560]]) { const e = figma.createEllipse(); f.appendChild(e); e.name = `Aurora · ${n}`; e.resize(ew, eh); e.x = ar ? w - ex - ew : ex; e.y = ey; e.fills = [{type:'SOLID', color:c}]; e.opacity = 0.3; e.effects = [{type:'LAYER_BLUR', radius:140, visible:true}]; }
  if (!o.noStatus) await ipadStatus(f, o.dark);
  created.push(f.id); return f;
}
// Home indicator, then the status bars brought to the front (the Sidebar is added after them)
async function ipadHome(f, onDark) { const hI = await I('HomeInd', {Style: onDark ? 'On dark' : 'Default'}); f.appendChild(hI); hI.x = (f.width - hI.width) / 2; hI.y = f.height - 34; for (const n of f.children.filter(c => c.name === 'Status Bar')) f.appendChild(n); return hI; }
// Set component properties on any instance (nested ones too) by short name; [en, ar] pairs fill "X AR" when present
async function props(inst, map) { const cp = inst.componentProperties, p = {}; const full = k => Object.keys(cp).find(d => d.split('#')[0] === k);
  for (const [k, v] of Object.entries(map)) { const fk = full(k); if (!fk) throw new Error(`${inst.name} has no property ${k}`);
    if (cp[fk].type === 'INSTANCE_SWAP') { p[fk] = (await ic(v)).id; continue; }
    if (Array.isArray(v)) { const fa = full(k + ' AR'); if (fa) { p[fk] = v[0]; p[fa] = v[1]; } else p[fk] = AR() ? v[1] : v[0]; } else p[fk] = v; }
  inst.setProperties(p); return inst; }
// The library Sidebar on the start side, without the Mac window controls. Inbox is a navigation item.
const NAV = [['Home','الرئيسية','Home'],['Inbox','الوارد','Inbox'],['Board','اللوحة','Board'],['Usage','الاستهلاك','Usage'],['Settings','الإعدادات','Settings']];
async function sidebar(f, o={}) {
  const sb = await I('Sidebar', {Mode: o.collapsed ? 'Collapsed' : 'Expanded'}); f.appendChild(sb);
  sb.resize(sb.width, f.height - 16); sb.y = 8; sb.x = AR() ? f.width - 8 - sb.width : 8;
  const wc = sb.findOne(n => n.name === 'Window controls'); if (wc) wc.visible = false;
  const navs = sb.findAll(n => n.type === 'INSTANCE' && n.name === 'Nav Item');
  for (let k = 0; k < navs.length && k < NAV.length; k++) {
    const [en, ar, icn] = NAV[k]; const isInbox = en === 'Inbox';
    await props(navs[k], {Label: [en, ar], Icon: icn, State: o.nav === en ? 'Active' : 'Default', 'Show count': isInbox && !!o.inbox});
    if (isInbox && o.inbox) { const cb = navs[k].findOne(n => n.type === 'INSTANCE' && /Count/.test(n.name)); if (cb) await props(cb, {Count: String(o.inbox)}); }
  }
  const ws = sb.findOne(n => n.type === 'INSTANCE' && n.name === 'Workspace Switcher'); if (ws) await props(ws, {Name: ['Work','العمل'], Meta: o.paused ? ['2 projects · paused','مشروعان · متوقفة مؤقتًا'] : ['2 projects · 3 running','مشروعان · 3 قيد التشغيل'], Initial: ['W','ع']});
  const projs = sb.findAll(n => n.type === 'INSTANCE' && n.name === 'Project Item');
  if (projs[0]) await props(projs[0], {State: o.project === 'Ajrly' ? 'Active' : 'Default', Running: '2', 'Show running': !o.paused});
  if (projs[1]) await props(projs[1], {State: 'Default', Running: '1', 'Show running': !o.paused});
  const runners = sb.findAll(n => n.type === 'INSTANCE' && n.name === 'Runner Item'); if (runners[0]) await props(runners[0], {Name: 'MacBook Pro'});
  return sb;
}
// Toolbar along the content's top edge: Breadcrumb at the start; Search (when wide), Pause all and Ask Diwan at the end.
async function toolbar(f, x0, x1, o={}) {
  const ar = AR(); const res = {};
  if (o.crumbs) { const c = await I('Crumb', {}, {'Level 1': o.crumbs[0], 'Level 2': o.crumbs[1], Current: o.crumbs[2]}); f.appendChild(c); c.y = 44; c.x = ar ? x1 - c.width : x0; res.crumb = c; }
  const kids = [];
  if (o.search) kids.push(await I('TSearch', {}, {Placeholder: ['Search or ask Diwan…','ابحث أو اسأل ديوان…'], 'Show shortcut': false}));
  if (o.pause !== false) kids.push(await I('PauseBtn', {State: o.pause || 'Running'}));
  if (o.ask !== false) kids.push(await I('AskBtn'));
  for (const k of (o.extra || [])) kids.push(k);
  if (kids.length) { const a = H(kids, {gap: 8, name: 'Toolbar actions'}); f.appendChild(a); a.y = 37; a.x = ar ? x0 : x1 - a.width; res.actions = a; }
  return res;
}
// Sidebar + toolbar. Returns the content box (x0..x1 in canvas coordinates, whatever the direction) and its top.
async function shell(f, o={}) {
  const sb = o.noSidebar ? null : await sidebar(f, o);
  const ar = AR(); const sw = sb ? sb.width + 32 : 24; const x0 = ar ? 24 : sw, x1 = ar ? f.width - sw : f.width - 24;
  const tb = o.noToolbar ? {} : await toolbar(f, x0, x1, o);
  return {sb, tb, x0, x1, cw: x1 - x0, y0: o.noToolbar ? 56 : 100};
}
// Column x positions in reading order (mirrored in Arabic) for the given widths inside box.x0..box.x1
function cols(box, widths, gap=24) { const ar = AR(); const xs = []; let x = ar ? box.x1 : box.x0; for (const w of widths) { if (ar) { xs.push(x - w); x -= w + gap; } else { xs.push(x); x += w + gap; } } return xs; }
// A fixed-width vertical column of nodes at x, y; children fill its width unless listed in o.keep
function column(f, x, y, w, kids, o={}) { const c = Vt(kids, {name: o.name || 'Column', gap: o.gap ?? 20}); f.appendChild(c); c.resize(w, Math.max(c.height, 1)); c.counterAxisSizingMode = 'FIXED'; c.primaryAxisSizingMode = 'AUTO'; c.x = x; c.y = y; for (const k of c.children) { if (!(o.keep || []).includes(k)) { k.layoutSizingHorizontal = 'FILL'; if (k.type === 'TEXT') k.textAutoResize = 'HEIGHT'; } } return c; }
async function pageHead(en, ar, sEn, sAr) { const k = [await T(tx(en, ar), 'Large', 'tp', {name: 'Title'})]; if (sEn) k.push(await T(tx(sEn, sAr), 'Body/S', 'ts', {name: 'Subtitle'})); const v = Vt(k, {gap: 4, name: 'Page title'}); return v; }
// The matching iPhone frame of a section for the current language and theme, and clones of its parts
async function phoneFrame(sectionId, state) { const s = await figma.getNodeByIdAsync(sectionId); const nm = `${state} · ${AR() ? 'AR' : 'EN'} · ${L.theme()}`; const pf = s.children.find(n => n.type === 'FRAME' && n.name.endsWith(nm) && n.name.includes(' · ' + state + ' · ')); if (!pf) throw new Error('no iPhone frame ' + nm + ' in ' + sectionId); return pf; }
function part(pf, name, deep) { const n = deep ? pf.findOne(x => x.name === name) : pf.children.find(x => x.name === name); if (!n) throw new Error('no part ' + name + ' in ' + pf.name); const c = n.clone(); c.visible = true; return c; }
// Trailing panel (Assistant, task detail): opaque surface, radius 18
function panel(f, x, y, w, h, name='Trailing panel') { const p = figma.createAutoLayout('VERTICAL', {name, itemSpacing: 0}); f.appendChild(p); p.resize(w, h); p.primaryAxisSizingMode = 'FIXED'; p.counterAxisSizingMode = 'FIXED'; p.x = x; p.y = y; p.fills = [paint('surface')]; p.strokes = [paint('hair')]; p.strokeWeight = 1; p.strokeAlign = 'INSIDE'; p.cornerRadius = 18; p.clipsContent = true; p.counterAxisAlignItems = AR() ? 'MAX' : 'MIN'; return p; }
function iscrim(f, o=0.32) { const r = figma.createRectangle(); r.name = 'Scrim'; r.resize(f.width, f.height); r.fills = [{type:'SOLID', color:{r:0,g:0,b:0}, opacity:o}]; f.appendChild(r); return r; }
// Centred sheet: the library Bottom Sheet, Presentation=Form sheet (600 wide, all corners rounded, no grabber), content laid over its slot
async function formSheet(f, detent, p, kids, o={}) {
  if (!o.noScrim) iscrim(f, 0.3);
  const sh = await I('Sheet', {Presentation: 'Form sheet', Detent: detent}, p); f.appendChild(sh);
  const t = sh.findOne(n => n.type === 'TEXT' && n.name === 'Title'); const sp = sh.findOne(n => n.name === 'spacer'); if (sp) sp.visible = false; t.layoutGrow = 1; t.textAutoResize = 'HEIGHT';
  const cont = sh.findOne(n => n.name === 'Content'); cont.fills = []; cont.strokes = []; for (const k of cont.children) k.visible = false;
  const acts = sh.children[sh.children.length - 1];
  if (o.hideActions) acts.visible = false;
  if (o.noFaceId) { const ic0 = acts.findOne(n => n.type === 'INSTANCE' && n.name === 'Icon'); if (ic0) ic0.visible = false; }
  if (o.noSecondary) acts.children[1].visible = false;
  sh.x = Math.round((f.width - sh.width) / 2); sh.y = Math.round((f.height - sh.height) / 2);
  let c = null; if (kids && kids.length) { c = Vt(kids, {gap: 12, name: 'Sheet content'}); f.appendChild(c); c.resize(sh.width - 40, c.height); c.counterAxisSizingMode = 'FIXED'; c.x = sh.x + 20; c.y = sh.y + cont.y; fwAll(c); for (const k of c.children) if (k.type === 'FRAME' && k.layoutMode === 'VERTICAL') fwAll(k); }
  return {sh, c, cont}; }
// Collapsed board column: the library Column Rail
async function columnRail(nameEn, nameAr, count, h, drop) { const r = await I('ColumnRail', {State: drop ? 'Drop target' : 'Default'}, {Name: nameEn, 'Name AR': nameAr}); r.resize(44, h); const cb = r.findOne(n => n.type === 'INSTANCE' && n.name === 'Count'); if (cb) await props(cb, {Count: String(count)}); r.name = `Collapsed column · ${nameEn}`; return r; }
return { ICOLS, IROW_Y, ipadSection, ipadRow, ipadStatus, ipad, ipadHome, props, sidebar, toolbar, shell, cols, column, pageHead, phoneFrame, part, panel, iscrim, formSheet, columnRail, NAV };
}
// ===== end iPad lib =====
