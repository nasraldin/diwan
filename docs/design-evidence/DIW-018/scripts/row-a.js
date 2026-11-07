await figma.setCurrentPageAsync(await figma.getNodeByIdAsync(PAGE_ID));
const ROW = 0;
await rowLabel('A · Languages (section home)', ROW_Y(ROW));
async function langRow(name, tagLabel, tagTone, sub, extra, actions) {
  const title = H([await T(name, 'Body/M Strong'), await tag(tagLabel, tagTone)], { gap: 8, name: 'Name' });
  const left = Vt([title, await T(sub, 'Body/S', 'text/secondary'), extra], { gap: 6, name: 'Language' });
  return H([left, H(actions, { gap: 8, name: 'Actions' })], { justify: 'SPACE_BETWEEN', pad: [14, 0], name: 'Language row' });
}
const shots = [];
for (const src of SRC) {
  const { f, col } = await prepare(src, 'Languages', ROW_Y(ROW) + 60);
  add(col, await header(tx('Languages & text', 'اللغات والنصوص'), tx('Languages Diwan speaks, and your own wording for any text', 'اللغات التي يتحدث بها ديوان، وصياغتك الخاصة لأي نص'),
    await btn(tx('Add language', 'إضافة لغة'), 'Primary', 'MD', 'Plus')));
  const progress = await I('Progress', { Value: '75' }); progress.resize(160, progress.height);
  const packExtra = H([progress, await T('75%', 'Caption Strong', 'text/secondary', { dir: 'ltr' }),
    await tag(tx('12 new', '12 نصًا جديدًا'), 'Warning'), await tag(tx('8 need review', '8 تحتاج إلى مراجعة'), 'Warning')], { gap: 8, name: 'Completeness' });
  const editBtn = async () => btn(tx('Edit text', 'تعديل النصوص'), 'Secondary', 'SM');
  const exportBtn = async () => btn(tx('Export', 'تصدير'), 'Ghost', 'SM', 'Download');
  const langs = card([
    await langRow('English', tx('Built-in', 'مدمجة'), 'Neutral', tx('3 custom texts · Used on this Mac', '3 نصوص مخصّصة · مستخدمة على جهاز Mac هذا'), null, [await editBtn(), await exportBtn()]),
    await langRow('العربية', tx('Built-in', 'مدمجة'), 'Neutral', tx('No custom text', 'لا نصوص مخصّصة'), null, [await editBtn(), await exportBtn()]),
    await langRow('Français', tx('Language pack', 'حزمة لغة'), 'Accent', tx('From English · 186 of 248 strings translated', 'من الإنجليزية · 186 من 248 نصًا مترجمًا'), packExtra,
      [await editBtn(), await btn(tx('Translate with Diwan', 'الترجمة عبر ديوان'), 'Ghost', 'SM', 'Sparkle')]),
  ], { name: 'Languages' });
  const tl = async (kind, title, time, detail, line) => I('Timeline', { Kind: kind }, { Title: title, Time: time, Detail: detail, 'Show line': line });
  const history = card([Vt([
    await tl('Human', tx('You published 5 text changes in English', 'نشرتَ 5 تغييرات على النصوص الإنجليزية'), tx('Today 14:02', 'اليوم 14:02'), 'MacBook Pro', true),
    await tl('Decision', tx('Diwan translated 174 strings into Français', 'ترجم ديوان 174 نصًا إلى الفرنسية'), tx('Yesterday 18:40', 'أمس 18:40'), tx('You approved it on iPhone', 'وافقتَ عليها من iPhone'), true),
    await tl('Human', tx('You reset 1 Arabic text to built-in', 'أعدتَ نصًا عربيًا واحدًا إلى النص المدمج'), tx('Mon 09:15', 'الاثنين 09:15'), 'MacBook Pro', false),
  ], { gap: 0, pad: [8, 0], name: 'Timeline' })], { name: 'History' });
  fwAll(history.children[0]);
  const device = card([H([
    Vt([await T(tx('Use built-in text on this device', 'استخدام النصوص المدمجة على هذا الجهاز'), 'Body/M Strong'),
      await T(tx('Ignores custom text on this Mac until you turn it off', 'يتجاهل النصوص المخصّصة على جهاز Mac هذا حتى توقفه'), 'Body/S', 'text/secondary')], { gap: 2 }),
    await I('Toggle', { On: 'False', State: 'Default' }),
  ], { justify: 'SPACE_BETWEEN', pad: [14, 0], name: 'Settings row' })], { name: 'This device' });
  add(col,
    Vt([await secHead(tx('LANGUAGES', 'اللغات')), langs], { gap: 8, name: 'Languages section' }),
    Vt([await secHead(tx('HISTORY', 'السجل'), tx('See all', 'عرض الكل')), history], { gap: 8, name: 'History section' }),
    Vt([await secHead(tx('THIS DEVICE', 'هذا الجهاز')), device], { gap: 8, name: 'Device section' }));
  for (const s of col.children) if (s.children) fwAll(s);
  shots.push({ id: f.id, h: col.height });
}
return { created, shots };
