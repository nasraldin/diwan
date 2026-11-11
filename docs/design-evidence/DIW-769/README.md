# DIW-769 · Composer controls (first states)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **09 · Assistant (S16)**, section `77:2`, three new rows at the end. Written from [composer](../../platform/composer.md).

| State | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Controls: Automatic, limits, voice, send; scope, where and autonomy below | `229:10005` | `229:10151` | `229:10297` | `229:10443` |
| Model menu open: Automatic, the models of one account, an account that is cooling down and cannot be chosen | `229:10589` | `229:10869` | `229:11105` | `229:11385` |
| A pinned model with its effort level, and the limits popover | `229:11621` | `229:11787` | `229:11952` | `229:12118` |

## Parts

The composer is composed in place: the fills, stroke, effect style and buttons of the library *Composer*, with a control row of pills (library colour variables and the caption text style, the library chevron and shield icons). The model menu uses *Menu Item* instances; the limits popover is an *Account Meter* instance. Effort is shown only with a pinned model, as the specification says.

## Checked

Looked at the model menu in EN·Light, and the pinned state in EN·Light and AR·Dark after two fixes (the control row overflowed in Arabic, and the popovers were anchored to the wrong side). The other nine frames were not looked at one by one.

## Second pass

The 12 frames above now use the library part *Composer With Controls* (`composer-on-library-part-en-dark.png`). Two more states, same section:

| State | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Commands menu: "/pl" typed, the matching commands with their one-line descriptions, the first highlighted | `266:12176` | `266:12605` | `266:12986` | `266:13415` |
| Attachments: two files as chips, and the provider they will be sent to named | `266:13796` | `266:14106` | `266:14416` | `266:14726` |

Looked at the commands menu in EN·Light and attachments in AR·Dark. Command names stay left to right in Arabic, as the specification says.

**The Filled state went wrong once.** It was added to the library by copying a variant, and the copy lost its property bindings, so after publishing, the 16 frames switched to it showed the placeholder text and no effort pill. The frames were put back on Default (a check confirmed each shows its own text again), the bindings were restored in the library, and a check now compares the number of bindings in every variant of every part on the parts page: all agree. An **Answering** state was added too (Send becomes Stop, drawn as a square because the library has no stop icon). Both are in the library, **not published**: `library-composer-states.png`. Until then the frames show typed text in the placeholder colour.

## Third pass

After the corrected part was published, the 16 frames with typed text were switched to **Filled**; a check confirmed each still shows its own text and its effort pill. Three more states, same section:

| State | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Answering: Send has become Stop | `269:14951` | `269:15286` | `269:15589` | `269:15924` |
| Effort menu: the model's own levels, its default marked, a note that higher levels use limits faster | `269:16227` | `269:16656` | `269:17045` | `269:17474` |
| Where menu: Automatic, each machine with its state and capacity, an option this host cannot provide shown as unavailable | `269:17863` | `269:18255` | `269:18644` | `269:19036` |

Looked at Answering (EN·Light, `answering-en-light.png`), the effort menu (AR·Dark, `effort-menu-ar-dark.png`) and the where menu (EN·Light). The where menu covered the composer and cut off one line; it was widened and moved above the composer, a check found no text outside it, and it was not looked at again.

The effort level names (Low, Medium, High, Max) are examples: each provider's own names are shown in the product.

## Fourth pass

| State | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Scope menu: this project, another project, the whole workspace, a local folder | `270:17174` | `270:17645` | `270:18062` | `270:18533` |
| Autonomy explanation: the preset, where it is set and whether it is locked, what it means, and a link to change it (the composer does not change it) | `270:18950` | `270:19338` | `270:19725` | `270:20113` |
| Connections: on, off, needs sign-in, failed; Manage; "only for this conversation" | `270:20500` | `270:20936` | `270:21369` | `270:21805` |

Looked at the autonomy explanation (EN·Light) and connections (AR·Dark). The scope menu was not looked at. A check found no text outside any of the twelve menus.

**Connections opens from the + button.** A new state, *Add menu* (`274:70513`, `274:70942`, `274:71330`, `274:71759`): attach a file, a task or a screenshot, and Connections as a submenu showing how many are on. The four standalone Connections frames are renamed *superseded by Add menu*. Looked at EN·Light (`add-menu-connections-en-light.png`). This is a design decision made here, not one the specification states; the composer specification should say it.

## Voice states in the library

*Composer With Controls* has two more states, **Listening** (the microphone highlighted) and **Voice unavailable** (dimmed), with the same bindings as Default. Published and drawn:

| State | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Voice, listening: the microphone highlighted, and a line saying it runs on this Mac and nothing is sent until send is pressed | `279:42794` | `279:43174` | `279:43510` | `279:43890` |
| Voice not available for the language: the microphone dimmed, and a line saying why and that no network service is used | `279:44226` | `279:44595` | `279:44931` | `279:45300` |
| The composer with controls on the Run view (page 04, section `101:53202`): the agent's model, its limit, scope, where and autonomy | `279:20912` | `279:21114` | `279:21281` | `279:21483` |

Looked at listening (EN·Light, `voice-listening-en-light.png`) and the Run view (AR·Dark, `run-view-composer-ar-dark.png`). The not-available state was not looked at.

## Not done: still owed by DIW-769

- Attachments: the local-only warning, limits reached, an image refused by a model that cannot read images. Commands: no match, keyboard focus.
- A multi-line draft at its height limit, focus and disabled states.
- The limits popover with several windows, an estimate ("≈"), "not reported", and an API-key account's budget.
- An unavailable isolation class, and a less capable fallback named before continuing.

## Library gaps

- **A composer with a control row** as a library part (a new variant of *Composer*), with a **control pill** part. Both are built in place here.
- **A limits popover** with one row per window; *Account Meter* shows one.
- The model names (Opus, Sonnet) are examples. Diwan ships no model list; the adapters report them.
