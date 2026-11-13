// ===== S05 Approvals (web) builder (DIW-011) =====
// Stored as shared plugin data ('diwan','web-approvals'); needs the lib and the Home builder (the review opens over Home):
//   const HOME = (new Function('return (' + figma.root.getSharedPluginData('diwan','web-home') + ')'))()(L);
//   const AP = (new Function('return (' + figma.root.getSharedPluginData('diwan','web-approvals') + ')'))()(L, HOME);
// Review: a modal with the Approval Card and the change request side by side (1440, 1024), stacked in a scrolling modal
// on 768, a full-screen page on 390. High risk asks for the passkey before it goes ahead (web's Face ID).
function APPROVALSB(L, HOME){
const { T, H, Vt, fw, fwAll, spacer, surface, card, I, setP, cap, btn, glass, icon, frame, section, rowLabel, page, overlay, dialogLayer, toastLayer, tx, isAR, bp, paint } = L;
L.addKeys({ RuleRow:'8c251bac63733c4ce512f0125c98426bfe34a7c3', Select:'c2176360352cf75eeb10db33d6f20c8cd83bb623', DiffFile:'9f82322408089109a94dfdf9d40ab94d642a4191', DiffLine:'18b2b7fe92b8347d6cbd56caf66216bc84f9409a', Review:'4caf3697e04bc84e6b3554338836cd2332b72ae9' });
const ROWS = [
  ['Review', 'Review: Approval Card with the change request beside it (stacked on 768, full screen on 390)'],
  ['Passkey', 'High risk: confirm with your passkey before the merge goes ahead'],
  ['Deny', 'Deny: a note for the agent is required'],
  ['Always allow', 'Always allow here: the rule it saves, its scope and a dry run'],
  ['Approved', 'Approved: back on Home, Needs you 3 → 2, toast'],
  ['Decided elsewhere', 'Already decided elsewhere: approved on iPhone, no actions'],
  ['Expired', 'Expired: denied by policy, no actions'],
];
const CARD_STATE = { Review:'Pending', Passkey:'Pending', Deny:'Deny with note', 'Always allow':'Pending', 'Decided elsewhere':'Decided', Expired:'Expired' };
async function approvalCard(state) {
  const c = await I('ApprovalFull', {State: CARD_STATE[state]}, {Title: ['Merge change request #48 into main', '‏دمج طلب التغيير ‎#48 في main'], Context: ['Ajrly · AJR-142 · requested by Reviewer', 'أجرلي · AJR-142 · طلبه المراجِع'], Policy: ['Policy git.merge · branch main → Ask · set at Workspace', 'سياسة git.merge · فرع main ← اسأل · مضبوطة في مساحة العمل']});
  if (state === 'Expired') for (const t of c.findAll(n => n.type === 'TEXT' && /^Expired at|^انتهت الصلاحية/.test(n.characters))) { await figma.loadFontAsync(t.fontName); t.characters = tx('Expired at 22:00 and denied by policy', 'انتهت المهلة عند 22:00، فرُفض الطلب وفق السياسة'); }
  return c;
}
const FILES = [['src/booking/refund.ts','+84','−12'],['src/booking/cancel.ts','+41','−9'],['src/api/bookings.ts','+25','−10'],['db/migrations/0042_cancelled.sql','+18','−0'],['test/refund_partial_spec.ts','+12','−1'],['docs/refunds.md','+4','−0']];
async function changes() {
  const k = bp();
  const head = H([await T(tx('6 files changed', 'تغيّرت 6 ملفات'), 'Body/M Strong'), await T('+184', 'Mono/S', 'tsu', {dir: 'ltr'}), await T('−32', 'Mono/S', 'td', {dir: 'ltr'})], {gap: 8, name: 'Files head'});
  const rows = []; for (let i = 0; i < FILES.length; i++) { const [p, a, r] = FILES[i]; rows.push(await I('DiffFile', {Selected: i === 0 ? 'true' : 'false'}, {Path: p, Added: a, Removed: r})); }
  const files = Vt(rows, {gap: 0, name: 'Files', align: 'MIN'}); surface(files, {radius: 12}); L.pad(files, 4); fwAll(files);
  const lines = []; for (const [n, code, kind] of [['126','export function refundFor(booking: Booking) {','Context'],['127','  return fullRefund(booking);','Del'],['127','  if (isNoShow(booking)) return zero();','Add'],['128','  return proRata(booking, booking.checkIn);','Add']]) lines.push(await I('DiffLine', {Kind: kind}, {Line: n, Code: code, 'Show thread': false}));
  const rc = await I('Review', {}, {Author: ['Reviewer · Codex', 'المراجِع · Codex'], Meta: ['line 128 · resolved', 'السطر 128 · حُلّ'], Body: ['Pro rata now uses the check-in date. Looks good.', 'صار التناسب يُحسب من تاريخ الوصول. يبدو جيدًا.']});
  const diff = Vt([...lines, rc, await I('DiffLine', {Kind: 'Context'}, {Line: '129', Code: '}', 'Show thread': false})], {gap: 0, name: 'Diff', align: 'MIN'}); surface(diff, {radius: 12}); diff.clipsContent = true; L.pad(diff, [4, 0, 4, 0]);
  for (const c of diff.children) c.layoutSizingHorizontal = 'FILL';
  const col = Vt([head, files, diff], {gap: 12, name: 'Change request'}); files.layoutSizingHorizontal = 'FILL'; diff.layoutSizingHorizontal = 'FILL';
  return col;
}
// The review modal. o.over: an extra dialog on top (passkey, always allow)
async function modal(state) {
  const k = bp();
  const close = await glass('Close', 'SM');
  const title = await T(tx('Review change request #48', 'مراجعة طلب التغيير ‎#48'), 'Title/S');
  const hd = H([title, spacer(), close], {gap: 8, name: 'Header', pad: [16, 20, 12, 20]}); hd.children.find(c => c.name === 'Flex').layoutGrow = 1;
  const ac = await approvalCard(state);
  const ch = await changes();
  let bodyRow;
  if (k === 'xl' || k === 'l') { bodyRow = H([ac, ch], {gap: 20, name: 'Body', align: 'MIN', pad: [4, 20, 20, 20]}); ac.resize(440, ac.height); ch.layoutSizingHorizontal = 'FILL'; }
  else { bodyRow = Vt([ac, ch], {gap: 20, name: 'Body', pad: [4, k === 's' ? 16 : 20, 20, k === 's' ? 16 : 20]}); ac.layoutSizingHorizontal = 'FILL'; ch.layoutSizingHorizontal = 'FILL'; }
  bodyRow.clipsContent = true;
  const m = figma.createAutoLayout('VERTICAL', {name: k === 's' ? 'Review page' : 'Review modal', itemSpacing: 0}); surface(m, {fill: 'surface', stroke: 'hair', radius: k === 's' ? 0 : 20, shadow: 'Shadow/MD'}); m.clipsContent = true;
  m.appendChild(hd); hd.layoutSizingHorizontal = 'FILL'; m.appendChild(bodyRow); bodyRow.layoutSizingHorizontal = 'FILL';
  m.resize({xl: 1040, l: 900, m: 640, s: 390}[k], 100); m.counterAxisSizingMode = 'FIXED';
  m.primaryAxisSizingMode = (k === 'm' || k === 's') ? 'FIXED' : 'AUTO'; if (k === 'm' || k === 's') bodyRow.layoutSizingVertical = 'FILL';
  return m;
}
async function passkeyDialog() {
  const d = await I('Dialog', {Type: 'Confirm'}, {Title: ['Confirm with your passkey', 'التأكيد بمفتاح المرور'], Body: ['This merge is high risk, so Diwan asks for your passkey before it goes ahead.', 'هذا الدمج عالي الخطورة، لذا يطلب ديوان مفتاح المرور قبل المتابعة.'], Confirm: ['Use passkey', 'استخدام مفتاح المرور'], Cancel: ['Cancel', 'إلغاء'], 'Show confirm field': false});
  if (Object.keys(d.componentProperties).some(k => k.startsWith('Icon#'))) await setP(d, {Icon: 'Fingerprint'});
  else { const ico = d.findAll(n => n.type === 'INSTANCE' && n.mainComponent && /^Icon\//.test(n.mainComponent.name))[0]; if (ico) ico.swapComponent(await L.ic('Fingerprint')); }
  return d;
}
async function alwaysAllow() {
  const k = bp();
  const t = await T(tx('Always allow this here?', 'هل تريد السماح بهذا دائمًا هنا؟'), 'Title/S');
  const b = await T(tx('Diwan saves a rule, so merges like this one in Ajrly go ahead without asking you. You can change or remove it in Settings › Policies.', 'يحفظ ديوان قاعدة، فتمضي عمليات الدمج المشابهة في أجرلي دون أن تُسأل. يمكنك تعديلها أو حذفها من الإعدادات › السياسات.'), 'Body/S', 'ts');
  const scope = Vt([await T(tx('Applies to', 'النطاق'), 'Caption Strong', 'ts'), await I('Select', {State: 'Default'}, {Value: ['Project Ajrly', 'المشروع أجرلي'], 'Show icon': false})], {gap: 6, name: 'Scope'});
  await L.set('RuleRow'); const props = !!Object.keys(L.DEFS.RuleRow).find(k => k.startsWith('Condition 1'));
  const layout = L.DEFS.RuleRow.Layout ? {Layout: bp() === 's' ? 'Stacked' : 'Wide'} : {}; // Stacked: one clause per line, reads right in Arabic
  const rule = props ? await I('RuleRow', {Result: 'Matches', ...layout}, {'Condition 1': ['action is git.merge', 'الإجراء git.merge'], 'Condition 2': ['project is Ajrly', 'المشروع أجرلي']}) : await I('RuleRow', {Result: 'Matches'});
  // The library row shows a git.push example; this rule is the merge being approved, saved as Auto for Ajrly
  for (const t of rule.findAll(n => n.type === 'TEXT')) { const m = {'action is git.push': 'action is git.merge', 'branch matches release/*': 'project is Ajrly', 'الإجراء git.push': 'الإجراء git.merge', 'الفرع يطابق release/*': 'المشروع أجرلي'}[t.characters]; if (m) { await figma.loadFontAsync(t.fontName); t.characters = m; } }
  const mm = rule.findOne(n => n.type === 'INSTANCE' && n.name === 'Mode Menu'); if (mm) await setP(mm, {Label: ['Auto', 'تلقائي']});
  const acts = H([await btn(['Cancel', 'إلغاء'], 'Secondary', 'MD'), await btn(['Create rule', 'إنشاء القاعدة'], 'Primary', 'MD')], {gap: 8, name: 'Actions', justify: isAR() ? 'MIN' : 'MAX'});
  const d = Vt([t, b, scope, rule, acts], {gap: 14, name: 'Always allow dialog', pad: 20}); surface(d, {fill: 'surface', stroke: 'hair', radius: 20, shadow: 'Shadow/MD'});
  d.resize(k === 's' ? 366 : (k === 'm' ? 600 : 640), 100); d.counterAxisSizingMode = 'FIXED'; d.primaryAxisSizingMode = 'AUTO'; fwAll(d); for (const c of scope.children) c.layoutSizingHorizontal = 'FILL';
  return d;
}
async function build(s, k, i, col, state) {
  const name = `S05 · Approval · ${state}`;
  const [lang0, th0] = L.COLS[col]; const full = `${name} · ${L.BP[k].label} · ${lang0 === 'ar' ? 'AR' : 'EN'} · ${th0}`;
  const prev = s.findChild(n => n.name === full); if (prev) prev.remove();
  // Background: Home (Default, or Approved after the merge)
  const f = await HOME.build(s, k, i, col, state === 'Approved' ? 'Approved' : 'Default');
  f.name = `${name} · ${L.BP[k].label} · ${isAR() ? 'AR' : 'EN'} · ${L.theme()}`;
  if (state === 'Approved') { const t = await I('Toast', {Tone: 'Success'}, {Message: ['Merged change request #48 into main', '‏دُمج طلب التغيير ‎#48 في main'], 'Show action': false}); toastLayer(f, t); return f; }
  const m = await modal(state);
  const l = overlay(f, 'Modal layer', {scrim: k === 's' ? 0 : 0.32, main: 'CENTER', cross: 'CENTER', pad: k === 's' ? 0 : (k === 'm' ? [40, 24, 40, 24] : 24)});
  l.appendChild(m); if (k === 's') { m.layoutSizingHorizontal = 'FILL'; m.layoutSizingVertical = 'FILL'; } if (k === 'm') { m.layoutSizingVertical = 'FILL'; }
  if (state === 'Passkey') dialogLayer(f, await passkeyDialog(), {center: true});
  if (state === 'Always allow') dialogLayer(f, await alwaysAllow(), {center: true});
  return f;
}
async function row(i, k, cols=[0,1,2,3]) {
  await page('04 · Approvals');
  const s = await section('S05 · Approval', k, 'S05 · Approval', 'Web, responsive. Review opens over Home: the Approval Card and the change request side by side on 1440 and 1024, stacked in a scrolling modal on 768, a full-screen page on 390. High risk asks for the passkey before the merge goes ahead. Library parts only; EN/AR × Light/Dark; code and the policy line stay left to right.');
  await rowLabel(s, k, i, `${i + 1} · ${ROWS[i][1]}`);
  const ids = []; for (const col of cols) ids.push((await build(s, k, i, col, ROWS[i][0])).id);
  return ids;
}
return { row, ROWS };
}
// ===== end approvals =====
