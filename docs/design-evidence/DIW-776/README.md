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

## Third pass: the account menu and the library

**Account menu.** Page **01 · Home**, section `79:2`, a new row *S01 · Home · Account menu*: EN·Light `221:8502`, EN·Dark `221:8733`, AR·Light `221:8911`, AR·Dark `221:9142`. An account row at the foot of the sidebar and the open menu with the nine items the specification lists (Settings, Usage, Language, Keyboard shortcuts, Help, Report a problem, About and updates, Lock, Sign out). Evidence: `account-menu-en-dark.png`; EN·Light and AR·Dark were also looked at with an earlier, shorter menu.

**Library (*Diwan — Design System*, `JxR18l6GTSHFpcfXbFd2I2`), changed and not yet published:**

- New part **Account Row** (`320:1323`): Default, Hover and Focus, expanded and collapsed, both directions. Added to the foot of all four *Sidebar* variants (`library-sidebar-with-account-row.png`).
- **Unbound layers fixed.** In 26 component sets, variants other than Default had layers that ignored their properties (372 layers), among them *Settings Row* (Focus), *Mode Menu* (Focus, Disabled), *Capsule Button*, *Menu Item*, *Nav Item*, *Workspace Switcher* and *Text Field*. Each was bound to the same property as its Default variant; no existing binding was changed.
- ***Toolbar Search*** has a new **Show shortcut** property, so a search field can hide the ⌘K hint.

## Fourth pass: after the library was published

The owner published the library on 11 November 2026. Then, in the Desktop App file:

- **Account row on every sidebar.** 628 local sidebar frames on 14 pages gained an *Account Row* at the foot (first-run pages are left alone: no account exists there yet), and 56 library *Sidebar* instances were moved to the published version. No sidebar overflowed. Evidence: `sidebar-account-row-board-ar-dark.png`; a collapsed Board frame was also looked at.
- The four account-menu frames now use *Account Row* instead of the stand-in.
- **Search field.** All 88 Settings modal frames use the published *Toolbar Search* with the ⌘K hint hidden.
- **Deep-linked setting.** The *Locked and linked* frames (`214:19931`, `214:20225`, `214:20512`, `214:20806`) now show the changed row in the *Settings Row* Focus variant with its own text, and the locked row's mode menu shows "Ask".

Existing instances elsewhere in the file still point at the older published version of the 26 fixed parts. Their Default variants were never affected; accept the library update in Figma's Libraries panel to move them all.

## Fifth pass: Arabic text lost after the library update

Publishing also released an older, pending library change: the Arabic variants of about 25 parts (Nav Item, Workspace Switcher, Breadcrumb, Project Item, Settings Row and others) now read their text from separate "… AR" properties. Once the update reached the Desktop App file, every Arabic instance showed the part's default Arabic text (every sidebar item read «الرئيسية»). The designed text was still stored on each instance in the original property.

It was restored across all 15 pages: for each Arabic instance whose new property was still at its default while the original held the designed text, the text was copied across (about 7,000 instances; 2,682 on the Settings page alone). One batch timed out and was rerun; a recount on four pages found only instances whose designed text equals the default. Looked at: one Settings frame in AR·Dark after the restore. Other pages were checked by count, not by eye.

The **Notch file** uses the same library and has not been checked for this.

## Sixth pass: library parts for what was built in place

Added to *Diwan — Design System* on a new page **Parts · Settings, composer, library** (`332:42348`), **not yet published** (`library-new-parts.png`):

| Part | Set | Variants | Replaces |
|---|---|---|---|
| **Settings Control Row** | `332:42459` | Control (None, Toggle, Select, Button, Value, Mode) × Direction | The rows built in place in every Settings section, the extension screens and the lifecycle screens |
| **Checkbox** | `332:42508` | Checked × Direction × State (Default, Focus, Disabled) | The toggle used for "I understand" in the export dialog |
| **Control Pill** | `332:42533` | Direction × State (Default, Focus); label, optional icon and chevron | The pills in the composer's control row |
| **Context Bar** | `332:42554` | Tone (Normal, Warning) × Direction | The bar built in place in the run details rail |
| **Library Item** | `332:42575` | Direction × State (Default, Focus) | The cards in the Library grid |

Every text and visibility property is bound in every variant, and Arabic variants read the "… AR" properties, as the rest of the library now does. Looked at the page once; then the Mode control's label in the row was corrected from "Auto" to "Ask" and not looked at again.

**The frames in the Desktop App file still use the built-in-place versions.** Swapping them for these parts is owed, after the library is published and its update is accepted in that file.

Still built in place, with no library part: the Settings modal shell, the composer with its control row, a dialog with free content, a limits popover with several windows, a search-result row.

## Seventh pass: the frames moved onto the library parts

After the five parts were published, the built-in-place versions in the Desktop App file were replaced by instances:

| Part | Replaced | Where |
|---|---|---|
| Settings Control Row | 571 rows | every Settings section and extension screen (page 06) |
| Settings Control Row | 160 rows | the six lifecycle screens (page 10) |
| Library Item | 32 cards | the Library grid |
| Control Pill | 64 pills | the composer frames |
| Context Bar | 8 bars | the run details rail |
| Checkbox | 4 | the export dialog's "I understand" |

Each replacement read the text and the control's state from the old layers first. Eight groups on page 06 were left as they are: they hold a segmented control, which the row part does not offer. Looked at after the swap: Autonomy and policy (EN·Light), Sign-in and security (AR·Dark), the composer (AR·Dark), run details near the limit (EN·Light), the export dialog (EN·Light, `../DIW-765/export-dialog-private-checkbox-en-light.png`). The composer's popovers were then moved above the composer box so they no longer cover the typed text; that last move was not looked at.

### Icons drawn incomplete, and repaired

After the colour variables moved, many icons across the file rendered with part of their shape missing (the Board icon as a plain square, search without its handle). Their stroke outlines were stale. Re-applying each icon vector's stroke weight rebuilt them: about 15,000 outlines on 13 pages, none failed. Looked at one Settings frame and one Arabic Board frame afterwards (`rows-swapped-icons-restored-en-light.png`); other pages were checked by count only. If an icon still looks cut off anywhere, nudging its stroke weight fixes it.

## Eighth pass: the remaining library parts

Added to the page *Parts · Settings, composer, library* in the Design System, **not yet published**:

| Part | Set | What it is |
|---|---|---|
| **Settings Modal** | `338:42660` | The shell: section list with search and the two groups (each Nav Item exposed), close button, a content slot. Both directions (`library-settings-modal.png`) |
| **Composer With Controls** | `338:42863` | Text, attach, model, effort (shown by a property), limits, voice, send; scope, where and autonomy below. Direction × Default, Focus (`../DIW-769/library-composer-with-controls.png`) |
| **Sheet** | `337:42470` | A dialog with free content: title, one sentence, a content slot, two buttons |
| **Slot** | `337:42440` | The placeholder a content slot swaps |
| **Theme Card** | `337:42430` | Selected × Direction; takes its theme as a variable mode |
| **Accent Swatch** | `337:42439` | Selected; takes its accent as a variable mode |
| **Settings Control Row** | `332:42459` | Two new variants, *Control=Segmented* |

Looked at Settings Modal, Composer With Controls and Sheet once. Then the modal's section icons, the Sheet's button labels and the composer's text style were corrected and not looked at again. Theme Card and Accent Swatch were not looked at as parts (the same drawing is in the pickers).

**After the library was published, three of them are in use:** the pickers use *Theme Card* (48) and *Accent Swatch* (72), the eight groups with a segmented control use the new row variant, and the 12 composer frames use *Composer With Controls* with their text and pill labels carried over. Looked at the composer in EN·Dark (`../DIW-769/composer-on-library-part-en-dark.png`) and the applied picker in AR·Light.

**Not moved, on purpose: *Settings Modal* and *Sheet*.** Both take their content through a slot, and a slot holds a component. Moving the hundred-odd modal frames, the export dialog and the theme editor onto them would mean turning each frame's content into a local component of its own. That is the right structure for code and for new screens, and poor value for existing drawings, so those frames stay composed in place. The two parts are the reference for the build and for any new modal or dialog drawn from now on.

Found: *Composer With Controls* has no filled state, so typed text shows in the placeholder colour.

## Ninth pass: library fixes waiting for one publish

- **Icon/Stop** added (key `6565f4da…`); the composer's Answering state uses it instead of a drawn square.
- **Banner:** an Icon property, an alert icon by default for Warning and Danger (it showed a pause glyph), and a body that wraps.
- **Activity Heatmap** description no longer says "no streak".
- **Default tile colours:** four values darkened just enough for the white icon to reach 3 : 1 — orange in Light (`#f08c28` → `#d87e24`) and green, orange and teal in Dark. The other tiles already met it. After publishing it was looked at on the Run screen in Light and on the composer in Dark: the tiles read as before, slightly deeper. The stop icon shows in the composer's Answering state. The banner's alert icon had to be set on each warning banner by hand (8 in the export dialogs): an icon property has one default for the whole part, so Warning and Danger cannot default to a different icon than Info.

## Tenth pass: window controls in the collapsed sidebar

The owner reported that the window controls are off-centre in the collapsed sidebar, in the design and in the running app. In the library *Sidebar*, both collapsed variants had the controls 16 px from one edge and 4 px from the other; they are now centred (10 px each side), checked by measurement and by eye. Every other item in the rail was already centred. Not published yet; the collapsed frames in the Desktop App file use the library part and follow on the next publish. The same fault in the app is DIW-859.

## Not done: still owed by DIW-776

- The narrow-width layout.
- The backdrop of the modal frames is the empty app shell. It should be a real screen (Home).
- The first modal row still shows the old *Appearance & language* content; the new one is in DIW-777.
- The 56 page-layout frames in the section are untouched and are not yet marked as superseded.
- The search-result and policy rows all carry the same tile icon; each should have its own.
- The sidebars are still local frames, not the library *Sidebar*; they now match it, but a later library change will again not reach them.

## Library gaps still open

- **A settings modal shell** as a library part. The modal is a frame composed in place.
- **A settings row with any control** (toggle, select, button, value). The sections of DIW-777 and DIW-778 build it in place.
- **A search-result row** and a **filled state** for the search field.
- **Icons:** no `Icon/Keyboard` and no `Icon/Palette`.
- **A group label** for a section list.

## Arabic

Section names follow the glossary where it has the term (الإعدادات، الوكلاء، المشاريع، الأجهزة، شريط for the Notch). The new names («تسجيل الدخول والأمان»، «الميزات التجريبية»، «الاستقلالية والسياسات»، «الأجهزة والمفاتيح»، «المهارات والاتصالات»، «الخصوصية والبيانات»، «سجل النشاط») are proposals for the owner to confirm; they enter the glossary with their catalog keys in the build task.

After the owner published the library, a collapsed frame was looked at in the Desktop App file (`128:109566`, AR·Light): the window controls sit centred in the 72 px rail, 10 px each side ([image](collapsed-controls-ar-light.png)).
