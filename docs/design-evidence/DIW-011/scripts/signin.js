// ===== S12 Sign-in & pairing (web) builder (DIW-011) =====
// Stored as shared plugin data ('diwan','web-signin'); loaded after the lib.
// The web app is served by the owner's Diwan server, so there is no server address step and the web never creates the
// owner (S12 › iOS / web). A browser signs in with the owner's password (and two-step code), a passkey, a recovery code,
// or a one-time pairing code shown on a signed-in Mac (docs/14 §3b). Centred 440 px card on 1440–768; no card on 390.
function SIGNINB(L){
const { T, H, Vt, fw, fwAll, spacer, surface, I, setP, cap, btn, glass, icon, frame, section, rowLabel, page, overlay, tx, isAR, bp, theme, paint } = L;
L.addKeys({ Seg2:'7c05e9e7100e90b0f4e0557b9d6446e603ab1c3a', Lockup:'0a7ffa2fbf0a8b38494041fcfb386956a5ed882e', Alert:'8893522dabeb42c7ad75cb35bd137714040aae71' });
const ROWS = [
  ['Sign in', 'Sign in with the owner account (password, passkey, recovery code or a pairing code)'],
  ['Two-step code', 'Two-step code after a right password'],
  ['Wrong password', 'Wrong password'],
  ['Locked', 'Locked after 5 tries: password and recovery codes wait, the passkey still works'],
  ['Passkey', 'Passkey: waiting for the browser’s prompt'],
  ['Recovery code', 'Recovery code'],
  ['Pair with a code', 'Pair this browser with a one-time code from the Mac (Settings › Devices and sessions › Pair a device)'],
  ['Code expired', 'Pairing code expired or already used'],
  ['Signed in', 'Signed in: this browser is now a device; other devices were told'],
  ['Welcome back', 'Welcome back: passkey first'],
  ['No owner yet', 'No owner yet: the owner account is created on the Mac, never on the web'],
];
const EMAIL = 'nasr@example.com', HOST = 'diwan.tail4c2e.ts.net';
// Emails, passwords and codes are left-to-right inputs, also in Arabic (S12 › Arabic)
async function field(label, value, o={}) { const f = await I('Field', {State: o.state || 'Filled'}, {Label: label, Value: [value, value], 'Show helper': !!o.helper, ...(o.helper ? {Helper: o.helper} : {}), 'Show trailing icon': false}); if (isAR() && value) for (const t of f.findAll(n => n.type === 'TEXT' && n.characters === value)) t.textAlignHorizontal = 'LEFT'; return f; }
async function link(en, ar) { return btn([en, ar], 'Ghost', 'SM'); }
async function title(en, ar, sub) { const t = await T(tx(en, ar), bp() === 's' ? 'Title/M' : 'Title/L'); const s = sub ? await T(tx(sub[0], sub[1]), 'Body/S', 'ts') : null; const c = Vt([t, s], {gap: 6, name: 'Title'}); fwAll(c); return c; }
async function primary(en, ar, state) { const c = await cap([en, ar], 'Prominent', 'LG', {state: state || 'Default'}); return c; }
async function tile(iconName, tone) { const t = figma.createAutoLayout('HORIZONTAL', {name: 'Icon tile', itemSpacing: 0}); t.fills = [paint(tone)]; t.cornerRadius = 14; t.resize(48, 48); t.primaryAxisSizingMode = 'FIXED'; t.counterAxisSizingMode = 'FIXED'; t.primaryAxisAlignItems = 'CENTER'; t.counterAxisAlignItems = 'CENTER'; t.appendChild(await icon(iconName, 22)); return t; }
async function body(state) {
  const pw = ['Password', 'كلمة المرور'], em = ['Email', 'البريد الإلكتروني'];
  const passkeyBtn = async () => btn(['Sign in with a passkey', 'تسجيل الدخول بمفتاح المرور'], 'Secondary', 'MD', 'Fingerprint');
  const links = async (...ls) => { const r = Vt(await Promise.all(ls.map(([e, a]) => link(e, a))), {gap: 0, name: 'Links'}); return r; };
  switch (state) {
    case 'Sign in': return [await title('Sign in to Diwan', 'تسجيل الدخول إلى ديوان', ['Use your Diwan owner account.', 'استخدم حساب المالك في ديوان.']), await field(em, EMAIL), await field(pw, '••••••••••••', {state: 'Focus'}), await primary('Sign in', 'تسجيل الدخول'), await passkeyBtn(), await links(['Use a recovery code', 'استخدام رمز استرداد'], ['Pair with a code from your Mac', 'الإقران برمز من جهاز Mac'])];
    case 'Two-step code': return [await title('Enter your two-step code', 'أدخل رمز التحقق بخطوتين', ['Open your authenticator app and enter the 6-digit code for Diwan.', 'افتح تطبيق المصادقة وأدخل الرمز المكوّن من 6 أرقام الخاص بديوان.']), await field(['Two-step code', 'رمز التحقق بخطوتين'], '481 207', {state: 'Focus'}), await primary('Continue', 'متابعة'), await links(['Use a recovery code', 'استخدام رمز استرداد'], ['Back to password', 'العودة إلى كلمة المرور'])];
    case 'Wrong password': return [await title('Sign in to Diwan', 'تسجيل الدخول إلى ديوان', ['Use your Diwan owner account.', 'استخدم حساب المالك في ديوان.']), await field(em, EMAIL), await field(pw, '••••••••••', {state: 'Error', helper: ['That password isn’t right. Try again.', 'كلمة المرور غير صحيحة. أعد المحاولة.']}), await primary('Sign in', 'تسجيل الدخول'), await passkeyBtn(), await links(['Use a recovery code', 'استخدام رمز استرداد'])];
    case 'Locked': return [await title('Sign in to Diwan', 'تسجيل الدخول إلى ديوان', ['Use your Diwan owner account.', 'استخدم حساب المالك في ديوان.']), await I('Alert', {Tone: 'Error'}, {Title: ['Too many tries · wait 1 minute', 'محاولات كثيرة · انتظر دقيقة واحدة'], Body: ['Sign-in is locked for a minute. Your other devices were told about it. You can still use your passkey.', 'قُفل تسجيل الدخول دقيقة واحدة، وأُبلغت أجهزتك الأخرى بذلك. ما زال بإمكانك استخدام مفتاح المرور.'], 'Show actions': false}), await field(pw, '', {state: 'Disabled'}), await primary('Try again in 0:48', 'إعادة المحاولة بعد 0:48', 'Disabled'), await passkeyBtn()];
    case 'Passkey': return [await tile('Fingerprint', 'accSub'), await title('Sign in with your passkey', 'تسجيل الدخول بمفتاح المرور', ['Follow your browser’s prompt. Touch ID, Face ID or a security key all work.', 'اتبع ما يطلبه المتصفح. يمكنك استخدام Touch ID أو Face ID أو مفتاح أمان.']), await primary('Waiting for your passkey…', 'بانتظار مفتاح المرور…', 'Loading'), await links(['Use password instead', 'استخدام كلمة المرور بدلًا من ذلك'])];
    case 'Recovery code': return [await title('Use a recovery code', 'استخدام رمز استرداد', ['Enter one of the 10 codes you saved when you set up Diwan. Each code works once.', 'أدخل أحد الرموز العشرة التي حفظتها عند إعداد ديوان. يصلح كل رمز مرة واحدة.']), await field(['Recovery code', 'رمز الاسترداد'], 'K7QF-2M9D', {state: 'Focus'}), await primary('Sign in', 'تسجيل الدخول'), await links(['Back to password', 'العودة إلى كلمة المرور'])];
    case 'Pair with a code': return [await tile('Laptop', 'accSub'), await title('Pair this browser', 'إقران هذا المتصفح', ['On your Mac, open Diwan › Settings › Devices and sessions and choose Pair a device. Enter the code it shows.', 'على جهاز Mac، افتح ديوان › الإعدادات › الأجهزة والجلسات واختر «إقران جهاز»، ثم أدخل الرمز الذي يظهر.']), await field(['Pairing code', 'رمز الإقران'], '7Q4-K2M', {state: 'Focus', helper: ['The code works once.', 'يصلح الرمز مرة واحدة.']}), await primary('Pair', 'إقران'), await links(['Sign in with your password instead', 'تسجيل الدخول بكلمة المرور بدلًا من ذلك'])];
    case 'Code expired': return [await tile('Laptop', 'accSub'), await title('Pair this browser', 'إقران هذا المتصفح', ['On your Mac, open Diwan › Settings › Devices and sessions and choose Pair a device. Enter the code it shows.', 'على جهاز Mac، افتح ديوان › الإعدادات › الأجهزة والجلسات واختر «إقران جهاز»، ثم أدخل الرمز الذي يظهر.']), await field(['Pairing code', 'رمز الإقران'], '7Q4-K2M', {state: 'Error', helper: ['This code has expired or was already used. Get a new one on your Mac.', 'انتهت صلاحية هذا الرمز أو استُخدم من قبل. احصل على رمز جديد من جهاز Mac.']}), await primary('Pair', 'إقران'), await links(['Sign in with your password instead', 'تسجيل الدخول بكلمة المرور بدلًا من ذلك'])];
    case 'Signed in': return [await tile('Check', 'succSub'), await title('This browser is signed in', 'سُجّل الدخول في هذا المتصفح', [`Nasr’s Diwan · ${HOST}. You’ll find this browser in Settings › Devices and sessions, and your other devices were told.`, `‏ديوان نصر · ${HOST}. ستجد هذا المتصفح في الإعدادات › الأجهزة والجلسات، وأُبلغت أجهزتك الأخرى بذلك.`]), await primary('Open Home', 'فتح الرئيسية')];
    case 'Welcome back': return [await tile('User', 'accSub'), await title('Welcome back, Nasr', 'أهلًا بعودتك يا نصر', [`Nasr’s Diwan · ${HOST}`, `‏ديوان نصر · ${HOST}`]), await primary('Sign in with your passkey', 'تسجيل الدخول بمفتاح المرور'), await links(['Use password', 'استخدام كلمة المرور'], ['Use a recovery code', 'استخدام رمز استرداد'])];
    case 'No owner yet': return [await tile('Laptop', 'subtle'), await title('Set up Diwan on your Mac first', 'أعِدّ ديوان على جهاز Mac أولًا', ['The owner account is created in the Diwan app on your Mac. Once it exists, you can sign in here.', 'يُنشأ حساب المالك من تطبيق ديوان على جهاز Mac، وبعد إنشائه يمكنك تسجيل الدخول من هنا.']), await primary('Check again', 'إعادة التحقق')];
  }
}
async function build(s, k, i, col, state) {
  const f = await frame(s, k, i, col, `S12 · Web sign-in · ${state}`);
  f.layoutMode = 'VERTICAL'; f.primaryAxisAlignItems = 'CENTER'; f.counterAxisAlignItems = 'CENTER'; f.itemSpacing = 24; L.pad(f, k === 's' ? [24, 20, 24, 20] : 40);
  const lock = await I('Lockup', {Theme: theme(), Language: isAR() ? 'Arabic' : 'English'}); lock.resize(lock.width * 0.75, lock.height * 0.75);
  const kids = (await body(state)).filter(Boolean);
  const c = Vt(kids, {gap: 14, name: 'Card', pad: k === 's' ? 0 : 28});
  if (k !== 's') surface(c, {fill: 'surface', stroke: 'hair', radius: 24, shadow: 'Shadow/MD'});
  f.appendChild(lock); f.appendChild(c);
  if (k === 's') { c.layoutSizingHorizontal = 'FILL'; } else { c.resize(440, c.height); c.counterAxisSizingMode = 'FIXED'; c.primaryAxisSizingMode = 'AUTO'; }
  for (const ch of c.children) { if (ch.name === 'Icon tile' || ch.name === 'Avatar') continue; ch.layoutSizingHorizontal = 'FILL'; }
  for (const ch of c.children) if (ch.name === 'Links') for (const b of ch.children) b.layoutSizingHorizontal = 'HUG';
  const seg = await I('Seg2', {Selected: isAR() ? 'Second' : 'First', State: 'Default'}, {'Label 1': 'English', 'Label 2': 'العربية'});
  const foot = Vt([seg, await T(HOST, 'Mono/S', 'tt', {dir: 'ltr', align: 'CENTER'})], {gap: 10, name: 'Footer', align: 'CENTER'});
  f.appendChild(foot);
  return f;
}
async function row(i, k, cols=[0,1,2,3]) {
  await page('01 · Device pairing & sign-in');
  const s = await section('S12 · Web sign-in', k, 'S12 · Web sign-in & pairing', 'Web, responsive. The web app is served by the owner’s Diwan server, so there is no address step, and the web never creates the owner. Sign in with the owner’s password (and two-step code), a passkey, a recovery code, or a one-time pairing code from a signed-in Mac. Centred 440 px card on 1440–768; full width on 390. Library parts only; EN/AR × Light/Dark.');
  await rowLabel(s, k, i, `${i + 1} · ${ROWS[i][1]}`);
  const ids = []; for (const col of cols) ids.push((await build(s, k, i, col, ROWS[i][0])).id);
  return ids;
}
return { row, ROWS };
}
// ===== end signin =====
