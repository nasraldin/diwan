// DIW-777 / DIW-778 · Settings sections inside the modal. Run with use_figma on the Desktop App file.
// Prepend `const DATA = [...]; const ROW0 = <row index>; const EXPECT_H = <section height before>;` then this file.
// Each DATA entry: { key, nav, en: { h, s, groups: [[header, [[label, desc, control]...]]...] }, ar: {...} }
// control: ['t',1|0] toggle · ['s',value] select · ['b',label] button · ['v',text] value · ['m',mode] mode menu · ['g',[a,b,c],index] segmented · null
const page = await figma.getNodeByIdAsync('1:8'); await figma.setCurrentPageAsync(page);
const section = await figma.getNodeByIdAsync('113:188');
if (Math.round(section.height) !== EXPECT_H) throw new Error('section height is ' + section.height);
await Promise.all([...['Regular', 'Medium', 'SemiBold'].map(s => figma.loadFontAsync({ family: 'Geist', style: s })), ...['Regular', 'Medium'].map(s => figma.loadFontAsync({ family: 'Readex Pro', style: s })), ...['Regular', 'Medium'].map(s => figma.loadFontAsync({ family: 'Geist Mono', style: s }))]);
const KEYS = { Toggle: '3b6ff2a6a2a7886fe82a0c78dd3a193ae8a23406', Select: 'c2176360352cf75eeb10db33d6f20c8cd83bb623', Header: 'a1c801be9e48252d4775c4e032a2a3d7bdb05379', Seg3: '5d2e8b691cf8cecc005c70b4777ea00dc0787d79', Capsule: 'f0f13dddd1a08acd6aece9ce1704bd7df274ad70', Mode: '95be641a1b9793118337a54dfaf5dff4a942e3dc' };
const S = {}; for (const [k, key] of Object.entries(KEYS)) S[k] = await figma.importComponentSetByKeyAsync(key);
const make = (set, name) => { const c = set.children.find(x => x.name === name); if (!c) throw new Error('no variant ' + set.name + ' / ' + name); return c.createInstance(); };
const setP = (inst, set, props) => { const defs = set.componentPropertyDefinitions; const p = {}; for (const [k, v] of Object.entries(props)) { const real = Object.keys(defs).find(d => d.split('#')[0] === k); if (real) p[real] = v; } inst.setProperties(p); };
const MODE_LABEL = { Auto: ['Auto', 'تلقائي'], Notify: ['Notify', 'أبلغ'], Ask: ['Ask', 'اسأل'], Off: ['Off', 'إيقاف'] };
const SRC = [['210:16675', 'en', 'Light'], ['210:16980', 'en', 'Dark'], ['210:17283', 'ar', 'Light'], ['210:17588', 'ar', 'Dark']];
const XS = [80, 1640, 3200, 4760];
section.resizeWithoutConstraints(section.width, section.height + 1040 * DATA.length);
const out = {};
for (let di = 0; di < DATA.length; di++) {
  const D = DATA[di]; out[D.key] = [];
  for (let vi = 0; vi < 4; vi++) {
    const [id, lang, theme] = SRC[vi]; const rtl = lang === 'ar', t = D[lang], dir = rtl ? 'RTL' : 'LTR';
    const f = (await figma.getNodeByIdAsync(id)).clone(); section.appendChild(f); f.x = XS[vi]; f.y = EXPECT_H + 20 + di * 1040;
    f.name = `S09 · Settings · Modal · ${D.key} · ${lang.toUpperCase()} · ${theme}`;
    const modal = f.children.find(n => n.name === 'Settings modal');
    const list = modal.children.find(n => n.name === 'Section list'); const content = modal.children.find(n => n.name === 'Content');
    const col = content.children.find(n => n.name === 'Column');
    const head = col.children.find(n => n.name === 'Header').children.find(n => n.name === 'Column');
    const [hT, sT] = head.children.filter(n => n.type === 'TEXT');
    const g0 = col.findOne(n => n.name === 'Group'); const texts = g0.findAll(n => n.type === 'TEXT');
    const labelT = texts[0]; const descT = texts[texts.length - 1]; const sepT = g0.findOne(n => n.type === 'RECTANGLE');
    // selected section
    const navs = list.children.filter(n => n.type === 'INSTANCE' && n.name === 'Nav Item');
    const navSet = navs[0].mainComponent.parent;
    if (D.nav !== 2) { navs[2].swapComponent(navSet.children.find(c => c.name === `State=Default, Direction=${dir}, Mode=Expanded`)); navs[D.nav].swapComponent(navSet.children.find(c => c.name === `State=Active, Direction=${dir}, Mode=Expanded`)); }
    const txt = (src, chars, parent, fill) => { const n = src.clone(); parent.appendChild(n); n.characters = chars; n.textAlignHorizontal = rtl ? 'RIGHT' : 'LEFT'; if (fill) { n.layoutSizingHorizontal = 'FILL'; n.textAutoResize = 'HEIGHT'; } else { n.textAutoResize = 'WIDTH_AND_HEIGHT'; } return n; };
    const hw = figma.createAutoLayout('VERTICAL', { name: 'Heading', itemSpacing: 4 }); content.appendChild(hw); hw.layoutSizingHorizontal = 'FILL'; hw.fills = [];
    txt(hT, t.h, hw, true); txt(sT, t.s, hw, true);
    const body = figma.createAutoLayout('VERTICAL', { name: 'Sections', itemSpacing: 8 }); content.appendChild(body); body.layoutSizingHorizontal = 'FILL'; body.fills = []; body.paddingTop = 8;
    for (const [header, rows] of t.groups) {
      if (header) { const h = make(S.Header, `Direction=${dir}`); body.appendChild(h); h.layoutSizingHorizontal = 'FILL'; setP(h, S.Header, { 'Label': header, 'Label AR': header, 'Show action': false }); }
      const g = figma.createAutoLayout('VERTICAL', { name: 'Group' }); body.appendChild(g); g.layoutSizingHorizontal = 'FILL';
      g.fills = g0.fills; g.strokes = g0.strokes; g.strokeWeight = g0.strokeWeight; g.cornerRadius = 14; g.clipsContent = true; g.paddingLeft = g.paddingRight = 16;
      rows.forEach(([label, desc, ctl], ri) => {
        const r = figma.createAutoLayout('HORIZONTAL', { name: 'Row', itemSpacing: 16 }); g.appendChild(r); r.layoutSizingHorizontal = 'FILL'; r.fills = [];
        r.paddingTop = r.paddingBottom = 12; r.counterAxisAlignItems = 'CENTER'; r.minHeight = 48;
        const c = figma.createAutoLayout('VERTICAL', { name: 'Column', itemSpacing: 2 }); c.fills = [];
        let k = null;
        if (ctl) {
          const [type, a, b] = ctl;
          if (type === 't') k = make(S.Toggle, `On=${a ? 'True' : 'False'}, Direction=${dir}, State=Default`);
          else if (type === 's') { k = make(S.Select, `State=Default, Direction=${dir}`); setP(k, S.Select, { 'Value': a, 'Value AR': a, 'Show icon': false }); }
          else if (type === 'b') { k = make(S.Capsule, `Variant=Glass, Size=MD, Direction=${dir}, State=Default`); setP(k, S.Capsule, { 'Label': a, 'Label AR': a, 'Show key': false }); }
          else if (type === 'm') { k = make(S.Mode, `Mode=${a}, Direction=${dir}, State=Default`); setP(k, S.Mode, { 'Label': MODE_LABEL[a][rtl ? 1 : 0], 'Label AR': MODE_LABEL[a][1] }); }
          else if (type === 'g') { k = make(S.Seg3, `Selected=${['First', 'Second', 'Third'][b]}, State=Default`); const labels = rtl ? a : a; setP(k, S.Seg3, { 'Label 1': labels[0], 'Label 2': labels[1], 'Label 3': labels[2] }); }
          else if (type === 'v') { k = descT.clone(); k.characters = a; k.textAutoResize = 'WIDTH_AND_HEIGHT'; }
        }
        if (rtl) { if (k) r.appendChild(k); r.appendChild(c); } else { r.appendChild(c); if (k) r.appendChild(k); }
        c.layoutSizingHorizontal = 'FILL';
        txt(labelT, label, c, true); if (desc) txt(descT, desc, c, true);
        if (ri < rows.length - 1) { const s = sepT.clone(); g.appendChild(s); s.layoutSizingHorizontal = 'FILL'; }
      });
    }
    col.remove();
    out[D.key].push(f.id);
  }
}
return { out, newHeight: section.height };
