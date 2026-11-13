// ===== Flow-state composer (DIW-012) =====
// Draws the states the flows were missing, in EN·Light · EN·Dark · AR·Light · AR·Dark, only from what the
// files already hold: each new frame is a copy of an existing frame of the same variant, with text set
// (through component properties where a layer is bound to one), library instances copied in from other
// existing frames, and layers removed. Nothing is drawn by hand and no style is detached.
// Stored on each file root as shared plugin data ('diwan', 'compose-lib'); load with
//   const C = await (new Function('return (' + figma.root.getSharedPluginData('diwan','compose-lib') + ')'))()();
//
// make({ page, section, name, base, ops, W?, H? }) builds one row (four variants) in the named section of the
// page (created below the page's other sections if missing) and returns the frame ids and any op that found
// nothing to change. `base` is the EN·Light frame id; `name` ends without the variant ("S16 · Why blocked").
// ops (applied in order to each variant copy):
//   { t:'text', in?:'<layer name>' | sel, EN:[[from,to],…], AR:[[from,to],…] }  exact text first, else substring
//   { t:'props', sel, EN:{prop:value}, AR:{…} }                         instance properties by exact name
//   { t:'copy', from:'<EN·Light frame id>', sel, into?:sel, at?:n, replace?:sel }  copy a layer from the same
//        variant of another frame into this one (or replace a layer)
//   { t:'remove', sel } · { t:'hide', sel } · { t:'show', sel }
//   { t:'width', sel:{ name }, below:<px>, w:<px>, lang? }  widen wrapping texts narrower than `below` (Arabic bubbles)
//   sel = { name, in?, text?, nth? }; `in` limits the search to the first layer with that name ; text matches a descendant TEXT (EN or AR string) to tell layers apart.
async function COMPOSE(){
const VARIANTS = [['EN','Light'],['EN','Dark'],['AR','Light'],['AR','Dark']];
const NS = 'diwan';
function deep(n, acc = []){ if ('children' in n) for (const c of n.children){ acc.push(c); deep(c, acc); } return acc; }
async function loadPage(n){ let p = n; while (p.type !== 'PAGE') p = p.parent; await p.loadAsync(); return p; }
function sib(f, l, t){
  if (l === 'EN' && t === 'Light') return f;
  const want = f.name.replace(/EN · Light$/, l + ' · ' + t);
  const s = f.parent.children.find(c => c.type === 'FRAME' && c.name === want);
  if (!s) throw new Error('no "' + want + '"'); return s;
}
function texts(n){ return deep(n).filter(x => x.type === 'TEXT').map(x => x.characters); }
function pick(root, sel, lang){
  if (!sel) return root;
  if (sel.in){ root = pick(root, { name: sel.in }, lang); if (!root) return null; }
  let c = deep(root).filter(n => n.name === sel.name);
  if (sel.text){ const want = typeof sel.text === 'string' ? sel.text : sel.text[lang]; c = c.filter(n => (n.type === 'TEXT' ? [n.characters] : texts(n)).some(s => s.includes(want))); }
  return c[sel.nth || 0] || null;
}
async function setText(t, s){
  const ref = t.componentPropertyReferences && t.componentPropertyReferences.characters;
  if (ref){ let a = t.parent; while (a && !(a.type === 'INSTANCE' && a.componentProperties && a.componentProperties[ref])) a = a.parent; if (a){ a.setProperties({ [ref]: s }); return; } }
  const fonts = t.characters.length ? t.getRangeAllFontNames(0, t.characters.length) : [t.fontName];
  for (const f of fonts) if (f !== figma.mixed) await figma.loadFontAsync(f);
  t.characters = s;
}
function propKey(inst, name){ return Object.keys(inst.componentProperties).find(k => k.split('#')[0] === name); }
async function apply(F, op, lang, theme, miss){
  if (op.t === 'text'){
    const scope = op.in ? pick(F, typeof op.in === 'string' ? { name: op.in } : op.in, lang) : F;
    if (!scope){ miss.push('scope ' + JSON.stringify(op.in)); return; }
    for (const [a, b] of (op[lang] || [])){
      const all = deep(scope).filter(n => n.type === 'TEXT' && n.visible !== false);
      let hit = all.filter(n => n.characters === a);
      if (hit.length){ for (const n of hit) await setText(n, b); continue; }
      hit = all.filter(n => n.characters.includes(a));
      if (hit.length){ for (const n of hit) await setText(n, n.characters.split(a).join(b)); continue; }
      miss.push(lang + ' text "' + a.slice(0, 40) + '"');
    }
  } else if (op.t === 'props'){
    const n = pick(F, op.sel, lang); if (!n){ miss.push('props sel ' + op.sel.name); return; }
    const vals = Object.assign({}, op.ALL || {}, op[lang] || {}), set = {};
    for (const [k, v] of Object.entries(vals)){ const key = propKey(n, k); if (key) set[key] = v; else miss.push('prop ' + k + ' on ' + n.name); }
    n.setProperties(set);
  } else if (op.t === 'copy'){
    const src = await figma.getNodeByIdAsync(op.from); await loadPage(src);
    const sv = sib(src, lang, theme); const node = pick(sv, op.sel, lang); if (!node){ miss.push('copy sel ' + op.sel.name); return; }
    const c = node.clone();
    if (op.replace){ const r = pick(F, op.replace, lang); if (!r){ miss.push('replace ' + op.replace.name); c.remove(); return; }
      const par = r.parent, i = par.children.indexOf(r); par.insertChild(i, c);
      if (par.layoutMode === 'NONE' || !par.layoutMode || c.layoutPositioning === 'ABSOLUTE'){ c.x = r.x; c.y = r.y; }
      r.remove();
    } else {
      const into = op.into ? pick(F, op.into, lang) : F; if (!into){ miss.push('into ' + op.into.name); c.remove(); return; }
      if (op.at === undefined) into.appendChild(c); else into.insertChild(op.at, c);
      if (!into.layoutMode || into.layoutMode === 'NONE'){ const ab = node.absoluteTransform, fb = sv.absoluteTransform; c.x = ab[0][2] - fb[0][2]; c.y = ab[1][2] - fb[1][2]; }
    }
  } else if (op.t === 'width'){
    // text inside a bubble or card that kept a too-narrow fixed width: give it the width the English frame uses
    const ns = deep(F).filter(n => n.name === op.sel.name).flatMap(b => deep(b)).filter(n => n.type === 'TEXT' && n.textAutoResize === 'HEIGHT' && n.width < op.below);
    for (const n of ns){ n.resize(op.w, n.height); n.textAutoResize = 'HEIGHT'; }
    if (!ns.length && op.lang === lang) miss.push('width: nothing below ' + op.below);
  } else if (op.t === 'remove' || op.t === 'hide' || op.t === 'show'){
    const n = pick(F, op.sel, lang); if (!n){ miss.push(op.t + ' ' + op.sel.name); return; }
    if (op.t === 'remove') n.remove(); else n.visible = op.t === 'show';
  } else throw new Error('op ' + op.t);
}
async function section(pageId, name){
  const page = await figma.getNodeByIdAsync(pageId); await figma.setCurrentPageAsync(page);
  let sec = page.children.find(n => n.type === 'SECTION' && n.name === name);
  if (!sec){ sec = figma.createSection(); sec.name = name; page.appendChild(sec);
    const others = page.children.filter(n => n !== sec);
    sec.x = others.length ? Math.min(...others.map(n => n.x)) : 0;
    sec.y = others.length ? Math.max(...others.map(n => n.y + n.height)) + 400 : 0; }
  return sec;
}
const FONTS = [['Geist',['Regular','Medium','SemiBold','Bold']],['Readex Pro',['Regular','Medium','SemiBold','Bold']],['Geist Mono',['Regular','Medium']]];
async function make(spec){
  for (const [fam, styles] of FONTS) for (const st of styles) { try { await figma.loadFontAsync({ family: fam, style: st }); } catch (e) {} }
  const sec = await section(spec.page, spec.section);
  const E = await figma.getNodeByIdAsync(spec.base); if (!E) throw new Error('base ' + spec.base); await loadPage(E);
  const W = E.width, H = E.height, GX = 120, GY = 280, X0 = 80, Y0 = 200;
  // replace an earlier build of this row
  let oldY = null;
  for (const n of [...sec.children]) if (n.getSharedPluginData(NS, 'state') === spec.name){ oldY = oldY === null ? n.y : Math.min(oldY, n.y); n.remove(); }
  const ys = sec.children.filter(n => n.getSharedPluginData(NS, 'state')).map(n => n.y + n.height);
  const row = oldY !== null ? null : ys.length;
  const rowY = oldY !== null ? oldY : (ys.length ? Math.max(...ys) + GY : Y0);
  const out = [];
  for (let v = 0; v < 4; v++){
    const [lang, theme] = VARIANTS[v]; const S = sib(E, lang, theme);
    const F = S.clone(); sec.appendChild(F);
    F.x = X0 + v * (W + GX); F.y = rowY;
    F.name = spec.name + ' · ' + lang + ' · ' + theme;
    F.setSharedPluginData(NS, 'state', spec.name); F.setSharedPluginData(NS, 'state-base', S.id);
    const miss = [];
    for (const op of spec.ops) await apply(F, op, lang, theme, miss);
    out.push({ v: lang + ' · ' + theme, id: F.id, miss });
  }
  const right = Math.max(...sec.children.map(n => n.x + n.width)) + X0, bottom = Math.max(...sec.children.map(n => n.y + n.height)) + Y0;
  sec.resizeWithoutConstraints(Math.max(sec.width, right), Math.max(sec.height, bottom));
  return { section: sec.id, row, out };
}
return { VARIANTS, make, deep, texts, pick, sib, loadPage, setText };
}
