// ===== S17 iOS builder (DIW-018, iOS & iPadOS subset) =====
// Runs in Diwan — iOS & iPadOS (QdwuJKU1XuAwM1mKcXFUMS) on top of the iPhone lib (../../DIW-008/scripts/ios-lib.js).
// Stored on the file root as shared plugin data ('diwan', 's17-ios') and loaded with:
//   const S = await (new Function('return (' + figma.root.getSharedPluginData('diwan','s17-ios') + ')'))()(L);
// S.STATES lists the rows; S.build(state, f) draws one state into an iPhone frame made by L.phone().
// Copy follows docs/19: Arabic in Modern Standard Arabic, «جهاز iPhone هذا», keys and placeholders LTR (Geist Mono).
async function S17(L){
const { T, H, Vt, I, icon, btn, cap, glassBtn, secHead, tag, card, fwAll, paint, tx, W, HH } = L;
const AR = () => L.isAR();
async function push(f, en, ar) {
  const g = await glassBtn(AR() ? 'ChevronRight' : 'ChevronLeft'); f.appendChild(g); g.x = AR() ? W - 16 - g.width : 16; g.y = 58;
  const t = await T(tx(en, ar), 'Body/M Strong', 'tp', {name: 'Title', align: 'CENTER'}); f.appendChild(t); t.textAutoResize = 'HEIGHT'; t.resize(W - 120, t.height); t.x = 60; t.y = 66; t.textAlignHorizontal = 'CENTER';
  return 112;
}
const chev = () => icon(AR() ? 'ChevronLeft' : 'ChevronRight', 16, 'icon');
// A list row: lines on the start side, an optional trailing node (chevron by default)
async function row(lines, trail, o={}) {
  const left = Vt(lines.filter(Boolean), {gap: o.gap ?? 4, name: 'Text'});
  const kids = [left]; if (trail !== null) kids.push(trail || await chev());
  const r = H(kids, {gap: 12, name: o.name || 'Row', pad: [o.py ?? 12, 0]}); left.layoutGrow = 1; fwAll(left);
  for (const k of left.children) if (k.type === 'FRAME' && k.layoutMode === 'HORIZONTAL') k.layoutSizingHorizontal = 'HUG';
  if (o.dim) left.opacity = 0.5; return r;
}
async function group(label, rows, o={}) { const kids = []; if (label) kids.push(await secHead(label, o.action)); kids.push(card(rows, {name: o.name || 'Group'})); const g = Vt(kids, {gap: 8, name: o.gname || 'Section'}); fwAll(g); return g; }
const mono = (k) => T(k, 'Mono/S', 'tt', {mono: true, dir: 'ltr', align: AR() ? 'RIGHT' : 'LEFT', name: 'Key'});
const DEVICE_LANG = () => AR() ? 'ar' : 'en';
// ---------- A · Languages ----------
async function langRows(o={}) {
  const used = tx(' · Used on this iPhone', ' · مستخدمة على جهاز iPhone هذا');
  const en = await row([H([await T('English', 'Body/M Strong', 'tp', {dir: 'ltr', align: AR() ? 'RIGHT' : 'LEFT'}), await tag(tx('Built-in', 'مدمجة'))], {gap: 8, name: 'Name'}), await T(tx('3 custom texts', '3 نصوص مخصّصة') + (DEVICE_LANG() === 'en' && !o.builtin ? used : ''), 'Caption', 'ts')]);
  const ar = await row([H([await T('العربية', 'Body/M Strong'), await tag(tx('Built-in', 'مدمجة'))], {gap: 8, name: 'Name'}), await T(tx('1 custom text', 'نص مخصّص واحد') + (DEVICE_LANG() === 'ar' && !o.builtin ? used : ''), 'Caption', 'ts')]);
  const rows = [en, ar];
  if (!o.empty) {
    const disabled = o.frDisabled;
    const fr = await row([
      H([await T('Français', 'Body/M Strong', 'tp', {dir: 'ltr', align: AR() ? 'RIGHT' : 'LEFT'}), await tag(tx('Language pack', 'حزمة لغة'), 'Accent'), await tag(disabled ? tx('Disabled', 'معطّلة') : tx('Active', 'مفعّلة'), disabled ? 'Neutral' : 'Success')], {gap: 8, name: 'Name'}),
      await T(disabled ? tx('Disabled · not offered as a device language', 'معطّلة · لا تُعرض لغةً للأجهزة') : tx('From English · 111 of 148 strings translated', 'من الإنجليزية · 111 من 148 نصًا مترجمًا'), 'Caption', 'ts'),
      disabled ? null : await I('Progress', {Value: '75'}),
      disabled ? null : H([await tag(tx('12 new', '12 نصًا جديدًا'), 'Accent'), await tag(tx('8 need review', '8 تحتاج إلى مراجعة'), 'Warning')], {gap: 6, name: 'Counts'}),
    ], undefined, {gap: 6, dim: disabled});
    rows.push(fr);
  }
  return group(['Languages', 'اللغات'], rows, {gname: 'Languages'});
}
async function history(first) {
  const item = async (a, b) => row([await T(a, 'Body/S'), await T(b, 'Caption', 'ts')], null, {py: 10});
  const rows = [];
  if (first) rows.push(await item(tx('You published 2 text changes in Arabic', 'نشرتَ تغييرين على النصوص العربية'), tx('Just now · iPhone', 'الآن · iPhone')));
  rows.push(await item(tx('You published 5 text changes in English', 'نشرتَ 5 تغييرات على النصوص الإنجليزية'), tx('Today 14:02 · MacBook Pro', 'اليوم 14:02 · MacBook Pro')));
  rows.push(await item(tx('Diwan translated 99 strings into French', 'ترجم ديوان 99 نصًا إلى الفرنسية'), tx('Yesterday 18:40 · you approved it on iPhone', 'أمس 18:40 · وافقتَ عليها من iPhone')));
  if (!first) rows.push(await item(tx('You reset 1 Arabic text to built-in', 'أعدتَ نصًا عربيًا واحدًا إلى النص المدمج'), tx('Mon 09:15 · MacBook Pro', 'الاثنين 09:15 · MacBook Pro')));
  return group(['History', 'السجل'], rows, {action: ['See all', 'عرض الكل'], gname: 'History'});
}
async function device(o={}) {
  const lang = await I('SRow', {Control: 'Value'}, {Label: ['Language on this iPhone', 'لغة جهاز iPhone هذا'], Value: AR() ? ['العربية', 'العربية'] : ['English', 'English'], 'Show description': false, 'Show separator': false});
  const tg = await I('SRow', {Control: 'Toggle'}, {Label: ['Use built-in text on this device', 'استخدام النصوص المدمجة على هذا الجهاز'], Description: ['Ignores custom text on this iPhone until you turn it off', 'يتجاهل النصوص المخصّصة على جهاز iPhone هذا حتى توقفه'], 'Show description': true, 'Show separator': false});
  const t = tg.findOne(n => n.type === 'INSTANCE' && (n.name === 'Toggle' || n.name === 'Control')); if (t) { const cp = t.componentProperties; const k = Object.keys(cp).find(d => d.startsWith('On')); const p = {}; p[k] = o.builtin ? 'True' : 'False'; const s = Object.keys(cp).find(d => d.startsWith('State')); if (o.offline && s) p[s] = 'Disabled'; t.setProperties(p); }
  return group(['This device', 'هذا الجهاز'], [lang, tg], {gname: 'This device'});
}
const macNote = () => T(tx('Add languages, import files and edit many texts at once on your Mac or the web.', 'أضف اللغات واستورد الملفات وعدّل نصوصًا كثيرة معًا من جهاز Mac أو الويب.'), 'Caption', 'tt', {name: 'Mac note'});
async function languages(f, o={}) {
  await L.nav(f, ['Languages & text', 'اللغات والنصوص'], o.skeleton ? ['Loading…', 'جارٍ التحميل…'] : o.error ? ['Not loaded', 'لم يكتمل التحميل'] : o.empty ? ['2 languages · 4 custom texts', 'لغتان · 4 نصوص مخصّصة'] : ['3 languages · 4 custom texts', '3 لغات · 4 نصوص مخصّصة']);
  const kids = [];
  if (o.top) kids.push(...o.top);
  if (o.skeleton) { kids.push(await secHead(['Languages', 'اللغات'])); for (let i = 0; i < 3; i++) kids.push(await I('Skeleton', {Shape: 'Row'})); kids.push(await secHead(['History', 'السجل'])); kids.push(await I('Skeleton', {Shape: 'Card'})); }
  else if (o.error) kids.push(await I('Error', {Size: 'Inline'}, {Title: ["Couldn't load languages", 'تعذّر تحميل اللغات'], Body: ['Check the connection to your Diwan, then try again.', 'تحقّق من الاتصال بخادم ديوان، ثم أعد المحاولة.'], Action: ['Try again', 'إعادة المحاولة']}));
  else {
    kids.push(await langRows(o));
    if (o.empty) kids.push(await I('Help', {}, {Title: ['Add a language', 'إضافة لغة'], Body: ['Add languages on your Mac or the web: Settings › Languages & text. They appear here when they are active.', 'أضف اللغات من جهاز Mac أو الويب: الإعدادات › اللغات والنصوص، وتظهر هنا عند تفعيلها.'], Link: ['How languages work', 'كيف تعمل اللغات'], 'Show icon': true}));
    else kids.push(await macNote());
    kids.push(await device(o));
    if (!o.empty) kids.push(await history(o.published));
  }
  return L.body(f, 190, kids, {gap: 20});
}
// ---------- C (single string) ----------
const STR = [
  ['settings.approvals.timeout.label', 'مدة انتظار الإجابة', 'Wait for an answer', []],
  ['count.approval', '3 طلبات موافقة', '3 approvals', ['draft']],
  ['approval.approve', 'موافقة', 'Approve', ['protected']],
  ['approval.deny', 'رفض الطلب', 'Deny', ['draft', 'protected']],
  ['validation.timeZone', 'اكتب منطقة زمنية مثل ⁦Asia/Dubai⁩.', 'Enter a time zone name, like Asia/Dubai.', ['source']],
  ['status.needs_you', 'بانتظارك', 'Needs you', []],
  ['nav.inbox', 'الوارد', 'Inbox', []],
];
const TAGS = { draft: [['Draft', 'مسودة'], 'Accent'], protected: [['Protected', 'محمي'], 'Warning'], source: [['Source changed', 'تغيّر الأصل'], 'Danger'], locked: [['Waiting for approval', 'بانتظار الموافقة'], 'Neutral'] };
async function strRow([key, ar, en, tags]) { const tg = []; for (const t of tags) tg.push(await tag(tx(...TAGS[t][0]), TAGS[t][1])); return row([await mono(key), await T(ar, 'Body/M'), await T(en, 'Caption', 'ts', {dir: 'ltr', align: AR() ? 'RIGHT' : 'LEFT'}), tg.length ? H(tg, {gap: 6, name: 'Tags'}) : null], undefined, {gap: 4}); }
async function draftBar(f, n) {
  const b = H([await T(n === 2 ? tx('2 changes not published', 'تغييران غير منشورين') : tx('1 change not published', 'تغيير واحد غير منشور'), 'Body/S Strong', 'tp', {name: 'Draft count'}), await cap(tx('Review', 'مراجعة'), 'Prominent', 'MD')], {gap: 12, name: 'Draft bar', justify: 'SPACE_BETWEEN', pad: [8, 8, 8, 18]});
  f.appendChild(b); b.counterAxisSizingMode = 'AUTO'; b.primaryAxisSizingMode = 'FIXED'; b.resize(W - 32, b.height); b.fills = [paint('glass')]; b.strokes = [paint('edge')]; b.strokeWeight = 1; b.cornerRadius = 26; b.effects = [{type: 'BACKGROUND_BLUR', radius: 24, visible: true}, {type: 'DROP_SHADOW', color: {r: 0, g: 0, b: 0, a: 0.1}, offset: {x: 0, y: 6}, radius: 20, spread: 0, visible: true, blendMode: 'NORMAL'}];
  b.x = 16; b.y = HH - 34 - 64 - 14 - b.height; return b;
}
async function editList(f, o={}) {
  const y = await push(f, 'العربية', 'العربية');
  const search = await I('Field', {State: 'Default'}, {Label: ['Search', 'بحث'], Value: ['Search keys and text', 'ابحث في المفاتيح والنصوص'], 'Show helper': false, 'Show trailing icon': false});
  const seg = await I('Seg3', {Selected: 'First', State: 'Default'}, {'Label 1': tx('All · 148', 'الكل · 148'), 'Label 2': tx('Drafts · 2', 'المسودات · 2'), 'Label 3': tx('Custom · 1', 'المخصّصة · 1')});
  const kids = [search, seg];
  const rows = []; for (const s of STR.slice(0, 6)) rows.push(await strRow(s));
  kids.push(card(rows, {name: 'Strings'}));
  return L.body(f, y, kids, {gap: 14});
}
async function field(label, value, o={}) { const x = await I('Field', {State: o.state || 'Default'}, {Label: label, Value: [value, value], Helper: [o.helper || '', o.helper || ''], 'Show helper': !!o.helper, 'Show trailing icon': false});
  // An Arabic value right-aligns in an English screen too: the field follows its text, not the screen
  for (const t of x.findAll(n => n.type === 'TEXT' && /[\u0600-\u06FF]/.test(n.characters))) { for (const sg of t.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(sg.fontName); t.textAlignHorizontal = 'RIGHT'; }
  return x; }
async function checks(items) { const r = []; for (const [en, ar, met] of items) r.push(await I('Criterion', {Met: met === false ? 'false' : 'true'}, {Criterion: [en, ar], 'Evidence label': ''})); for (const x of r) { const ev = x.findAll(n => n.type === 'INSTANCE' || n.type === 'FRAME').find(n => /vidence|Chip|Tag/.test(n.name)); if (ev) ev.visible = false; } return group(['Checks', 'الفحوص'], r, {gname: 'Checks'}); }
async function preview(where, inner) { const cap0 = await T(where, 'Caption', 'ts', {name: 'Where'}); const v = Vt([cap0, inner], {gap: 8, name: 'Preview frame', pad: [12, 12]}); v.fills = [paint('subtle')]; v.cornerRadius = 14; fwAll(v); return group(['Preview', 'معاينة'], [v], {gname: 'Preview'}); }
async function stringEdit(f, o={}) {
  const y = await push(f, 'Edit text', 'تعديل النص');
  const key = o.key || 'settings.approvals.timeout.label';
  const kids = [];
  kids.push(Vt([await mono(key), await T(tx('English · Wait for an answer', 'الإنجليزية · \u2066Wait for an answer\u2069'), 'Body/S', 'ts')], {gap: 4, name: 'Source'}));
  if (o.top) kids.push(...o.top);
  kids.push(await field(['Arabic', 'العربية'], 'مدة انتظار الإجابة', {state: o.disabled ? 'Disabled' : 'Focus', helper: tx('17 of 32 characters', '17 من 32 حرفًا')}));
  const sr = await I('SRow', {Control: 'Value'}, {Label: 'مدة انتظار الإجابة', 'Label AR': 'مدة انتظار الإجابة', Value: tx('10 min', '10 دقائق'), 'Value AR': '10 دقائق', 'Show description': false, 'Show separator': false});
  kids.push(await preview(tx('Settings › Approvals', 'الإعدادات › الموافقات'), sr));
  kids.push(await checks([['Fits the designed width', 'يتّسع في العرض المصمَّم'], ['Same placeholders as English', 'المتغيّرات نفسها كما في الإنجليزية']]));
  kids.push(H([await btn(tx('Suggest with Diwan', 'اقتراح من ديوان'), 'Secondary', 'MD', 'Sparkle'), await btn(tx('Reset to built-in', 'استعادة النص المدمج'), 'Ghost', 'MD')], {gap: 8, name: 'Actions'}));
  const c = L.body(f, y, kids, {gap: 16});
  for (const k of c.children) if (k.name === 'Actions') k.layoutSizingHorizontal = 'HUG';
  if (!o.noSave) { const s = await cap(tx('Save to draft', 'حفظ في المسودة'), 'Prominent', 'LG', {state: o.disabled ? 'Disabled' : 'Default'}); f.appendChild(s); s.resize(W - 32, s.height); s.x = 16; s.y = HH - 34 - 64 - 14 - s.height; }
  return c;
}
const PLURAL = [['zero · 0', 'صفر · 0', 'لا طلبات موافقة'], ['one · 1', 'مفرد · 1', 'طلب موافقة واحد'], ['two · 2', 'مثنى · 2', 'طلبا موافقة'], ['few · 3', 'قليل · 3', '\u200F# طلبات موافقة'], ['many · 11', 'كثير · 11', '\u200F# طلب موافقة'], ['other · 100', 'غير ذلك · 100', '\u200F# طلب موافقة']];
async function pluralEdit(f) {
  const y = await push(f, 'Edit text', 'تعديل النص');
  const kids = [Vt([await mono('count.approval'), await T(tx('English · {count, plural, one {# approval} other {# approvals}}', 'الإنجليزية · \u2066{count, plural, one {# approval} other {# approvals}}\u2069'), 'Caption', 'ts')], {gap: 4, name: 'Source'})];
  kids.push(await T(tx('Arabic needs 6 plural forms. # is the count.', 'تحتاج العربية إلى 6 صيغ للجمع، والرمز # هو العدد.'), 'Body/S', 'ts'));
  const grid = []; for (let i = 0; i < 6; i += 2) { const a = await field([PLURAL[i][0], PLURAL[i][1]], PLURAL[i][2], {state: i === 2 ? 'Focus' : 'Filled'}); const b = await field([PLURAL[i + 1][0], PLURAL[i + 1][1]], PLURAL[i + 1][2], {state: 'Filled'}); grid.push(H([a, b], {gap: 10, name: 'Forms'})); }
  kids.push(Vt(grid, {gap: 10, name: 'Plural fields'}));
  const counts = []; for (const n of ['0', '1', '2', '3', '11', '100']) counts.push(await tag(n, n === '3' ? 'Accent' : 'Neutral'));
  const pv = Vt([H(counts, {gap: 6, name: 'Count'}), await T('3 طلبات موافقة', 'Body/M Strong')], {gap: 10, name: 'Sample'});
  kids.push(await preview(tx('Home › Needs you', 'الرئيسية › بانتظارك'), pv));
  const c = L.body(f, y, kids, {gap: 14});
  for (const g of c.findAll(n => n.name === 'Forms')) { g.layoutSizingHorizontal = 'FILL'; for (const k of g.children) { k.layoutGrow = 1; k.layoutSizingHorizontal = 'FILL'; } }
  c.findOne(n => n.name === 'Plural fields').layoutSizingHorizontal = 'FILL';
  for (const s of c.findAll(n => n.name === 'Count')) s.layoutSizingHorizontal = 'HUG';
  const s = await cap(tx('Save to draft', 'حفظ في المسودة'), 'Prominent', 'LG'); f.appendChild(s); s.resize(W - 32, s.height); s.x = 16; s.y = HH - 34 - 64 - 14 - s.height;
  return c;
}
// ---------- E · Review & publish (sheet) ----------
async function change(key, before, after, note, prot) {
  const ba = H([Vt([await T(tx('Before', 'قبل'), 'Overline', 'tt'), await T(before, 'Body/S', 'ts')], {gap: 2, name: 'Before'}), await icon(AR() ? 'ArrowL' : 'Arrow', 14, 'icon'), Vt([await T(tx('After', 'بعد'), 'Overline', 'tt'), await T(after, 'Body/S Strong')], {gap: 2, name: 'After'})], {gap: 10, name: 'Before after', align: 'MAX'});
  const kids = [H([await mono(key), prot ? await tag(tx('Protected', 'محمي'), 'Warning') : null], {gap: 8, name: 'Key row'}), ba, await T(note, 'Caption', 'ts')];
  if (AR()) { kids[0].primaryAxisAlignItems = 'MAX'; ba.primaryAxisAlignItems = 'MAX'; }
  const v = Vt(kids, {gap: 6, name: 'Change', pad: [10, 12]}); L.surface(v, {radius: 14}); return v;
}
async function review(f) {
  await L.nav(f, ['Languages & text', 'اللغات والنصوص'], ['3 languages · 4 custom texts', '3 لغات · 4 نصوص مخصّصة']);
  const kids = [
    await change('count.approval', '3 موافقات', '3 طلبات موافقة', tx('Shown with 3. All 6 plural forms changed.', 'معروض بالعدد 3، وتغيّرت صيغ الجمع الست كلها.')),
    await change('approval.deny', 'رفض', 'رفض الطلب', tx('This changes a safety label on approvals. The approval sheet also shows the built-in label.', 'هذا تغيير لتسمية أمان في الموافقات، وستعرض نافذة الموافقة التسمية المدمجة أيضًا.'), true),
    H([await I('Checkbox', {Checked: 'True'}), await T(tx('1 warning: “رفض الطلب” is longer than the designed width (9 of 8 characters). Publish anyway.', 'تحذير واحد: «رفض الطلب» أطول من العرض المصمَّم (9 أحرف من 8). النشر رغم ذلك.'), 'Caption', 'tp', {name: 'Warning'})], {gap: 8, name: 'Warning tick', align: 'MIN'}),
  ];
  const sh = await L.sheet(f, 'Large', {Title: ['Review & publish', 'المراجعة والنشر'], Body: ['2 changes in Arabic. They go live on every device when you publish.', 'تغييران في العربية، ويظهران على جميع الأجهزة عند النشر.'], Primary: ['Publish 2 changes', 'نشر التغييرين'], Secondary: ['Back to editing', 'العودة إلى التعديل']}, kids, {noFaceId: true});
  const w = f.findOne(n => n.name === 'Warning tick'); if (w) { const t = w.findOne(n => n.name === 'Warning'); t.layoutGrow = 1; t.textAutoResize = 'HEIGHT'; }
  const acts = sh.children[sh.children.length - 1]; const sec = acts.children[1]; if (sec) for (const t of sec.findAll(n => n.type === 'TEXT')) t.fills = [paint('accent')];
  return sh;
}
// ---------- D, J, locked ----------
async function sourceChanged(f) {
  const y = await push(f, 'Edit text', 'تعديل النص');
  const alert = await I('Alert', {Tone: 'Warning'}, {Title: ['Diwan’s built-in text changed in the update', 'تغيّر النص المدمج في ديوان مع التحديث'], Body: ['Your Arabic text was written for the old one.', 'وكُتب نصك العربي للنص القديم.'], 'Show actions': false});
  const kv = async (en, ar, val, o={}) => { const t = await T(val, 'Body/S', o.muted ? 'ts' : 'tp', {dir: o.ltr ? 'ltr' : undefined, align: AR() ? 'RIGHT' : 'LEFT'}); if (o.strike) t.textDecoration = 'STRIKETHROUGH'; return row([await T(tx(en, ar), 'Overline', 'tt'), t], null, {py: 10}); };
  const rows = [await kv('Old source', 'الأصل القديم', 'Enter a time zone, like Asia/Dubai.', {strike: true, muted: true, ltr: true}), await kv('New source', 'الأصل الجديد', 'Enter a time zone name, like Asia/Dubai.', {ltr: true}), await kv('New built-in Arabic', 'النص العربي المدمج الجديد', 'اكتب اسم المنطقة الزمنية، مثل ⁦Asia/Dubai⁩.'), await kv('Your text', 'نصك', 'اكتب منطقة زمنية مثل ⁦Asia/Dubai⁩.')];
  const kids = [await mono('validation.timeZone'), alert, card(rows, {name: 'Texts'}), H([await btn(tx('Keep mine', 'الإبقاء على نصي'), 'Secondary', 'MD'), await btn(tx('Use new text', 'استخدام النص الجديد'), 'Primary', 'MD')], {gap: 8, name: 'Actions'})];
  const c = L.body(f, y, kids, {gap: 16}); c.findOne(n => n.name === 'Actions').layoutSizingHorizontal = 'HUG'; return c;
}
async function conflict(f) {
  const alert = await I('Alert', {Tone: 'Warning'}, {Title: ['Changed on MacBook Pro 2 minutes ago', 'تغيّر من MacBook Pro قبل دقيقتين'], Body: ['You published a different text on your Mac while this draft was open.', 'نشرتَ نصًا مختلفًا من جهاز Mac أثناء فتح هذه المسودة.'], 'Primary label': ['Keep mine', 'الإبقاء على نصي'], 'Secondary label': ['Use the Mac’s text', 'استخدام نص جهاز Mac'], 'Show actions': true, 'Show secondary': true});
  const theirs = await row([await T(tx('On MacBook Pro', 'على MacBook Pro'), 'Caption Strong', 'tt'), await T('مهلة انتظار الرد', 'Body/S')], null, {py: 10});
  return stringEdit(f, {top: [alert, card([theirs], {name: 'Their text'})], noSave: true});
}
async function locked(f) {
  const alert = await I('Alert', {Tone: 'Info'}, {Title: ['Waiting for your approval', 'بانتظار موافقتك'], Body: ['Diwan proposed a change to this text. Approve or deny it before you edit.', 'اقترح ديوان تغييرًا على هذا النص. وافق عليه أو ارفضه قبل التعديل.'], 'Show actions': false});
  const ap = await I('Approval', {}, {Title: ['Change one Arabic text', 'تغيير نص عربي واحد'], Context: ['Proposed by Diwan', 'اقترحه ديوان']});
  return stringEdit(f, {top: [alert, ap], disabled: true, noSave: true});
}
// ---------- H · Diwan translates ----------
async function jobHead(f, step) {
  const y = await push(f, 'Translating', 'الترجمة');
  const head = Vt([await T(tx('Translating into French', 'الترجمة إلى الفرنسية'), 'Title 2', 'tp'), await T(tx('Claude Max · ≈ $0.70 in total · $0.12 so far', '\u200FClaude Max · نحو ⁦$0.70⁩ إجمالًا · ⁦$0.12⁩ حتى الآن'), 'Caption', 'ts')], {gap: 4, name: 'Job'});
  const acts = H([await btn(tx('Pause', 'إيقاف مؤقت'), 'Secondary', 'SM', 'Pause'), await btn(tx('Cancel', 'إلغاء'), 'Ghost', 'SM')], {gap: 8, name: 'Job actions'});
  const steps = []; const S3 = [['1 · Estimate', '1 · التقدير'], ['2 · Core terms', '2 · المصطلحات الأساسية'], ['3 · Everything else', '3 · بقية النصوص']];
  for (let i = 0; i < 3; i++) steps.push(await tag(tx(...S3[i]), i < step ? 'Success' : i === step ? 'Accent' : 'Neutral'));
  return {y, top: [head, acts, H(steps, {gap: 6, name: 'Steps'})]};
}
const TERMS = [['Workspace', 'مساحة العمل', 'Espace de travail'], ['Project', 'المشروع', 'Projet'], ['Task', 'مهمة', 'Tâche'], ['Run', 'التشغيل', 'Exécution'], ['Approval', 'الموافقة', 'Approbation'], ['Needs you', 'بانتظارك', 'À traiter', true], ['Pause all', 'إيقاف الكل', 'Tout mettre en pause']];
async function terms(f) {
  const {y, top} = await jobHead(f, 1);
  const rows = []; for (const [en, ar, fr, ed] of TERMS) rows.push(await row([await T(`${en} · ${ar}`, 'Caption', 'ts', {name: 'Source terms'}), H([await T(fr, 'Body/M Strong', 'tp', {dir: 'ltr', align: AR() ? 'RIGHT' : 'LEFT'}), ed ? await tag(tx('Edited', 'معدَّل'), 'Accent') : null], {gap: 8, name: 'French'})], null, {py: 9}));
  const kids = [...top, Vt([await T(tx('Check the core terms first', 'راجع المصطلحات الأساسية أولًا'), 'Body/M Strong'), await T(tx('Every other string uses them. Edit any that read wrong, then continue.', 'تستخدمها النصوص الأخرى كلها. عدّل ما لا يبدو صحيحًا، ثم تابع.'), 'Body/S', 'ts')], {gap: 4, name: 'Intro'}), card(rows, {name: 'Terms'}), await T(tx('83 core terms · 1 edited by you · 65 strings wait for this step', '83 مصطلحًا أساسيًا · عدّلتَ واحدًا · 65 نصًا بانتظار هذه الخطوة'), 'Caption', 'ts')];
  const c = L.body(f, y, kids, {gap: 14}); for (const k of c.children) if (/Job actions|Steps/.test(k.name)) k.layoutSizingHorizontal = 'HUG';
  const s = await cap(tx('Continue with these terms', 'المتابعة بهذه المصطلحات'), 'Prominent', 'LG'); f.appendChild(s); s.resize(W - 32, s.height); s.x = 16; s.y = HH - 34 - 64 - 14 - s.height;
  return c;
}
const NS = [['Glossary', 'المصطلحات', '57 of 57', '57 من 57', '100'], ['Statuses', 'الحالات', '15 of 15', '15 من 15', '100'], ['Modes & approvals', 'الأوضاع والموافقات', '10 of 13', '10 من 13', '75'], ['Validation', 'التحقّق', '16 of 31', '16 من 31', '50'], ['Notifications', 'الإشعارات', '3 of 12', '3 من 12', '25']];
async function progress(f, o={}) {
  const {y, top} = await jobHead(f, 2);
  const rows = []; for (const [en, ar, nE, nA, v] of NS) rows.push(await row([H([await T(tx(en, ar), 'Body/S Strong'), await T(tx(nE, nA), 'Caption', 'ts')], {gap: 8, name: 'Namespace', justify: 'SPACE_BETWEEN'}), await I('Progress', {Value: v})], null, {py: 10, gap: 8}));
  for (const r of rows) { const n = r.findOne(x => x.name === 'Namespace'); n.layoutSizingHorizontal = 'FILL'; }
  const kids = [...top];
  if (o.waiting) {
    kids.push(await I('Alert', {Tone: 'Warning'}, {Title: ['Waiting for Claude Max', 'بانتظار Claude Max'], Body: ['The account is cooling down until 16:00. Diwan continues then, or you can switch accounts now.', 'الحساب في فترة تهدئة حتى 16:00، ويتابع ديوان بعدها، أو يمكنك تبديل الحساب الآن.'], 'Primary label': ['Switch account', 'تبديل الحساب'], 'Show actions': true, 'Show secondary': false}));
    kids.push(await I('Alert', {Tone: 'Error'}, {Title: ['1 batch failed', 'فشلت دفعة واحدة'], Body: ['Notifications · 9 strings. Nothing already translated was lost.', 'الإشعارات · 9 نصوص. لم يُفقد شيء مما تُرجم.'], 'Primary label': ['Retry', 'إعادة المحاولة'], 'Show actions': true, 'Show secondary': false}));
  } else kids.push(await T(tx('4 strings flagged for review so far', '4 نصوص تحتاج إلى مراجعة حتى الآن'), 'Body/S', 'ts'));
  kids.push(card(rows, {name: 'Namespaces'}));
  const c = L.body(f, y, kids, {gap: 14}); for (const k of c.children) if (/Job actions|Steps/.test(k.name)) k.layoutSizingHorizontal = 'HUG';
  return c;
}
// ---------- device language ----------
async function deviceLang(f) {
  const y = await push(f, 'Language on this iPhone', 'لغة جهاز iPhone هذا');
  const cur = AR() ? 'ar' : 'en';
  const opt = async (name, sub, code, ltr) => row([await T(name, 'Body/M', 'tp', ltr ? {dir: 'ltr', align: AR() ? 'RIGHT' : 'LEFT'} : {}), sub ? await T(sub, 'Caption', 'ts') : null], cur === code ? await icon('Check', 18, 'iconAcc') : null, {py: 12});
  const rows = [await opt('English', tx('Built-in', 'مدمجة'), 'en', true), await opt('العربية', tx('Built-in', 'مدمجة'), 'ar'), await opt('Français', tx('Language pack · 75% translated, the rest in English', 'حزمة لغة · مترجمة بنسبة 75%، والباقي بالإنجليزية'), 'fr', true)];
  const kids = [card(rows, {name: 'Languages'}), await T(tx('Diwan switches at once. Notifications use this language too. Language packs appear here once they are active.', 'يتغيّر ديوان فورًا، وتستخدم الإشعارات هذه اللغة أيضًا. تظهر حزم اللغات هنا بعد تفعيلها.'), 'Caption', 'ts')];
  return L.body(f, y, kids, {gap: 10});
}
const STATES = [
  ['Settings entry', 'Settings · Languages & text row in You'],
  ['Languages', 'A · Languages · built-ins, French pack, History, this device'],
  ['Proposal', 'A · Diwan’s proposal waiting for approval'],
  ['Device language', 'Language on this iPhone · built-ins and active packs'],
  ['Built-in text', 'A · Use built-in text on this device · on'],
  ['Edit list', 'Edit text · search, filters, strings, draft bar'],
  ['String edit', 'Single string · edit with preview and checks'],
  ['Plural edit', 'Plural string · Arabic’s six forms with a count preview'],
  ['Review', 'E · Review & publish (sheet)'],
  ['Published', 'Published · Undo toast, History updated'],
  ['Source changed', 'D · Source changed after an update'],
  ['Conflict', 'Conflict · changed on the Mac'],
  ['Locked', 'Locked · Diwan’s proposal waits for approval'],
  ['Terms first', 'H · Diwan translates · core terms first'],
  ['Translating', 'H · Progress by section'],
  ['Waiting', 'H · Waiting for a provider, failed batch'],
  ['Offline', 'Offline · read only'],
  ['Loading', 'Loading'],
  ['Error', "Couldn't load"],
  ['Pack disabled', 'A · French pack disabled'],
  ['Empty', 'Empty · built-ins only'],
];
async function build(state, f) {
  switch (state) {
    case 'Languages': return languages(f);
    case 'Proposal': return languages(f, {top: [await I('Approval', {}, {Title: ['Change 3 Arabic texts', 'تغيير 3 نصوص عربية'], Context: ['Proposed by Diwan', 'اقترحه ديوان']})]});
    case 'Device language': return deviceLang(f);
    case 'Built-in text': return languages(f, {builtin: true, top: [await I('Alert', {Tone: 'Info'}, {Title: ['Showing built-in text on this iPhone', 'تُعرض النصوص المدمجة على جهاز iPhone هذا'], Body: ['Custom text still applies on your other devices.', 'تبقى النصوص المخصّصة سارية على أجهزتك الأخرى.'], 'Show actions': false})]});
    case 'Edit list': { const c = await editList(f); await draftBar(f, 2); return c; }
    case 'String edit': return stringEdit(f);
    case 'Plural edit': return pluralEdit(f);
    case 'Review': return review(f);
    case 'Published': { const c = await languages(f, {published: true}); const t = await I('Toast', {Tone: 'Undo'}, {Message: ['2 changes published', 'نُشر التغييران'], Action: ['Undo', 'تراجع'], 'Show action': true}); f.appendChild(t); t.x = Math.round((W - t.width) / 2); t.y = HH - 34 - 64 - 16 - t.height; return c; }
    case 'Source changed': return sourceChanged(f);
    case 'Conflict': return conflict(f);
    case 'Locked': return locked(f);
    case 'Terms first': return terms(f);
    case 'Translating': return progress(f);
    case 'Waiting': return progress(f, {waiting: true});
    case 'Offline': return languages(f, {offline: true, top: [await I('Banner', {Tone: 'Offline'}, {Title: ["You're offline", 'أنت غير متصل'], Body: ['Last synced 14:02. You can look, but editing and publishing wait until you are back online.', 'آخر مزامنة 14:02. يمكنك الاطلاع، لكن التعديل والنشر ينتظران عودة الاتصال.'], 'Show body': true, 'Show action': false, 'Show dismiss': false})]});
    case 'Loading': return languages(f, {skeleton: true});
    case 'Error': return languages(f, {error: true});
    case 'Pack disabled': return languages(f, {frDisabled: true});
    case 'Empty': return languages(f, {empty: true});
  }
  throw new Error('unknown state ' + state);
}
// Progress bars fill their row: the library fill scales with the bar since the 12 November publish (kept as a no-op for older row scripts)
function fixProgress(f) {}
return { STATES, build, push, row, group, draftBar, fixProgress };
}
// ===== end S17 iOS builder =====
