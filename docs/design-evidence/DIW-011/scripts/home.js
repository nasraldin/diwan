// ===== S01 Home (web) builder (DIW-011) =====
// Stored as shared plugin data ('diwan','web-home'); loaded after the lib:
//   const L = await (new Function('return (' + figma.root.getSharedPluginData('diwan','web-lib') + ')'))()();
//   const HOME = (new Function('return (' + figma.root.getSharedPluginData('diwan','web-home') + ')'))()(L);
//   await HOME.row(i, bpk);   // builds the four language/theme frames of row i at breakpoint bpk
// Layout per breakpoint: xl main column + 320 rail side by side; below 1200 one column, the rail's groups follow the main
// column (l, m: the two account meters side by side).
function HOMEB(L){
const { T, H, Vt, fw, fwAll, grow, spacer, surface, card, I, setP, cap, count, head, btn, glass, icon, frame, shell, section, rowLabel, page, overlay, drawer, dialogLayer, tx, isAR, bp } = L;
const ROWS = [
  ['Default', 'Default'],
  ['Answered', 'Question answered inline (count 3 → 2)'],
  ['All clear', 'All clear: nothing needs you'],
  ['Paused', 'Paused: banner, paused runs, Resume'],
  ['Offline', 'Offline: last synced, reconnecting'],
  ['Pause all confirm', 'Pause all: confirm dialog (bottom sheet on 390)'],
  ['Loading', 'Loading: skeletons, not spinners'],
  ['Navigation', 'Navigation: collapsed by the toggle on 1440; open over the content on 1024 and 768; drawer on 390'],
];
async function meters(k) {
  const m1 = await I('Meter', {State:'Active'}, {Account: ['Claude Max · personal', '‏Claude Max · شخصي'], Used: ['42% of the 5-hour window', '‏42‎%‎ من فترة 5 ساعات'], 'Used Active AR': '‏42‎%‎ من فترة 5 ساعات', Remaining: ['≈ 2 h 40 m left', 'يتبقّى نحو ساعتين و40 دقيقة']});
  const m2 = await I('Meter', {State:'Cooling'}, {Account: ['Codex · ChatGPT Pro', 'Codex · ChatGPT Pro'], 'Used Cooling': ['Limit reached', 'بلغ الحدّ'], 'Reset note': ['Resets at 14:00', 'يُعاد التعيين عند 14:00']});
  return [m1, m2];
}
async function readyQueue() {
  const t = [['AJR-151','Email receipt template','قالب إيصال البريد'],['AJR-152','Admin refunds report','تقرير الاسترداد للمشرف'],['AJR-153','Webhook retries','إعادة محاولة webhooks']];
  const cards = []; for (const [id, en, ar] of t) cards.push(await I('TaskC', {State:'Running'}, {ID:id, Title:[en, ar]}));
  return cards;
}
async function rail(k, o) {
  const [m1, m2] = await meters(k);
  const usageHead = await T(tx('Usage today', 'استهلاك اليوم'), 'Body/M Strong');
  const meterBox = (k === 'm' || k === 'l' || o.narrow) ? H([m1, m2], {gap: 12, name: 'Meters', align: 'MIN'}) : Vt([m1, m2], {gap: 12, name: 'Meters'});
  if (k === 'm' || k === 'l' || o.narrow) { m1.layoutSizingHorizontal = 'FILL'; m2.layoutSizingHorizontal = 'FILL'; } else fwAll(meterBox);
  const rq = H([await T(tx('Ready queue', 'قائمة الجاهز'), 'Body/M Strong'), await T(tx('4 ready · next up', '4 جاهزة · التالي'), 'Caption', 'ts')], {gap: 8, name: 'Ready head', align: 'CENTER'});
  const cards = o.loading ? [await I('Skeleton', {Shape:'Row'}), await I('Skeleton', {Shape:'Row'}), await I('Skeleton', {Shape:'Row'})] : await readyQueue();
  const q = Vt(cards, {gap: 8, name: 'Ready queue'}); fwAll(q);
  if (o.loading) meterBox.remove();
  const usage = Vt([usageHead, o.loading ? Vt([await I('Skeleton', {Shape:'Card'})], {name:'Meters'}) : meterBox], {gap: 12, name: 'Usage today'}); fwAll(usage);
  const ready = Vt([rq, q], {gap: 12, name: 'Ready'}); fw(q);
  const r = Vt([usage, ready], {gap: 24, name: 'Rail'}); fwAll(r);
  return r;
}
// 390: the compact approval card does not fit, so the same content is stacked: title and context, then Deny and Approve
async function approvalS() {
  const tile = figma.createAutoLayout('HORIZONTAL', {name:'Risk', itemSpacing:0}); tile.fills = [L.paint('warnSub')]; tile.cornerRadius = 8; tile.resize(32, 32); tile.primaryAxisSizingMode = 'FIXED'; tile.counterAxisSizingMode = 'FIXED'; tile.primaryAxisAlignItems = 'CENTER'; tile.counterAxisAlignItems = 'CENTER'; tile.appendChild(await L.icon('Shield', 16, 'tw'));
  const t = await T(tx('Merge change request #48 into main', '‏دمج طلب التغيير ‎#48 في main'), 'Body/M Strong'); const cx = await T(tx('Ajrly · AJR-142 · high risk', 'أجرلي · AJR-142 · عالي الخطورة'), 'Caption', 'ts');
  const col = Vt([t, cx], {gap: 2, name: 'Text'}); fwAll(col);
  const top = H([tile, col], {gap: 12, align: 'MIN', name: 'Top'}); col.layoutSizingHorizontal = 'FILL';
  const acts = H([await btn(['Deny', 'رفض'], 'Secondary', 'SM'), await btn(['Approve', 'موافقة'], 'Primary', 'SM')], {gap: 8, name: 'Actions', justify: isAR() ? 'MIN' : 'MAX'});
  const c = card([top, acts], {name: 'Approval (390)', gap: 12, pad: 14});
  return c;
}
async function needsYou(o) {
  if (o.allClear) {
    const e = await I('Empty', {Type:'Default'}, {Title: ['Nothing needs you', 'لا شيء بانتظارك'], Body: ['3 agents are working. You’ll hear from Diwan when something needs a decision.', '3 وكلاء يعملون، وسيخبرك ديوان حين يحتاج أمرٌ إلى قرارك.'], Action: ['Open board', 'فتح اللوحة']});
    const box = Vt([await head('Needs you', 'بانتظارك', null), e], {gap: 12, name: 'Needs you'}); fwAll(box); return box;
  }
  const n = (o.answered || o.approved) ? 2 : 3;
  const capB = await cap(['Approve all low-risk', 'الموافقة على كل ما هو منخفض الخطورة'], 'Plain', 'MD');
  const h = await head('Needs you', 'بانتظارك', n, 'Attention', bp() === 's' ? null : capB);
  const a = o.approved ? null : bp() === 's' ? await approvalS() : await I('Approval', {}, {Title: ['Merge change request #48 into main', '‏دمج طلب التغيير ‎#48 في main'], Context: ['Ajrly · AJR-142 · high risk', 'أجرلي · AJR-142 · عالي الخطورة']});
  const q = await I('Question', {State: o.answered ? 'Answered' : 'Waiting'}, {Context: ['Builder · AJR-142', 'المنفّذ · AJR-142'], Question: ['Should cancellation use soft delete or hard delete?', 'هل يستخدم الإلغاء الحذف المنطقي أم الحذف النهائي؟'], Answer: ['Soft delete', 'حذف منطقي'], Receipt: ['Answer sent to the agent', 'أُرسلت الإجابة إلى الوكيل']});
  const f = await I('TaskC', {State:'Failed'}, {ID:'AJR-151', Title: ['Email receipt template · tests failed', 'قالب إيصال البريد · فشلت الاختبارات']});
  const list = Vt(o.approved ? [q, f] : o.answered ? [a, f, q] : [a, q, f], {gap: 8, name: 'Cards'}); fwAll(list);
  const kids = [h, list]; if (bp() === 's') kids.push(capB);
  const box = Vt(kids, {gap: 12, name: 'Needs you'}); fwAll(box); if (bp() === 's') { capB.layoutSizingHorizontal = 'HUG'; }
  return box;
}
async function running(o) {
  const rows = [['AJR-147','Refund rules for partial cancellations','قواعد الاسترداد للإلغاء الجزئي','Writing tests…','يكتب الاختبارات…','3/5','$0.42'],['AJR-139','Booking list pagination','ترقيم صفحات قائمة الحجوزات','Fixing review comments…','يعالج ملاحظات المراجعة…','4/5','$0.18'],['DW-24','Telegram notification channel','قناة إشعارات Telegram','Reading the codebase…','يقرأ الشيفرة…','1/5','$0.06']];
  const list = [];
  for (const [key, en, ar, aen, aar, c, cost] of rows) list.push(o.loading ? await I('Skeleton', {Shape:'Row'}) : bp() === 's' ? await I('TaskC', {State:'Running'}, {ID: key, Title: o.paused ? [en + ' · paused', ar + ' · متوقف مؤقتًا'] : [en, ar]}) : await I('Run', {State: o.paused ? 'Paused' : 'Running'}, {Key: key, Title: [en, ar], Activity: o.paused ? ['Paused after the current step', 'توقّف بعد الخطوة الحالية'] : [aen, aar], Criteria: c, Cost: cost}));
  const l = Vt(list, {gap: 8, name: 'Runs'}); fwAll(l);
  const box = Vt([await head('Running now', 'قيد التشغيل الآن', 3, 'Neutral'), l], {gap: 12, name: 'Running now'}); fwAll(box); return box;
}
async function since() {
  const h = H([await T(tx('Since you last looked', 'منذ آخر زيارة'), 'Body/M Strong'), await T(tx('4 h', '4 ساعات'), 'Caption', 'ts')], {gap: 8, name: 'Title'});
  const body = await T(tx('4 tasks finished and 2 change requests are ready. Claude reached its limit at 14:00, and Codex took over AJR-147.', 'اكتملت 4 مهام، وطلبا تغيير جاهزان. بلغ Claude حدّه عند 14:00، فتولّى Codex المهمة AJR-147.'), 'Body/S', 'tp');
  const d1 = await I('TaskC', {State:'Done'}, {ID:'AJR-133', Title:['Rate limiter for public API', 'محدِّد معدّل الطلبات للواجهة العامة']});
  const d2 = await I('TaskC', {State:'Done'}, {ID:'AJR-136', Title:['Booking search filters', 'مرشّحات البحث في الحجوزات']});
  const foot = H([await T(tx('Written by Manager', 'كتبه المدير'), 'Caption', 'tt'), spacer(), await cap(['Open retro', 'فتح المراجعة'], 'Plain', 'MD')], {gap: 8, name: 'Foot'}); foot.children.find(c => c.name === 'Flex').layoutGrow = 1;
  const c = card([body, d1, d2, foot], {name: 'Since you last looked', gap: 10});
  const box = Vt([h, c], {gap: 12, name: 'Since you last looked'}); fwAll(box); return box;
}
async function build(s, k, i, col, state, opt={}) {
  const o = { narrow: !!opt.narrow, approved: state === 'Approved', answered: state === 'Answered', allClear: state === 'All clear', paused: state === 'Paused', offline: state === 'Offline', loading: state === 'Loading' };
  const f = await frame(s, k, i, col, `S01 · Home · ${state}`);
  // The rail sits beside the main column only when the content is at least 960 wide (frame ≥ 1280); 1200–1279 uses one column
  if (k === 'xl' && !opt.narrow) f.minWidth = 1280;
  const navCollapsedXL = state === 'Navigation' && k === 'xl';
  // xl "Navigation": the owner collapsed the sidebar with the toggle
  const sh = await shell(f, {nav: 'Home', crumbs: [['Home','الرئيسية'], ['Work','العمل'], ['Today','اليوم']], title: ['Home', 'الرئيسية'], inbox: o.allClear ? 0 : ((o.answered || o.approved) ? 2 : 3), paused: o.paused, offline: o.offline, compact: o.narrow});
  if (navCollapsedXL) { const old = sh.side; const nh = await L.sideHolder({collapsed: true, nav: 'Home'}); f.insertChild(f.children.indexOf(old), nh); nh.layoutSizingVertical = 'FILL'; old.remove(); }
  const c = sh.content;
  const greet = await T(tx('Good afternoon, Nasr.', 'مساء الخير يا نصر.'), k === 's' ? 'Title/L' : 'Title/XL', 'tp');
  const sub = await T(o.paused ? tx('All runs paused', 'كل التشغيلات متوقفة مؤقتًا') : tx('3 running · 2 machines online', '3 قيد التشغيل · جهازان متصلان'), 'Body/S', 'ts');
  const g = Vt([greet, sub], {gap: 4, name: 'Greeting'}); fwAll(g);
  let banner = null;
  if (o.paused) banner = await I('Banner', {Tone:'Warning'}, {Title: ['Everything is paused', 'كل شيء متوقف مؤقتًا'], Body: ['Running agents finished their current step and are waiting.', 'أنهى الوكلاء خطوتهم الحالية وهم ينتظرون.'], 'Show body': true, 'Show action': true, 'Action label': ['Resume', 'استئناف'], 'Show dismiss': false});
  if (o.offline) banner = await I('Banner', {Tone:'Offline'}, {Title: ['Last synced 14:02 · Reconnecting…', 'آخر مزامنة 14:02 · جارٍ إعادة الاتصال…'], Body: ['You can keep reading. Changes are saved and sent when the connection is back.', 'يمكنك متابعة القراءة، وستُحفظ التغييرات وتُرسل حين يعود الاتصال.'], 'Show body': true, 'Show action': false, 'Show dismiss': false});
  const mainKids = [g, banner, o.loading ? Vt([await head('Needs you', 'بانتظارك', null), await I('Skeleton', {Shape:'Card'}), await I('Skeleton', {Shape:'Row'})], {gap: 12, name: 'Needs you'}) : await needsYou(o), await running(o), o.loading || o.allClear ? null : await since()];
  const mc = Vt(mainKids, {gap: 24, name: 'Main column'}); fwAll(mc); for (const ch of mc.children) if (ch.type === 'FRAME' && ch.layoutMode === 'VERTICAL') fwAll(ch);
  const r = await rail(k, o);
  if (k === 'xl' && !o.narrow) {
    const row = H([mc, r], {gap: 32, name: 'Columns', align: 'MIN'}); c.appendChild(row); row.layoutSizingHorizontal = 'FILL'; mc.layoutSizingHorizontal = 'FILL'; r.resize(320, r.height); r.layoutSizingHorizontal = 'FIXED';
  } else {
    c.appendChild(mc); mc.layoutSizingHorizontal = 'FILL'; c.appendChild(r); r.layoutSizingHorizontal = 'FILL';
  }
  if (state === 'Pause all confirm') {
    const d = await I('Dialog', {Type:'Confirm'}, {Title: ['Pause all agents?', 'إيقاف جميع الوكلاء مؤقتًا؟'], Body: ['Running agents finish their current step, then wait. Nothing is lost, and you can resume at any time.', 'يُنهي الوكلاء العاملون خطوتهم الحالية ثم ينتظرون. لا يضيع شيء، ويمكنك الاستئناف متى شئت.'], Confirm: ['Pause all', 'إيقاف الكل'], Cancel: ['Cancel', 'إلغاء'], 'Show confirm field': false});
    dialogLayer(f, d);
  }
  if (state === 'Navigation' && k !== 'xl') await drawer(f, {nav: 'Home'});
  return f;
}
async function row(i, k, cols=[0,1,2,3]) {
  await page('02 · Home (responsive)');
  const s = await section('S01 · Home', k, 'S01 · Home', 'Web, responsive. Sidebar expanded on 1440, a 72 px rail from 1024 to 768 (auto-collapse below 1200), a top bar with the sidebar as a drawer below 768. Content max 1280, start-aligned; the 320 px rail sits beside the main column on 1440 and follows it below 1200 (1024, 768, 390). Library parts only; EN/AR × Light/Dark.');
  await rowLabel(s, k, i, `${i + 1} · ${ROWS[i][1]}`);
  const ids = []; for (const col of cols) ids.push((await build(s, k, i, col, ROWS[i][0])).id);
  return ids;
}
return { row, ROWS, build };
}
// ===== end home =====
