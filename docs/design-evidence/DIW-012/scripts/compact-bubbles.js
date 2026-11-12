// ===== After publishing Chat Bubble Width=Compact (DIW-012) =====
// Run once per page (one use_figma call per page) in Diwan — Desktop App and Diwan — iOS & iPadOS,
// after the owner has published the library and accepted the update in both files.
// Every Chat Bubble inside an Assistant panel (desktop and iPad) or on an iPhone frame (402 wide)
// switches to Width=Compact (wraps at 290 px) and its message text hugs again, so Arabic answers
// stop rendering as a 112 px column. Bubbles in wide layouts (S12 conversation, S16 full view) stay Regular.
// Usage: const PAGE_ID = '<page id>'; then paste the body below.
const page = await figma.getNodeByIdAsync(PAGE_ID); await figma.setCurrentPageAsync(page);
function deep(n, acc = []){ if ('children' in n) for (const c of n.children){ acc.push(c); deep(c, acc); } return acc; }
for (const f of [['Geist',['Regular','Medium']],['Readex Pro',['Regular','Medium']]]) for (const s of f[1]) await figma.loadFontAsync({ family: f[0], style: s });
const narrow = b => { let a = b.parent; while (a && a.type !== 'PAGE'){ if (/^(Trailing panel|Assistant panel|Panel body)$/.test(a.name)) return true; if (a.type === 'FRAME' && a.parent && (a.parent.type === 'SECTION' || a.parent.type === 'PAGE')) return a.width <= 440; a = a.parent; } return false; };
let switched = 0, skipped = 0, noAxis = 0;
for (const b of deep(page).filter(n => n.type === 'INSTANCE' && n.name === 'Chat Bubble')){
  if (!narrow(b)){ skipped++; continue; }
  if (!('Width' in b.componentProperties)){ noAxis++; continue; }
  b.setProperties({ Width: 'Compact' });
  for (const t of b.findAll(n => n.type === 'TEXT')) if (t.textAutoResize !== 'WIDTH_AND_HEIGHT') t.textAutoResize = 'WIDTH_AND_HEIGHT';
  switched++;
}
return { page: page.name, switched, skipped, noAxis };
