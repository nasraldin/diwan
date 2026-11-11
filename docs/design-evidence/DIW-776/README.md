# DIW-776 · Settings modal (first row)

Built on 11 November 2026 through the official Figma MCP (Plugin API), in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **06 · Settings & Policies**, section `113:188`. Session `41964a7d-903b-49fb-9fb5-b9ff23139207`. Nothing was published to the library.

## What was built

One new row at the end of the section, **Settings · Modal · Appearance**, in the four variants:

| Variant | Frame | Modal |
|---|---|---|
| EN · Light | `210:16675` | `210:16754` |
| EN · Dark | `210:16980` | `210:17059` |
| AR · Light | `210:17283` | `210:17362` |
| AR · Dark | `210:17588` | `210:17667` |

Each frame is a clone of the S09 *Appearance* frame with the page's own settings list removed and a modal on a scrim: a section list (title, search, the **You** and **Workspace** groups, 17 sections with *Appearance* selected) and the content pane with a close button. In Arabic the list is on the right and the close button on the left.

Parts used: the Scrim and effect style of the existing *Confirm Auto* dialog, *Nav Item*, *Toolbar Search* and *Glass Icon Button* instances, 17 library icons, colour variables and the Title/M and Overline text styles. No raw colours, no images, no detached instances.

Evidence: `modal-appearance-en-light.png`, `modal-appearance-ar-dark.png` (screenshots of the frames after the fixes). Builder: `scripts/modal-row.js`.

## Checked

- Looked at EN·Light and AR·Dark after the fixes: the content fits the modal, the list is not clipped, every section has its own icon, Arabic is mirrored.
- EN·Dark and AR·Light were built by the same script and were **not** looked at separately.

## Second pass: four more states

Added on the same day, below the first row (y 18070 onward), each in the four variants (EN·Light, EN·Dark, AR·Light, AR·Dark):

| State | Frames | What it shows |
|---|---|---|
| Search results | `214:17883`, `214:18169`, `214:18448`, `214:18734` | A query in the search field, a count, and three matching settings with the section each belongs to; no section selected |
| Search, no results | `214:19013`, `214:19243`, `214:19472`, `214:19702` | The *Empty State* part (Filtered) with *Clear search* |
| Locked setting and Undo | `214:19931`, `214:20225`, `214:20512`, `214:20806` | *Autonomy and policy* selected; a locked row that says where it is locked; a row just changed, with the *Toast* (Undo) at the foot of the modal |
| Sign in again | `214:21093`, `214:21328`, `214:21563`, `214:21798` | The *Dialog* part over a second scrim: a recent sign-in is needed |

Parts used: *Settings Row*, *Mode Menu*, *Empty State*, *Toast*, *Dialog*, *Nav Item*. Evidence: `modal-search-results-en-light.png`, `modal-search-none-ar-dark.png`, `modal-locked-undo-en-light.png`, `modal-sign-in-again-ar-light.png`. I looked at those four and at AR·Dark of the locked state before its fixes; the other eleven frames were built by the same script and not looked at one by one.

## Not done: still owed by DIW-776

- **A deep-linked setting highlighted.** The *Settings Row* Focus variant cannot be used for it (see the library gaps), so the state is not drawn.
- The narrow-width layout.
- The account menu at the foot of the sidebar.
- The backdrop is the empty app shell. It should be a real screen (Home), since the modal opens over whatever the owner is doing.
- The content pane of the first row still shows the old *Appearance & language* rows. The new Appearance content is DIW-777.
- The 56 page-layout frames in the section are untouched and are not yet marked as superseded.
- The search-result and policy rows all carry the same tile icon; each should have its own.

## Library gaps found

- **A settings modal shell** as a library part. The modal here is a frame composed in place; it should become a component before more rows are drawn.
- **A plain search field.** *Toolbar Search* always shows the ⌘K hint and has no property to hide it, so the modal's search shows a shortcut that does not apply. It also has no filled state: the query is shown in the placeholder's colour.
- **Settings Row, Focus variant:** its label is not bound to the Label property and it has no description, in both directions, so it shows "Merge to main" whatever is set.
- **Mode Menu, Disabled state:** its label is not bound either; the locked row shows "Auto" where "Ask" was set.
- **A search-result row.** Results use *Settings Row* with the mode menu hidden; a result row with the section as a trailing label would be clearer.
- **Icons:** no `Icon/Keyboard` and no `Icon/Palette`. Keyboard uses the list icon and Appearance the eye icon as stand-ins.
- **A group label** for a section list (the *You* and *Workspace* captions are text in a frame).

## Arabic

Section names follow the glossary where it has the term (الإعدادات، الوكلاء، المشاريع، الأجهزة، شريط for the Notch). The new names («تسجيل الدخول والأمان»، «الميزات التجريبية»، «الاستقلالية والسياسات»، «الأجهزة والمفاتيح»، «المهارات والاتصالات»، «الخصوصية والبيانات»، «سجل النشاط») are proposals for the owner to confirm; they enter the glossary with their catalog keys in the build task.
