// ===== S16 Assistant (web) builder (DIW-011) =====
// Stored as shared plugin data ('diwan','web-assistant'); needs the lib and the Home builder (the panel opens over Home).
// 1440: docked 400 px trailing panel (Home reflows to one column beside it). 1024: the panel over the content at the end
// edge. 768: the same over a scrim. 390: full screen. The panel shares Inbox | Assistant tabs (docs/10 §2).
function ASSISTANTB(L, HOME){
const { T, H, Vt, fw, fwAll, spacer, surface, I, setP, glass, icon, section, rowLabel, page, overlay, panelFrame, panelHolder, overPanel, tx, isAR, bp } = L;
L.addKeys({ Panel:'ef2d13ad16f8c2ae8240c6f3afd03fb93d3ae327', AH:'2aa646d8a9a3e0e3d76aa85b168b9ba1176dae0d', Suggest:'9e41400e9a503b68558a877cb5f8dff879ef87b7', Composer:'d2ac1b6d071a50bdc6fb9f4d67edc1ae19947eb6', Chat:'e378a7d63d7b59f9cb1784d6a796d23cfc277468', Source:'b7e5774908a599cc4202c47ee9840688698e116e', AnsweredBy:'827596eece68f98a741d9090ba9ff65e901e83bb', Confirm:'ad9c35f9a7e31eec5e9e0df53991d74c44e5ca8d', DAvatar:'8eefaca63fa630c24d0dd5bbf62efe65a7b21627' });
const ROWS = [
  ['Empty', 'Empty: what to ask, with suggestions'],
  ['Answer', 'Answer with cards, source chips and who answered'],
  ['Confirm action', 'An action needs your confirmation (policy line)'],
  ['Deep thinking', 'Deep mode, thinking'],
  ['Provider switched', 'Provider switched: Claude reached its limit, Codex answers'],
  ['Basic mode', 'Basic mode: every provider is cooling down'],
];
async function bubble(sender, en, ar) {
  await L.set('Chat'); const compact = !!L.DEFS.Chat.Width; // Width=Compact (library, 12 November 2026) wraps at 290
  const b = await I('Chat', compact ? {Sender: sender, Width: 'Compact'} : {Sender: sender}, {Message: [en, ar], 'Show avatar': sender === 'Diwan'});
  if (compact) return b;
  const m = b.findOne(x => x.type === 'TEXT' && x.name === 'Message'); const max = bp() === 's' ? 270 : 290;
  // The RTL variant's message is fixed at 112 px wide in the library: let it hug, then wrap at the panel's width
  if (m) { m.textAutoResize = 'WIDTH_AND_HEIGHT'; if (m.width > max) { m.textAutoResize = 'HEIGHT'; m.resize(max, m.height); } }
  return b;
}
async function sources() { return H([await I('Source', {Kind: 'Task'}, {Label: 'AJR-142'}), await I('Source', {Kind: 'Run'}, {Label: 'run 7f3c'}), await I('Source', {Kind: 'Usage'}, {Label: tx('usage today', 'استهلاك اليوم')})], {gap: 6, name: 'Sources', wrap: true}); }
async function content(state) {
  if (state === 'Empty') {
    const intro = await T(tx('Ask me anything about your work — or tell me what to do.', 'اسألني عن أي شيء في عملك، أو أخبرني بما تريد أن أفعله.'), 'Body/M', 'tp');
    const chips = []; for (const [en, ar] of [['What needs me today?','ما الذي ينتظرني اليوم؟'],['Summarise today','لخّص لي اليوم'],['How much did agents spend this week?','كم أنفق الوكلاء هذا الأسبوع؟'],['Plan the refund feature for Ajrly','خطّط لميزة الاسترداد في أجرلي']]) chips.push(await I('Suggest', {State: 'Default'}, {Label: [en, ar]}));
    const col = Vt([intro, ...chips], {gap: 10, name: 'Suggestions'}); intro.layoutSizingHorizontal = 'FILL'; intro.textAutoResize = 'HEIGHT';
    return {kids: [col], end: true};
  }
  if (state === 'Answer') return {kids: [await bubble('You', 'What needs me today?', 'ما الذي ينتظرني اليوم؟'), await bubble('Diwan', 'Two things on Work. Builder has a question on AJR-142, and change request #48 is waiting for your approval to merge.', 'أمران في «العمل»: لدى المنفّذ سؤال في AJR-142، وطلب التغيير ‎#48 بانتظار موافقتك على الدمج.'), await I('TaskC', {State: 'Needs you'}, {ID: 'AJR-142', Title: ['Add booking cancellation endpoint with refund rules', 'إضافة واجهة إلغاء الحجز مع قواعد الاسترداد']}), await I('Approval', {}, {Title: ['Merge change request #48 into main', '‏دمج طلب التغيير ‎#48 في main'], Context: ['Ajrly · AJR-142', 'أجرلي · AJR-142']}), await sources(), await I('AnsweredBy', {Switched: 'false'})], fill: [2, 3, 4]};
  if (state === 'Confirm action') return {kids: [await bubble('You', 'Pause everything on Work', 'أوقف كل شيء في «العمل»'), await bubble('Diwan', 'I can pause 3 runs on Work. Each one finishes its current step first.', 'يمكنني إيقاف 3 تشغيلات في «العمل» مؤقتًا، وسيُكمل كلٌّ منها خطوته الحالية أولًا.'), await I('Confirm', {Risk: 'Normal'}, {Title: ['Pause 3 runs on Work', 'إيقاف 3 تشغيلات في «العمل» مؤقتًا'], Policy: ['Policy run.pause → Auto · Workspace', 'Policy run.pause → Auto · Workspace'], 'Confirm label': ['Pause 3 runs', 'إيقاف التشغيلات']}), await I('AnsweredBy', {Switched: 'false'})], fill: [2]};
  if (state === 'Deep thinking') { const th = H([await I('DAvatar', {Size: 'MD', State: 'Thinking'}), await T(tx('Looking at 30 days of usage across Claude, Codex and Gemini…', 'أراجع استهلاك 30 يومًا عبر Claude وCodex وGemini…'), 'Body/S', 'ts')], {gap: 10, name: 'Thinking', align: 'CENTER'}); th.children.find(c => c.type === 'TEXT').layoutGrow = 1; th.children.find(c => c.type === 'TEXT').textAutoResize = 'HEIGHT';
    return {kids: [await bubble('You', 'Is my Claude plan worth it this month?', 'هل يستحق اشتراك Claude ما أدفعه هذا الشهر؟'), th, await I('Skeleton', {Shape: 'Row'})], fill: [1, 2]}; }
  if (state === 'Provider switched') return {kids: [await bubble('You', 'Explain change request #48 simply', 'اشرح لي طلب التغيير ‎#48 ببساطة'), await I('AnsweredBy', {Switched: 'true'}), await bubble('Diwan', 'It adds a way to cancel a booking and refund it based on how close the stay is: a full refund 7 or more days before, half within 7 days, and nothing within 24 hours.', 'يضيف طريقة لإلغاء الحجز واسترداد مبلغه حسب قرب موعد الإقامة: استرداد كامل قبل 7 أيام أو أكثر، ونصف المبلغ خلال 7 أيام، ولا شيء خلال 24 ساعة.'), await sources()], fill: [3]};
  if (state === 'Basic mode') return {kids: [await I('Banner', {Tone: 'Warning'}, {Title: ['Basic mode until 14:00', 'الوضع الأساسي حتى 14:00'], Body: ['All providers are cooling down. Try: what needs me · status AJR-142 · pause all · usage today', 'كل المزوّدين في فترة التبريد. جرّب: ما الذي ينتظرني · حالة AJR-142 · إيقاف الكل · استهلاك اليوم'], 'Show body': true, 'Show action': false, 'Show dismiss': false}), await bubble('You', 'status AJR-142', 'حالة AJR-142'), await bubble('Diwan', 'AJR-142 · Needs you · Builder asked whether cancellation should use soft or hard delete.', '‏AJR-142 · بانتظارك · سأل المنفّذ هل يستخدم الإلغاء الحذف المنطقي أم الحذف النهائي.')], fill: [0]};
}
async function panel(state) {
  const k = bp(); const p = await panelFrame();
  const tabs = await I('Panel', {Selected: 'Assistant'}); p.appendChild(tabs); tabs.layoutSizingHorizontal = 'FILL';
  const ah = await I('AH', {Mode: state === 'Deep thinking' ? 'Deep' : state === 'Basic mode' ? 'Basic' : 'Quick'}); p.appendChild(ah); ah.layoutSizingHorizontal = 'FILL';
  const c = await content(state);
  const body = Vt(c.kids, {gap: 12, name: 'Panel body', pad: [12, 16, 12, 16]}); body.clipsContent = true; if (c.end) body.primaryAxisAlignItems = 'MAX';
  p.appendChild(body); body.layoutSizingHorizontal = 'FILL'; body.layoutSizingVertical = 'FILL';
  for (const i of (c.fill || [])) if (c.kids[i]) c.kids[i].layoutSizingHorizontal = 'FILL';
  if (state === 'Empty') c.kids[0].layoutSizingHorizontal = 'FILL';
  for (const ch of body.children) if (ch.type === 'INSTANCE' && ch.name === 'Chat Bubble') ch.layoutSizingHorizontal = 'FILL';
  const comp = await I('Composer', {State: 'Default'}, {Placeholder: ['Ask Diwan anything…', 'اسأل ديوان عن أي شيء…']});
  const cw = Vt([comp], {gap: 0, name: 'Composer wrap', pad: [8, 16, 16, 16]}); p.appendChild(cw); cw.layoutSizingHorizontal = 'FILL'; comp.layoutSizingHorizontal = 'FILL';
  return p;
}
async function build(s, k, i, col, state) {
  const name = `S16 · Assistant · ${state}`;
  const [lang0, th0] = L.COLS[col]; const full = `${name} · ${L.BP[k].label} · ${lang0 === 'ar' ? 'AR' : 'EN'} · ${th0}`;
  const prev = s.findChild(n => n.name === full); if (prev) prev.remove();
  const f = await HOME.build(s, k, i, col, 'Default', {narrow: k === 'xl'});
  f.name = full;
  const p = await panel(state);
  if (k === 'xl') { const h = panelHolder(p); if (isAR()) f.insertChild(f.children.findIndex(c => c.name === 'Main'), h); else f.appendChild(h); h.layoutSizingVertical = 'FILL'; }
  else overPanel(f, p, {scrim: k === 'm'});
  return f;
}
async function row(i, k, cols=[0,1,2,3]) {
  await page('07 · Assistant (responsive)', '06 · Settings');
  const s = await section('S16 · Assistant', k, 'S16 · Assistant', 'Web, responsive. The Assistant shares the end-edge panel with Inbox (tabs). 1440: docked 400 px, Home reflows to one column beside it. 1024: over the content. 768: over a scrim. 390: full screen. ⌘J opens it. Library parts only; EN/AR × Light/Dark; mixed-direction Arabic lines start from the right.');
  await rowLabel(s, k, i, `${i + 1} · ${ROWS[i][1]}`);
  const ids = []; for (const col of cols) ids.push((await build(s, k, i, col, ROWS[i][0])).id);
  return ids;
}
return { row, ROWS };
}
// ===== end assistant =====
