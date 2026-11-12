// ===== Prototype builder lib (DIW-012) =====
// Runs through the official Figma MCP (Plugin API) in Diwan — Desktop App (hSP2B27tqrvRslqODuVMeU)
// and Diwan — iOS & iPadOS (QdwuJKU1XuAwM1mKcXFUMS).
//
// Why copies: Figma prototypes link only frames on the same page, and every flow crosses pages.
// Each flow is built on the file's "Flows & Prototype" page from copies (clone()) of the existing
// frames; nothing is drawn. Each copy records its source frame id in shared plugin data
// ('diwan', 'proto'), so the copies can be rebuilt after the source frames change: run clone()
// again for the flow and variant, then wire().
//
// While building, this function's source is stored on the file root as shared plugin data
// ('diwan', 'proto-lib') and each call loads it with:
//   const L = await (new Function('return (' + figma.root.getSharedPluginData('diwan','proto-lib') + ')'))()();
//
// Spec (see flows.js):
//   { key:'F0', title:'First run', platform:'Desktop', page:'1:12',
//     steps:[ { src:'<EN·Light source frame id>', hots:[ { node:'<EN·Light node id>' | name:'<layer name>' | frame:true,
//               to:<step index> | { step:<i>, lang:'other' }, trigger:'click'|'longpress'|'drag'|{ keys:[...] },
//               tr:'auto'|'dissolve'|'smart'|'up' } ],
//               after:{ ms:1500, to:<i> }, keys:[ { keys:[91,75], to:<i> } ] } ],
//     gap:'<what is not drawn after the last step>' }
// Variants: the EN·Light source name ends in "EN · Light"; the other three are its siblings in the
// same section with "EN · Dark", "AR · Light", "AR · Dark" (iPad: orientation stays in the name).
async function PROTO(){
const VARIANTS = [['EN','Light'],['EN','Dark'],['AR','Light'],['AR','Dark']];
const NS = 'diwan';
const vname = (name, lang, theme) => name.replace(/EN · Light$/, lang + ' · ' + theme);
const abs = n => ({ x: n.absoluteTransform[0][2], y: n.absoluteTransform[1][2] });
function relCenter(frame, n, mirror){
  const a = abs(frame), b = abs(n);
  let cx = (b.x - a.x + n.width / 2) / frame.width; const cy = (b.y - a.y + n.height / 2) / frame.height;
  if (mirror) cx = 1 - cx; return { cx, cy };
}
function pathOf(root, n){ const p = []; let c = n; while (c && c !== root){ const par = c.parent; p.unshift(par.children.indexOf(c)); c = par; } if (c !== root) throw new Error('node not in frame'); return p; }
// Plain recursion: findAll on a frame of a page that is not loaded misses layers inside slots.
function deep(n, acc = []){ if ('children' in n) for (const c of n.children){ acc.push(c); deep(c, acc); } return acc; }
function walk(root, p){ let c = root; for (const i of p){ if (!c || !('children' in c) || !c.children[i]) return null; c = c.children[i]; } return c; }
async function variantSource(enFrame, lang, theme){
  if (lang === 'EN' && theme === 'Light') return enFrame;
  const want = vname(enFrame.name, lang, theme);
  const sib = enFrame.parent.children.find(c => c.type === 'FRAME' && c.name === want);
  if (!sib) throw new Error('no variant "' + want + '" beside ' + enFrame.id);
  return sib;
}
async function hotIn(enFrame, h){
  if (h.node) { const n = await figma.getNodeByIdAsync(h.node); if (!n) throw new Error('hot ' + h.node + ' missing'); return n; }
  const n = enFrame.findOne(x => x.name === h.name); if (!n) throw new Error('hot "' + h.name + '" not in ' + enFrame.name); return n;
}
function match(enFrame, enNode, vFrame, mirror, textHint){
  if (vFrame === enFrame) return { node: enNode, d: 0 };
  const c0 = relCenter(enFrame, enNode, false);
  let cands = deep(vFrame).filter(x => x.type === enNode.type && x.name === enNode.name);
  if (textHint) cands = cands.filter(x => (x.type === 'TEXT' ? [x] : deep(x).filter(t => t.type === 'TEXT')).some(t => t.characters.includes(textHint)));
  let best = null, bd = 9;
  for (const c of cands){ const r = relCenter(vFrame, c, mirror); const d = Math.hypot(r.cx - c0.cx, r.cy - c0.cy); if (d < bd){ bd = d; best = c; } }
  if (!best) throw new Error('no match for "' + enNode.name + '" in ' + vFrame.name);
  return { node: best, d: bd };
}
async function flowsPage(spec){ const p = await figma.getNodeByIdAsync(spec.page); await figma.setCurrentPageAsync(p); return p; }
function sectionName(spec){ return spec.key + ' · ' + spec.title + ' · ' + spec.platform; }
function flowName(spec, lang, theme){ return sectionName(spec) + ' · ' + lang + ' · ' + theme; }
const GAPX = 160, GAPY = 400, PAD = 160, TOP = 240;

// Phase 1: copy the steps of one variant into the flow's section (replacing an earlier copy of that row).
async function clone(spec, lang, theme){
  const page = await flowsPage(spec);
  let sec = page.children.find(n => n.type === 'SECTION' && n.name === sectionName(spec));
  if (!sec){ sec = figma.createSection(); sec.name = sectionName(spec); page.appendChild(sec);
    const others = page.children.filter(n => n !== sec);
    sec.x = 0; sec.y = others.length ? Math.max(...others.map(n => n.y + n.height)) + 400 : 0; }
  const row = VARIANTS.findIndex(v => v[0] === lang && v[1] === theme);
  for (const n of [...sec.children]){ const d = n.getSharedPluginData(NS, 'proto'); if (d && JSON.parse(d).v === lang + ' · ' + theme) n.remove(); }
  const ens = []; for (const s of spec.steps){ const f = await figma.getNodeByIdAsync(s.src); if (!f || f.type !== 'FRAME') throw new Error('step source ' + s.src + ' missing'); ens.push(f); }
  const W = Math.max(...ens.map(f => f.width)), H = Math.max(...ens.map(f => f.height));
  const out = [], warn = [];
  let x = PAD; const y = TOP + row * (H + GAPY);
  for (let i = 0; i < spec.steps.length; i++){
    const s = spec.steps[i], E = ens[i];
    let pg = E; while (pg.type !== 'PAGE') pg = pg.parent; await pg.loadAsync(); // the source page must be loaded to match layers in slots
    const S = await variantSource(E, lang, theme);
    const hots = [];
    for (let k = 0; k < (s.hots || []).length; k++){
      if (s.hots[k].frame){ hots.push({ k, path: [], d: 0 }); continue; } // the whole frame is the hotspot
      const en = await hotIn(E, s.hots[k]);
      const m = match(E, en, S, lang === 'AR', lang === 'AR' ? s.hots[k].ar : null); // `ar`: text that tells the Arabic layer apart
      if (m.d > 0.06) warn.push('step ' + i + ' hot ' + k + ' matched at distance ' + m.d.toFixed(3) + ' in ' + S.name);
      hots.push({ k, path: pathOf(S, m.node), d: +m.d.toFixed(3) });
    }
    const c = S.clone(); sec.appendChild(c); c.x = x; c.y = y; x += c.width + GAPX;
    c.name = spec.key + ' · ' + String(i + 1).padStart(2, '0') + ' · ' + S.name;
    c.setSharedPluginData(NS, 'proto', JSON.stringify({ flow: spec.key, platform: spec.platform, v: lang + ' · ' + theme, step: i, src: S.id, hots }));
    for (const h of hots){ if (!walk(c, h.path)) warn.push('step ' + i + ' hot ' + h.k + ' path missing in copy'); }
    out.push({ step: i, src: S.id, copy: c.id });
  }
  const right = Math.max(...sec.children.map(n => n.x + n.width)) + PAD;
  const bottom = TOP + 4 * (H + GAPY);
  sec.resizeWithoutConstraints(Math.max(sec.width, right), Math.max(sec.height, bottom));
  return { section: sec.id, v: lang + ' · ' + theme, out, warn };
}

function transitionFor(from, to, tr){
  const ease = { type: 'EASE_OUT' };
  if (tr === 'up') return { type: 'MOVE_IN', direction: 'TOP', matchLayers: false, easing: ease, duration: 0.35 };
  if (tr === 'dissolve') return { type: 'DISSOLVE', easing: ease, duration: 0.25 };
  if (tr === 'smart') return { type: 'SMART_ANIMATE', easing: { type: 'EASE_IN_AND_OUT' }, duration: 0.3 };
  const a = new Set(from.children.map(n => n.name)), b = new Set(to.children.map(n => n.name));
  const inter = [...a].filter(n => b.has(n)).length, uni = new Set([...a, ...b]).size;
  const same = Math.abs(from.width - to.width) < 1 && Math.abs(from.height - to.height) < 1;
  return (same && uni && inter / uni >= 0.8) ? { type: 'SMART_ANIMATE', easing: { type: 'EASE_IN_AND_OUT' }, duration: 0.3 } : { type: 'DISSOLVE', easing: ease, duration: 0.25 };
}
function nav(dest, transition){ return { type: 'NODE', destinationId: dest.id, navigation: 'NAVIGATE', transition, preserveScrollPosition: false, resetVideoPosition: false }; }
function trig(t){
  if (!t || t === 'click') return { type: 'ON_CLICK' };
  if (t === 'longpress') return { type: 'MOUSE_DOWN', delay: 500 };
  if (t === 'drag') return { type: 'ON_DRAG' };
  if (t.keys) return { type: 'ON_KEY_DOWN', device: 'KEYBOARD', keyCodes: t.keys };
  throw new Error('trigger ' + JSON.stringify(t));
}

// Phase 2: wire every copied row of the flow, set its starting points and mark where it stops.
async function wire(spec){
  const page = await flowsPage(spec);
  const sec = page.children.find(n => n.type === 'SECTION' && n.name === sectionName(spec));
  if (!sec) throw new Error('section missing: ' + sectionName(spec));
  const rows = {};
  for (const n of sec.children){ const d = n.getSharedPluginData(NS, 'proto'); if (!d) continue; const m = JSON.parse(d); (rows[m.v] = rows[m.v] || [])[m.step] = { node: n, meta: m }; }
  const starts = (page.flowStartingPoints || []).filter(f => !f.name.startsWith(sectionName(spec) + ' · '));
  const report = [];
  for (const [lang, theme] of VARIANTS){
    const v = lang + ' · ' + theme, r = rows[v];
    if (!r || r.length !== spec.steps.length || r.some(x => !x)) { report.push(v + ': row incomplete'); continue; }
    const other = rows[(lang === 'EN' ? 'AR' : 'EN') + ' · ' + theme];
    let links = 0;
    for (let i = 0; i < spec.steps.length; i++){
      const s = spec.steps[i], F = r[i].node;
      const byNode = new Map();
      (s.hots || []).forEach((h, k) => {
        const n = walk(F, r[i].meta.hots.find(x => x.k === k).path);
        const target = typeof h.to === 'number' ? r[h.to] : (other && other[h.to.step]);
        if (!n || !target) { report.push(v + ': step ' + i + ' hot ' + k + ' unresolved'); return; }
        const list = byNode.get(n) || []; list.push({ trigger: trig(h.trigger), actions: [nav(target.node, transitionFor(F, target.node, h.tr || 'auto'))] }); byNode.set(n, list);
      });
      const own = byNode.get(F) || []; byNode.delete(F);
      for (const [n, list] of byNode){ await n.setReactionsAsync(list); links += list.length; }
      const fr = [...own];
      if (s.after) fr.push({ trigger: { type: 'AFTER_TIMEOUT', timeout: s.after.ms }, actions: [nav(r[s.after.to].node, transitionFor(F, r[s.after.to].node, s.after.tr || 'auto'))] });
      for (const k of (s.keys || [])) fr.push({ trigger: trig({ keys: k.keys }), actions: [nav(r[k.to].node, transitionFor(F, r[k.to].node, k.tr || 'auto'))] });
      await F.setReactionsAsync(fr); links += fr.length;
    }
    starts.push({ nodeId: r[0].node.id, name: flowName(spec, lang, theme) });
    const last = r[spec.steps.length - 1].node;
    try { last.annotations = spec.gap ? [{ label: 'End of the wired ' + spec.key + ' flow (DIW-012). Not drawn yet: ' + spec.gap }] : []; } catch (e) { report.push(v + ': annotation failed: ' + e.message); }
    report.push(v + ': ' + spec.steps.length + ' frames, ' + links + ' links, start ' + r[0].node.id);
  }
  page.flowStartingPoints = starts;
  return { section: sec.id, report };
}

// Check: follow every link from each starting point of the flow and list the path.
async function check(spec){
  const page = await flowsPage(spec);
  const res = [];
  for (const sp of page.flowStartingPoints.filter(f => f.name.startsWith(sectionName(spec) + ' · '))){
    const seen = new Set(), order = [], dead = [], stack = [sp.nodeId];
    while (stack.length){
      const id = stack.shift(); if (seen.has(id)) continue; seen.add(id);
      const f = await figma.getNodeByIdAsync(id); if (!f) { dead.push(id); continue; }
      order.push(f.name);
      const nodes = [f, ...deep(f).filter(n => 'reactions' in n && n.reactions && n.reactions.length)];
      for (const n of nodes) for (const re of (n.reactions || [])) for (const a of (re.actions || [re.action]).filter(Boolean)) if (a.type === 'NODE' && a.destinationId) {
        const d = await figma.getNodeByIdAsync(a.destinationId);
        if (!d) dead.push(a.destinationId); else if (!seen.has(d.id)) stack.push(d.id);
      }
    }
    res.push({ flow: sp.name, reached: order.length, dead, order });
  }
  return res;
}
return { VARIANTS, clone, wire, check, sectionName, flowName };
}
