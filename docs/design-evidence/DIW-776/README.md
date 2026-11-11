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

## Not done: still owed by DIW-776

- The other states: search with results and with none, a deep-linked setting highlighted, a locked setting, Undo, the recent-sign-in prompt, the narrow-width layout.
- The account menu at the foot of the sidebar.
- The backdrop is the empty app shell. It should be a real screen (Home), since the modal opens over whatever the owner is doing.
- The content pane still shows the old *Appearance & language* rows. The new Appearance content is DIW-777.
- The 56 page-layout frames in the section are untouched and are not yet marked as superseded.

## Library gaps found

- **A settings modal shell** as a library part. The modal here is a frame composed in place; it should become a component before more rows are drawn.
- **A plain search field.** *Toolbar Search* always shows the ⌘K hint and has no property to hide it, so the modal's search shows a shortcut that does not apply.
- **Icons:** no `Icon/Keyboard` and no `Icon/Palette`. Keyboard uses the list icon and Appearance the eye icon as stand-ins.
- **A group label** for a section list (the *You* and *Workspace* captions are text in a frame).

## Arabic

Section names follow the glossary where it has the term (الإعدادات، الوكلاء، المشاريع، الأجهزة، شريط for the Notch). The new names («تسجيل الدخول والأمان»، «الميزات التجريبية»، «الاستقلالية والسياسات»، «الأجهزة والمفاتيح»، «المهارات والاتصالات»، «الخصوصية والبيانات»، «سجل النشاط») are proposals for the owner to confirm; they enter the glossary with their catalog keys in the build task.
