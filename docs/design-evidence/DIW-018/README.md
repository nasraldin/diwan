# DIW-018 · S17 Languages & text (desktop)

Figma: *Diwan — Desktop App* `hSP2B27tqrvRslqODuVMeU`, page **06b · Languages & text (S17)** `162:2`, section `162:3`.
Frame map: [S17 › Design](../../screens/S17-languages.md).

| File | What |
|---|---|
| `overview.png` | The whole section: 12 rows × EN·Light, EN·Dark, AR·Light, AR·Dark |
| `languages-en-light.png` | A · Languages |
| `editor-en-light.png`, `editor-ar-dark.png` | C · Text editor |
| `review-ar-light.png` | E · Review & publish |
| `scripts/s17-lib.js` | Builder helpers pasted at the top of each `use_figma` call: ids, RTL rules (reverse rows, right-align, Readex Pro), `prepare()` clones an S09 frame and adds the menu item |
| `scripts/row-a.js` | Row A, as an example of a row script |

Validation (read back from Figma): 48 frames, 2,272 instances, 0 image fills, fonts Geist / Geist Mono / Readex Pro, no content past the 900 px window. Every frame was screenshotted and checked; fixes made along the way are listed in `docs/design/HANDOFF.md`.

## iOS & iPadOS subset (12 November 2026)

Figma: *Diwan — iOS & iPadOS* `QdwuJKU1XuAwM1mKcXFUMS`, page **17 · Languages & text (S17)** `64:83`. Frame map and decisions: [S17 › Design (iOS & iPadOS)](../../screens/S17-languages.md#design-figma--ios--ipados--17--languages--text-s17). Built through the official Figma MCP from the published *Diwan — Design System* library (instances, colour variables, iOS text styles); nothing published. Figma session `e8f540cb-ffae-4787-972b-60b7fb2afa3f`.

| Section | Frames |
|---|---|
| iPhone `64:84` | 21 rows × EN·Light, EN·Dark, AR·Light, AR·Dark = 84 (402 × 874) |
| iPad `68:6775` | 21 states × landscape and portrait × the four variants = 168 (1376 × 1032, 1032 × 1376) |

| File | What |
|---|---|
| `scripts/s17-ios-lib.js` | The iPhone builder: every state as a function, on top of the iPhone lib (`../DIW-008/scripts/ios-lib.js`). The iPad rows clone each iPhone frame's content into the iPad shell from `../DIW-013/scripts/ipad-lib.js`. Stored in the iOS file as shared plugin data `diwan/s17-ios` |

Copy reuses the desktop S17 wording where the same thing is said (statuses, history, review, terms, source changed) and follows [19](../../19-voice-and-copy.md): «جهاز iPhone هذا», «جهاز Mac», keys and placeholders in Geist Mono, U+2066 … U+2069 around Latin inside Arabic sentences, U+200F before an Arabic line that starts with a Latin name.

Checks:
- Every row has its four frames (audit by script: iPhone 21 rows, 84 frames; iPad 42 rows, 168 frames).
- The only texts off the library styles are Arabic strings shown inside English frames (190), which need Readex Pro because Geist has no Arabic letters — the same rule as the desktop S17 frames.
- Screenshots looked at, English and Arabic, light and dark: iPhone Languages, Edit text, Single string (EN and AR), Plural string, Review & publish (AR), Conflict (AR), Locked (AR), Waiting (AR), Offline (AR), Empty (AR), Settings entry (AR); iPad Languages (AR), Single string (AR), Loading (AR). Fixed in place: text-field values and the device-language value falling back to the component's Arabic default, the *Use built-in text* toggle state, the plural count picker (Tags instead of Chips), the review sheet's secondary action colour and Arabic alignment, the conflict and locked copy, the loading subtitle.
- Not checked: Dynamic Type, VoiceOver order.

Later fixes (12 November 2026): the library **Progress** fill now scales with the bar (published), so the bars fill their rows again; Arabic values in Text Fields inside English frames are right-aligned (an instance override, now in the builder's `field()`); the Arabic plural fields show their own labels («صفر · 0» …) instead of the component default; English and ICU text inside Arabic lines is isolated with U+2066 … U+2069; Arabic plural values that start with `#` begin with U+200F. Review & publish on iPad uses the library *Bottom Sheet* · Form sheet and the iPad *Status Bar*. A translate icon (still `Icon/Message` on desktop) remains a library candidate.
