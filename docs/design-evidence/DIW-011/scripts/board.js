// ===== S02 Board + S03 Task detail (web) builder (DIW-011) =====
// Stored as shared plugin data ('diwan','web-board'); loaded after the lib like the Home builder.
// xl: five columns fill the width between the Backlog and Done rails. l, m: 248 px columns that scroll sideways (the
// viewport clips them). s: a column pager (tabs with counts) over one column. Task detail is an end-edge sheet over the
// board (a scrim on m), full screen on s. Moving a task: drag on xl–m, a Move to menu on s (touch).
function BOARDB(L){
const { T, H, Vt, fw, fwAll, spacer, surface, card, I, setP, cap, count, glass, icon, frame, shell, section, rowLabel, page, overlay, overPanel, dialogLayer, menu, tx, isAR, bp, paint } = L;
L.addKeys({ SideHead:'86cf7e2a7cb28871bb44aa1e9d313413cc3c1de9', KV:'8a3800e8b8b471498456db310f864d97ce296b19', Criterion:'6a9337a7467732337eaadf3ca6be738cde4c0b61' });
const ROWS = [
  ['Default', 'Default: columns with WIP, blocked, handoff and awaiting-you cards; the dispatcher strip'],
  ['Task detail', 'Task detail open (S03): a question for you; end-edge sheet, full screen on 390'],
  ['Moving a task', 'Moving a task: drag to the Backlog rail (an allowed target) on 1440–768; Move to menu on 390, system-owned columns disabled'],
  ['Backlog open', 'Backlog open, In progress over its WIP limit'],
  ['Loading', 'Loading: skeleton cards'],
  ['Empty', 'Empty project: start with your first feature'],
  ['Paused', 'Project paused: banner with Resume project'],
];
const COLN = { backlog:['Backlog','المهام المؤجلة'], ready:['Ready','جاهزة'], prog:['In progress','قيد التنفيذ'], review:['Review','المراجعة'], qa:['QA','ضمان الجودة'], await:['Awaiting you','بانتظارك'], done:['Done','مكتملة'] };
const ACT = { 'AJR-147':['Writing tests…','يكتب الاختبارات…'], 'AJR-149':['Reading the codebase…','يقرأ الشيفرة…'], 'AJR-150':['Writing the email template…','يكتب قالب البريد…'], 'AJR-144':['Collecting evidence…','يجمع الأدلة…'], 'AJR-151':['Writing the email template…','يكتب قالب البريد…'] };
const AGENT = { Builder:['Builder','المنفّذ'], Reviewer:['Reviewer','المراجِع'], QA:['QA','ضمان الجودة'] };
const CARDS = {
  'AJR-151': ['Queued', 'Email receipt template', 'قالب إيصال البريد', ['frontend','email'], 'Builder'],
  'AJR-152': ['Queued', 'Admin refunds report', 'تقرير الاسترداد للمشرف', ['backend'], 'Builder'],
  'AJR-153': ['Blocked', 'Webhook retries with backoff', 'إعادة محاولة webhooks بفواصل متزايدة', ['backend','api'], 'Builder'],
  'AJR-147': ['Running', 'Refund rules for partial cancellations', 'قواعد الاسترداد للإلغاء الجزئي', ['backend','payments'], 'Builder'],
  'AJR-149': ['Handoff', 'Availability calendar API', 'واجهة تقويم التوفّر', ['api'], 'Builder'],
  'AJR-150': ['Running', 'Invoice emails', 'إرسال الفواتير بالبريد', ['backend','email'], 'Builder'],
  'AJR-139': ['In review', 'Booking list pagination', 'ترقيم صفحات قائمة الحجوزات', ['frontend'], 'Reviewer'],
  'AJR-144': ['Running', 'Guest checkout flow', 'الدفع دون تسجيل', ['frontend','payments'], 'QA'],
  'AJR-142': ['Needs you', 'Booking cancellation with refund rules', 'إلغاء الحجز مع قواعد الاسترداد', ['backend','migration'], 'Builder'],
  'AJR-154': ['Not ready', 'Partner payouts export', 'تصدير مستحقات الشركاء', ['backend'], 'Builder'],
  'AJR-155': ['Queued', 'Booking reminders by SMS', 'تذكير بالحجوزات عبر الرسائل النصية', ['backend'], 'Builder'],
  'AJR-156': ['Queued', 'Audit trail for refunds', 'سجل تدقيق لعمليات الاسترداد', ['backend'], 'Builder'],
};
async function taskCard(id, o={}) {
  const [st, en, ar, tags, ag] = CARDS[id];
  const c = await I('TaskCard', {State: o.state || st}, {ID: id, Title: [en, ar]});
  const tg = c.findAll(n => n.type === 'INSTANCE' && n.name === 'Tag'); for (let i = 0; i < tg.length; i++) { if (tags[i]) await setP(tg[i], {Label: tags[i]}); else tg[i].visible = false; }
  const a = c.findOne(n => n.type === 'INSTANCE' && n.name === 'agent'); if (a) await setP(a, {'Agent name': AGENT[ag]});
  // Texts the library leaves unbound or with old copy: Handoff ID/title, the review line ("PR"), activity lines
  const put = async (name, val) => { for (const t of c.findAll(n => n.type === 'TEXT' && n.name === name)) { await figma.loadFontAsync(t.fontName); t.characters = val; } };
  const st0 = o.state || st;
  if (st0 === 'Handoff') { await put('id', id); await put('title', tx(en, ar)); }
  if (st0 === 'In review') { for (const t of c.findAll(n => n.type === 'TEXT' && /PR #|طلب التغيير #/.test(n.characters))) { await figma.loadFontAsync(t.fontName); t.characters = tx('Change request #46 · 2 comments', 'طلب التغيير ‎#46 · تعليقان'); } }
  if (ACT[id] && (st0 === 'Running' || st0 === 'Handoff' || st0 === 'Dragging')) await put('activity text', tx(ACT[id][0], ACT[id][1]));
  return c;
}
async function colHead(key, n, o={}) { return I('ColHead', {State: o.state || (key === 'await' ? 'Awaiting you' : 'Normal')}, {Name: COLN[key], Count: String(n), 'Show WIP': !!o.wip, 'WIP label': o.wip ? [o.wip, o.wip] : ['', '']}); }
async function rail(key) { const r = await I('ColumnRail', {State: 'Default'}, {Name: COLN[key]}); return r; }
async function column(key, n, ids, o={}) {
  const kids = [await colHead(key, n, o)];
  if (o.loading) { for (let i = 0; i < (ids.length || 2); i++) kids.push(await I('Skeleton', {Shape: 'Card'})); }
  else for (const id of ids) kids.push(await taskCard(id));
  const c = Vt(kids, {gap: 8, name: `Column · ${COLN[key][0]}`}); fwAll(c);
  return c;
}
// Board header: project title, project tabs, filters, Plan a feature / Add item
async function header(o={}) {
  const k = bp();
  const title = H([await T(tx('Ajrly', 'أجرلي'), 'Title/M'), await icon('ChevronDown', 16, 'icon')], {gap: 4, name: 'Project'});
  const tabs = []; for (const [en, ar, sel] of [['Board','اللوحة',true],['List','القائمة'],['Specifications','المواصفات'],['Security','الأمان'],['Operations','العمليات']]) tabs.push(await I('Tab', {Selected: sel ? 'True' : 'False', State: 'Default'}, {Label: tx(en, ar), 'Show count': false}));
  const tabRow = H(tabs, {gap: 2, name: 'Project tabs'});
  const plan = k === 's' ? null : await cap(['Plan a feature…', 'تخطيط ميزة…'], 'Glass', 'MD');
  const add = k === 's' ? await glass('Plus', 'MD') : await cap(['Add item', 'إضافة عنصر'], o.empty ? 'Glass' : 'Prominent', 'MD');
  const chips = []; for (const [en, ar] of [['Label','التصنيف'],['Agent','الوكيل'],['Priority','الأولوية']]) chips.push(await I('Chip', {Type: 'Suggested', State: 'Default'}, {Label: [en, ar]}));
  const chipRow = H(chips, {gap: 6, name: 'Filters'});
  let rows;
  if (k === 'xl' || k === 'l') { const r1 = H([title, tabRow, spacer(), plan, add], {gap: 12, name: 'Header'}); r1.children.find(c => c.name === 'Flex').layoutGrow = 1; rows = [r1, chipRow]; }
  else { const r1 = H([title, spacer(), k === 's' ? await cap(['Plan a feature…', 'تخطيط ميزة…'], 'Glass', 'MD') : plan, add], {gap: 8, name: 'Header'}); r1.children.find(c => c.name === 'Flex').layoutGrow = 1; const tv = H([tabRow], {gap: 0, name: 'Tabs viewport'}); tv.clipsContent = true; rows = [r1, tv, chipRow]; }
  const h = Vt(rows, {gap: 10, name: 'Board header'}); for (const r of h.children) if (r.name !== 'Filters') r.layoutSizingHorizontal = 'FILL';
  return h;
}
function sets(state) {
  if (state === 'Backlog open') return [['backlog', 12, ['AJR-154','AJR-155','AJR-156']], ['ready', 3, ['AJR-151','AJR-152','AJR-153'], {wip:'3/10'}], ['prog', 3, ['AJR-147','AJR-149','AJR-150'], {wip:'3/2', state:'WIP exceeded'}], ['review', 1, ['AJR-139'], {wip:'1/4'}], ['qa', 1, ['AJR-144'], {wip:'1/4'}], ['awaitRail'], ['doneRail']];
  if (state === 'Empty') return [['backlogRail'], ['ready', 0, []], ['prog', 0, []], ['review', 0, []], ['qa', 0, []], ['await', 0, []], ['doneRail']];
  return [['backlogRail'], ['ready', 3, ['AJR-151','AJR-152','AJR-153'], {wip:'3/10'}], ['prog', 2, ['AJR-147','AJR-149'], {wip:'2/3'}], ['review', 1, ['AJR-139'], {wip:'1/4'}], ['qa', 1, ['AJR-144'], {wip:'1/4'}], ['await', 1, ['AJR-142']], ['doneRail']];
}
async function columns(state, o={}) {
  const k = bp(); const kids = [];
  for (const [key, n, ids, co] of sets(state)) {
    if (key.endsWith('Rail')) { const r = await rail(key.replace('Rail', '')); kids.push(r); continue; }
    const c = await column(key, n, ids, {...(co || {}), loading: o.loading}); kids.push(c);
  }
  const row = H(kids, {gap: 8, name: 'Columns', align: 'MIN'});
  for (const c of row.children) { if (c.name.startsWith('Column ·')) { if (k === 'xl') { c.layoutSizingHorizontal = 'FILL'; c.minWidth = 176; } else { c.resize(248, c.height); c.layoutSizingHorizontal = 'FIXED'; } } else c.layoutSizingVertical = 'FILL'; }
  const vp = H([row], {gap: 0, name: 'Board viewport', align: 'MIN'}); vp.clipsContent = true; if (isAR()) vp.primaryAxisAlignItems = 'MAX';
  return {vp, row};
}
// s: column pager
async function pager(state, o={}) {
  const sel = state === 'Backlog open' ? 'backlog' : state === 'Moving a task' ? 'ready' : 'prog';
  const order = state === 'Backlog open' ? [['backlog',12],['ready',3],['prog',3],['review',1],['qa',1],['await',1],['done',24]] : [['backlog',12],['ready', state === 'Empty' ? 0 : 3],['prog', state === 'Empty' ? 0 : 2],['review', state === 'Empty' ? 0 : 1],['qa', state === 'Empty' ? 0 : 1],['await', state === 'Empty' ? 0 : 1],['done',24]];
  const tabs = []; let start = order.findIndex(x => x[0] === sel) - 1; if (start < 0) start = 0;
  for (const [key, n] of order.slice(start)) tabs.push(await I('Tab', {Selected: key === sel ? 'True' : 'False', State: 'Default'}, {Label: tx(COLN[key][0], COLN[key][1]), 'Show count': true, Count: String(n)}));
  const tv = H([H(tabs, {gap: 2, name: 'Column tabs'})], {gap: 0, name: 'Column pager'}); tv.clipsContent = true; if (isAR()) tv.primaryAxisAlignItems = 'MAX';
  const s0 = sets(state).find(x => x[0] === sel) || ['prog', 2, ['AJR-147','AJR-149'], {wip:'2/3'}];
  const col = await column(sel, s0[1], s0[2], {...(s0[3] || {}), loading: o.loading});
  return {tv, col};
}
async function dispatcher() { return I('Disp', {State: 'Collapsed'}, {Key: 'AJR-151', Target: ['Builder · Codex', 'المنفّذ · Codex']}); }
// Task detail sheet (S03): question for you
async function taskSheet() {
  const k = bp();
  const sh = figma.createAutoLayout('VERTICAL', {name: 'Task sheet', itemSpacing: 0}); surface(sh, {fill: 'surface', stroke: 'hair', radius: k === 's' ? 0 : 20, shadow: 'Shadow/MD'}); sh.clipsContent = true;
  sh.resize(k === 's' ? 390 : (k === 'm' ? 560 : (k === 'l' ? 520 : 600)), 100); sh.counterAxisSizingMode = 'FIXED';
  const hd = await I('SideHead', {}, {Key: 'AJR-142', Title: [' ', ' ']}); sh.appendChild(hd); hd.layoutSizingHorizontal = 'FILL';
  const meta = H([await I('Status', {Status: 'Needs you'}), await I('Tag', {Tone: 'Warning'}, {Label: tx('High priority', 'أولوية عالية')}), await I('Tag', {Tone: 'Neutral'}, {Label: tx('Size M', 'الحجم M')})], {gap: 6, name: 'Meta'});
  const title = await T(tx('Booking cancellation with refund rules', 'إلغاء الحجز مع قواعد الاسترداد'), 'Title/M');
  const tabs = []; for (const [en, ar, sel, n] of [['Overview','نظرة عامة',true],['Diff','الفرق'],['Runs','التشغيلات',false,'4'],['Activity','النشاط']]) tabs.push(await I('Tab', {Selected: sel ? 'True' : 'False', State: 'Default'}, {Label: tx(en, ar), 'Show count': !!n, ...(n ? {Count: n} : {})}));
  const tabRow = H(tabs, {gap: 2, name: 'Tabs'});
  const q = await I('Question', {State: 'Waiting'}, {Context: ['Builder · AJR-142', 'المنفّذ · AJR-142'], Question: ['Should cancellation keep the booking with a cancelled status, or delete it?', 'هل يبقى الحجز الملغى محفوظًا بحالة «ملغى»، أم يُحذف؟'], Answer: ['Keep it as cancelled', 'إبقاؤه بحالة «ملغى»'], Receipt: ['Answer sent to the agent', 'أُرسلت الإجابة إلى الوكيل']});
  const desc = await T(tx('Let guests cancel a booking and get the refund the property’s rules allow: a full refund up to 48 hours before check-in, a pro-rata refund after check-in, and nothing for no-shows.', 'يتيح للضيف إلغاء حجزه واسترداد ما تسمح به قواعد العقار: استرداد كامل حتى 48 ساعة قبل موعد الوصول، واسترداد نسبي بعد الوصول، ولا استرداد عند عدم الحضور.'), 'Body/S', 'tp');
  const crit = [H([await T(tx('Acceptance criteria', 'معايير القبول'), 'Body/M Strong'), await T(tx('3/5 met', '3/5 مستوفاة'), 'Caption', 'ts')], {gap: 8, name: 'Criteria head'})];
  for (const [en, ar, ev, met] of [['Full refund when cancelled 48 hours or more before check-in', 'استرداد كامل عند الإلغاء قبل 48 ساعة أو أكثر من موعد الوصول', 'refund_full_spec', true], ['Partial cancellations are refunded pro rata', 'يُحسب الاسترداد في الإلغاء الجزئي بالتناسب', 'refund_partial_spec', true], ['No refund for no-shows', 'لا استرداد عند عدم الحضور', 'no_show_spec', true], ['Cancelled bookings are kept with a cancelled status', 'تبقى الحجوزات الملغاة محفوظة بحالة «ملغى»', ['Not yet', 'ليس بعد'], false], ['The API returns the refund amount and the reason', 'تُرجع الواجهة مبلغ الاسترداد وسببه', ['Not yet', 'ليس بعد'], false]])
    crit.push(await I('Criterion', {Met: met ? 'true' : 'false'}, {Criterion: [en, ar], 'Evidence label': Array.isArray(ev) ? ev : [ev, ev]}));
  const cc = Vt(crit, {gap: 4, name: 'Acceptance criteria'}); fwAll(cc); cc.children[0].layoutSizingHorizontal = 'HUG';
  const det = [await T(tx('Details', 'التفاصيل'), 'Body/M Strong')];
  for (const [en, ar, ven, var_, kind] of [['Agent','الوكيل','Builder · Codex','المنفّذ · Codex','Text'],['Branch','الفرع','agent/ajr-142','agent/ajr-142','Text'],['Change request','طلب التغيير','#48','‎#48','Link'],['Cost','التكلفة','$1.84 · 4 runs · 2 providers','‏‎$1.84 · 4 تشغيلات · مزوّدان','Text']])
    det.push(await I('KV', {Kind: kind, Layout: 'Inline'}, {Label: [en, ar], 'Value Text': [ven, var_], 'Value Link': [ven, var_], 'Show unit': false, 'Show icon': false, 'Show action': false}));
  const dd = Vt(det, {gap: 2, name: 'Details'}); fwAll(dd); dd.children[0].layoutSizingHorizontal = 'HUG';
  const body = Vt([meta, title, tabRow, q, desc, cc, dd], {gap: 16, name: 'Body', pad: [16, 24, 24, 24]}); body.clipsContent = true;
  sh.appendChild(body); body.layoutSizingHorizontal = 'FILL'; body.layoutSizingVertical = 'FILL';
  for (const c of [q, desc, cc, dd, title]) c.layoutSizingHorizontal = 'FILL'; title.textAutoResize = 'HEIGHT'; desc.textAutoResize = 'HEIGHT';
  return sh;
}
async function build(s, k, i, col, state) {
  const o = { loading: state === 'Loading', empty: state === 'Empty', paused: state === 'Paused' };
  const f = await frame(s, k, i, col, `S02 · Board · ${state}`);
  const sh = await shell(f, {nav: 'Board', project: 'Ajrly', crumbs: [['Work','العمل'], ['Ajrly','أجرلي'], ['Board','اللوحة']], title: ['Board', 'اللوحة'], inbox: 3, fill: true, gap: 12});
  const c = sh.content;
  const hd = await header(o); c.appendChild(hd); hd.layoutSizingHorizontal = 'FILL';
  if (o.paused) { const b = await I('Banner', {Tone: 'Warning'}, {Title: ['Ajrly is paused', 'المشروع أجرلي متوقف مؤقتًا'], Body: ['Agents finish their current step, then wait. Ready items stay in the queue.', 'يُكمل الوكلاء خطوتهم الحالية ثم ينتظرون. تبقى العناصر الجاهزة في قائمة الانتظار.'], 'Show body': true, 'Show action': true, 'Action label': ['Resume project', 'استئناف المشروع'], 'Show dismiss': false}); c.appendChild(b); b.layoutSizingHorizontal = 'FILL'; }
  let area;
  if (k === 's') {
    const p = await pager(state, o); c.appendChild(p.tv); p.tv.layoutSizingHorizontal = 'FILL';
    area = Vt([p.col], {gap: 0, name: 'Column area'}); area.clipsContent = true; c.appendChild(area); area.layoutSizingHorizontal = 'FILL'; area.layoutSizingVertical = 'FILL'; p.col.layoutSizingHorizontal = 'FILL';
    if (o.empty) p.col.visible = true;
  } else {
    const {vp, row} = await columns(state, o); c.appendChild(vp); vp.layoutSizingHorizontal = 'FILL'; vp.layoutSizingVertical = 'FILL'; if (k === 'xl') row.layoutSizingHorizontal = 'FILL'; row.layoutSizingVertical = 'FILL'; area = vp;
  }
  if (o.empty) { const e = await I('Empty', {Type: 'Default'}, {Title: ['Start with your first feature', 'ابدأ بأول ميزة'], Body: ['Describe it in a sentence. The Planner breaks it into tasks that agents can pick up.', 'صِفها في جملة واحدة، وسيقسّمها المخطِّط إلى مهام يتولّاها الوكلاء.'], Action: ['Plan a feature', 'تخطيط ميزة']}); const ly = overlay(f, 'Empty layer', {main: 'CENTER', cross: 'CENTER', pad: [k === 's' ? 180 : 140, 16, 16, k === 's' ? 16 : (k === 'xl' ? 296 : 96)]}); ly.appendChild(e); if (k === 's') e.layoutSizingHorizontal = 'FILL'; }
  if (!o.empty && !o.paused && !o.loading) { const d = await dispatcher(); c.appendChild(d); if (k === 's') d.layoutSizingHorizontal = 'FILL'; }
  if (state === 'Task detail') { const ts = await taskSheet(); overPanel(f, ts, {scrim: k === 'm', top: k === 's' ? 0 : 60}); }
  if (state === 'Moving a task') {
    if (k === 's') {
      const m = await menu([['Move to Backlog', 'نقل إلى المهام المؤجلة', 'List'], ['In progress · only agents move tasks here', 'قيد التنفيذ · لا ينقل المهام إليها إلا الوكلاء', 'Lock', 'Disabled'], '-', ['Open task', 'فتح المهمة', 'External'], ['Ask Diwan about it', 'سؤال ديوان عنها', 'Sparkle']], 358);
      const hdr = await T(tx('Move AJR-151 · Ready', 'نقل ‏AJR-151 · جاهزة'), 'Caption Strong', 'ts');
      const wrap = Vt([hdr, m], {gap: 8, name: 'Move to', pad: [12, 4, 4, 4]}); surface(wrap, {fill: 'surface', stroke: 'hair', radius: 16, shadow: 'Shadow/MD'}); fwAll(wrap); hdr.layoutSizingHorizontal = 'HUG'; L.pad(hdr.parent, [12, 16, 4, 16]); m.effects = []; m.strokes = [];
      dialogLayer(f, wrap);
    } else {
      const d = await taskCard('AJR-151', {state: 'Dragging'}); f.appendChild(d); d.layoutPositioning = 'ABSOLUTE'; d.resize(k === 'xl' ? 200 : 236, d.height); d.rotation = isAR() ? 2 : -2;
      const bl = area.findAll(n => n.type === 'INSTANCE' && n.name === 'Column Rail').find(r => r.findAll(t => t.type === 'TEXT').some(t => /Backlog|المهام المؤجلة/.test(t.characters))); await setP(bl, {State: 'Drop target'}); const bb = bl.absoluteBoundingBox, fb = f.absoluteBoundingBox;
      d.x = isAR() ? bb.x - fb.x - d.width + 30 : bb.x - fb.x + 14; d.y = bb.y - fb.y + 140;
      const src = area.findOne(n => n.name === 'Column · Ready').children[1]; src.opacity = 0.35;
    }
  }
  return f;
}
async function row(i, k, cols=[0,1,2,3]) {
  await page('03 · Board (responsive)');
  const s = await section('S02 · Board', k, 'S02 · Board', 'Web, responsive. 1440: five columns fill the width between the Backlog and Done rails. 1024 and 768: 248 px columns that scroll sideways. 390: a column pager over one column; Move to replaces drag. Task detail (S03) is an end-edge sheet (full screen on 390). Library parts only; EN/AR × Light/Dark; Arabic reads right to left.');
  await rowLabel(s, k, i, `${i + 1} · ${ROWS[i][1]}`);
  const ids = []; for (const col of cols) ids.push((await build(s, k, i, col, ROWS[i][0])).id);
  return ids;
}
return { row, ROWS };
}
// ===== end board =====
