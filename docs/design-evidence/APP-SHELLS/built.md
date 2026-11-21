# Design System (`JxR18l6GTSHFpcfXbFd2I2`) — parts built on 17 Nov 2026

Nothing is published; the owner publishes. Everything below is on page **iOS & iPadOS** (`92:864`), section **iOS & iPadOS · Components** (`463:6204`, now 3072 × 18588 at 0,11219), except `iOS/Nav Bar`, which stays where it was on the Light kit board.

Language collection `VariableCollectionId:13:18`: English `13:2`, Arabic `13:3`. Every `Direction=LTR` variant has the English mode set, every `Direction=RTL` variant the Arabic mode.

## 1. Tokens (Color collection `VariableCollectionId:2:51`, all 8 modes)

| Token | Variable id | Key | Value | Scopes | Web syntax |
|---|---|---|---|---|---|
| `overlay/scrim` | `VariableID:724:72` | `776debe9c59fa7133622ff37c19ce7282a889137` | black 32% (high contrast 50%) | frame, shape fill | `var(--ds-overlay-scrim)` |
| `overlay/scrim-subtle` | `VariableID:724:73` | `d3129f34582b90b9ce82a83ef7013a7b731607bc` | black 24% (high contrast 40%) | frame, shape fill | `var(--ds-overlay-scrim-subtle)` |
| `bg/system-dark` | `VariableID:724:74` | `730e55c3d82b695a963a8375c6f4c9dfcfb74404` | alias `ink/950` (#131218) in every mode | frame, shape fill | `var(--ds-bg-system-dark)` |
| `text/on-dark` | `VariableID:724:75` | `dadeb1ceee3c3000730abc20652d51f153109cba` | white 100% | text | `var(--ds-text-on-dark)` |
| `text/on-dark-secondary` | `VariableID:724:76` | `1903c78f4843a2c8215de353c930cb876c941e5b` | white 60% (high contrast 80%) | text | `var(--ds-text-on-dark-secondary)` |
| `material/on-dark-fill-subtle` | `VariableID:724:77` | `b109f70d6cce5ea1e4dde9cf2e8347d47a52958d` | white 6% (high contrast 10%) | frame, shape fill | `var(--ds-material-on-dark-fill-subtle)` |
| `border/on-dark` | `VariableID:724:78` | `4065c2a00ebb3e5dc93669f3d8a2c1319018507a` | white 12% (high contrast 30%) | stroke | `var(--ds-border-on-dark)` |
| `material/glass-dark` | `VariableID:724:62586` | `bb96c13451843faacc8da3906b5c6de92b31113c` | ink/950 at 72% (high contrast 92%) | frame, shape fill | `var(--ds-material-glass-dark)` |

Reused, not duplicated: the requested "on-dark fill, white 13%" is the existing **`material/on-dark-fill`** (`VariableID:523:35339`, key `420a89395e954f414c5bc2cf629f3620c2b9365a`, white 16%). Raw white 13% fills should bind to it (3-point difference, listed as a substitution). The subtle 6% step was named `material/on-dark-fill-subtle` to sit beside it, not `fill/on-dark-subtle`.

These variables carry their own alpha: bind them and leave the paint opacity at 100%.

Language collection (for the clock style): `type/ios-clock/line-height` `VariableID:724:62587` (110 / 110), `type/ios-clock/letter-spacing` `VariableID:724:62588` (0.4 / 0).

## 2. Styles

| Style | Key | Definition |
|---|---|---|
| Text `iOS/Clock` | `a53a014036835167b4ef6a808a797dc73dadf28b` | Readex Pro Bold 88 / 110, bound to `font/sans` and the two variables above |
| Effect `Glass/Notch` | `c1340660238654f389633e61f3fd378260264935` | background blur 24 + 1 px top inner highlight + drop shadow y10 blur 24 black 35%. Use with fill `material/glass-dark` and `text/on-dark`. Values are an estimate from the Notch file's dark glass layers (blur 24 on #12141f at 72%); the owner should confirm them |
| Effect `Glow/Push To Talk` | `aed53860ce36ff1b018670dac3316adff7c353e4` | drop shadow, spread 14, no blur, iris/600 at 35% |

## 3. Components

Property keys are exact; pass them to `setProperties`. "Exposed" means the nested instance is exposed, so its own properties show on the parent instance.

### Scroll Edge — set `727:4751`, key `6a1d6ed01016c88d29a2f350d2b77bdcbaec67e4`
Cross-platform (desktop, web, iOS, iPadOS, Android). `Edge` = Top | Bottom. 402 × 170 by default; both layers stretch, so resize freely.
- `Edge=Top` `727:4745` key `247cd61b1ce9f3c073999baa77449173aa8a3e64`
- `Edge=Bottom` `727:4748` key `ac8b449ef17bd4d2c41c48dca00c71c6a287a4db`
- Built as a mask (black alpha gradient 0% → 96% at 55% → 100%) over a `Fill` rectangle bound to `bg/canvas`. Tested: a gradient stop bound to a variable loses its alpha (both stops came back at 100%), so the gradient is in the mask and the colour stays a variable.
- Replaces: every hand-built group `Scroll edge` (`Fade mask` + `Fill`), e.g. iOS `14:596`. Over a surface other than the canvas, rebind the fill of the `Fill` layer.

### iOS/Nav Bar — set `534:3027`, key `8e21b1a2a63d32da502714e2c2a560b4f35b8172` (existing set, extended)
`Title` = Inline | None | Assistant | Large; `Direction` = LTR | RTL.

| Variant | Node | Key | Size |
|---|---|---|---|
| Title=Inline, LTR (was `Direction=LTR`) | `534:3007` | `6200aa5ab584c56f3131f82cbd52aae299556420` | 402 × 60 |
| Title=Inline, RTL (was `Direction=RTL`) | `534:3017` | `7cc08927026d75bdc536727cb59ecab954571608` | 402 × 60 |
| Title=None, LTR | `729:4761` | `1d810a8d40cf1827bc831d381202f215217339e8` | 402 × 44 |
| Title=None, RTL | `729:4843` | `c61a3311e0db081be66c262e96afa85593ce1803` | 402 × 44 |
| Title=Assistant, LTR | `729:4781` | `b4cf78c2c23fb44d589cd36b7f83841fd466e058` | 402 × 60 |
| Title=Assistant, RTL | `729:4862` | `7fdaba767a5858569684d8ab76a8609fadb79afc` | 402 × 58 |
| Title=Large, LTR | `729:4826` | `c0a8689745fa8d237ac40c492f8cd6de2822aa4c` | 402 × 133 |
| Title=Large, RTL | `729:4907` | `c059834eb488184d727a965fce2bcb6e1192e760` | 402 × 150 |

Properties: `Title#534:8`, `Title AR#534:11`, `Show back#534:17` (true), `Show trailing#534:14` (true) — existing; `Subtitle#729:0`, `Subtitle AR#729:3`, `Show subtitle#729:6` (true), `Show trailing 2#729:9` (false), `Show trailing 3#729:12` (false) — new.
Exposed nested buttons: `Back`, `Trailing`, `Trailing 2`, `Trailing 3` (icon swap on each: `Icon#534:0` on the 44 pt `iOS/Glass Button` in Inline and Large, `Icon#68:65` on the 36 pt `Glass Icon Button` in None and Assistant); `Assistant Header` in Title=Assistant. Trailing actions count from the trailing edge.

Changes to the existing set (keys unchanged): the two existing variants gained the `Title=Inline` prefix in their names because a variant axis was added; they gained two hidden buttons; their nested buttons are now exposed; the LTR one has the English mode set.

Not included: Title=Large has no leading button (a large title is a root screen), and Title=Assistant has no leading button (the example has only close).

Replaces: `Top bar` 36 high at y 58 (iOS `24:116`, `31:4428`) → Title=None placed at y 54 (it has 4 pt top padding, so the buttons land at y 58); `Top bar` 56 high at y 56 (`25:2982`) → Title=Assistant at y 54; a lone back `Glass Icon Button` → Title=None with `Show trailing` off. `iOS/Large Title Nav` (`92:1194`) is left as it is for existing screens.

### iPhone Shell — set `731:6398`, key `b13b8d6e7a62f5b31a544b23c676dcc1ac420edf`
`Device` = 402 | 375; `Nav` = Large title | Inline | None; `Bottom` = Tab bar | Composer | None; `Direction` = LTR | RTL. 36 variants.
Properties: `Content area#731:36` (slot), `Scroll edge#731:37` (boolean, true).
Layers, bottom to top: `Window Backdrop` (exposed) · `iOS/Status Bar` (exposed) · `iOS/Nav Bar` (exposed) · `Content area` (slot) · `Scroll Edge` · `iOS/Tab Bar` or `Composer` (exposed) · `iOS/Home Indicator` (exposed). Radius 48 on 402, 0 on 375.

Content area (x, y, w × h), full width, runs to the bottom edge under the scroll edge and bar:

| Device | Nav | LTR | RTL |
|---|---|---|---|
| 402 | Large title | 0,187 402 × 687 | 0,204 402 × 670 |
| 402 | Inline | 0,114 402 × 760 | 0,114 402 × 760 |
| 402 | None | 0,54 402 × 820 | 0,54 402 × 820 |
| 375 | Large title | 0,187 375 × 480 | 0,204 375 × 463 |
| 375 | Inline | 0,114 375 × 553 | 0,114 375 × 553 |
| 375 | None | 0,54 375 × 613 | 0,54 375 × 613 |

The same for every `Bottom` value. Fixed parts: scroll edge 170 high at the bottom; tab bar centred, bottom at H − 34 (y 776 on 402, 772 in RTL); composer x 16, W − 32 wide, 48 high, y H − 92 (782 on 402); home indicator H − 34.

Variant node ids (LTR / RTL), 402 then 375:
- Large title: Tab bar `731:4844` / `731:4911`, Composer `731:4978` / `731:5024`, None `731:5070` / `731:5099`
- Inline: Tab bar `731:5128` / `731:5195`, Composer `731:5262` / `731:5305`, None `731:5348` / `731:5377`
- None: Tab bar `731:5406` / `731:5463`, Composer `731:5520` / `731:5553`, None `731:5586` / `731:5605`
- 375 Large title: Tab bar `731:5624` / `731:5691`, Composer `731:5758` / `731:5801`, None `731:5844` / `731:5873`
- 375 Inline: Tab bar `731:5902` / `731:5969`, Composer `731:6036` / `731:6079`, None `731:6122` / `731:6151`
- 375 None: Tab bar `731:6180` / `731:6237`, Composer `731:6294` / `731:6327`, None `731:6360` / `731:6379`

How to use: one instance at 0,0 of the screen frame. Put the screen content **inside the `Content area` slot** (find the `SLOT` node in the instance and `appendChild`; coordinates are relative to the slot): it then sits under the scroll edge and the tab bar, as the hand-built screens do. Content placed over the shell instead covers the tab bar. For the 36 pt top bar or the assistant header keep `Nav=Inline` and set `Title` on the nested `iOS/Nav Bar` to None or Assistant. Set the selected tab on the nested `iOS/Tab Bar`.
Replaces on each iPhone screen: `Window Backdrop`, `iOS/Status Bar`, `iOS/Large Title Nav` / `Top bar`, group `Scroll edge`, `iOS/Tab Bar` or `Composer`, `iOS/Home Indicator`.
Visible differences from the hand-built screens: the tab bar is centred (x 35, was 31; x 21 on 375, was 17); content starts at y 187, the example content frame at y 190; a default large-title bar shows one trailing button, so turn on `Show trailing 2#729:9` where the screen had Search and More.

### iPad Shell — set `732:10771`, key `6a7cf8b9091007f57b13608540d382bfebca9ec6`
`Size` = Landscape (1376 × 1032) | Portrait (1032 × 1376) | Split View (688 × 1032); `Sidebar` = Expanded | Collapsed; `Direction` = LTR | RTL. 12 variants.
Properties: `Content area#732:206` (slot), `Show search#732:207` (true), `Show action#732:220` (false).
Layers: `Window Backdrop` · `Body` [`Sidebar` (desktop Sidebar, `Window controls#697:0` off) + `Main` [`Toolbar`: `Breadcrumb`, `Toolbar Search`, `Pause Button`, `Ask Assistant Button`, `Action` (36 pt glass button, Plus) + `Content area` slot]] · `iOS/Status Bar` (iPad) · `iOS/Home Indicator`. All nested instances are exposed.

| Variant | Node | Content area (x, y, w × h) |
|---|---|---|
| Landscape, Expanded, LTR | `732:8707` | 304,88 1048 × 928 |
| Landscape, Expanded, RTL | `732:8947` | 24,88 1048 × 928 |
| Landscape, Collapsed, LTR | `732:9185` | 104,88 1248 × 928 |
| Landscape, Collapsed, RTL | `732:9401` | 24,88 1248 × 928 |
| Portrait, Expanded, LTR | `732:9617` | 304,88 704 × 1272 |
| Portrait, Expanded, RTL | `732:9761` | 24,88 704 × 1272 |
| Portrait, Collapsed, LTR | `732:9905` | 104,88 904 × 1272 |
| Portrait, Collapsed, RTL | `732:10048` | 24,88 904 × 1272 |
| Split View, Expanded, LTR | `732:10191` | 304,88 360 × 928 |
| Split View, Expanded, RTL | `732:10338` | 24,88 360 × 928 |
| Split View, Collapsed, LTR | `732:10485` | 104,88 560 × 928 |
| Split View, Collapsed, RTL | `732:10628` | 24,88 560 × 928 |

Toolbar row at y 37, 36 high; breadcrumb starts at the content edge. Search is a 300 pt field in Landscape and an icon button in Portrait and Split View; in Split View + Expanded, Pause and Ask are icon-only.
How to use: one instance at 0,0; content in the slot or over it. The hand-built page header sat at y 100, which is y 12 inside the content area. Panels (`Task detail`, `Assistant panel`) sat at y 88, which is y 0.
Replaces on each iPad screen: `Window Backdrop`, `Sidebar`, `Breadcrumb`, frame `Toolbar actions`, `Status Bar`, `Home Indicator`.
Visible differences: no window controls in the sidebar; Portrait and Split View show a search icon button by default (the hand-built ones had none: turn `Show search` off to match); the Plus button of the Board screens is `Show action` on.

### iOS/Section Title — set `734:10081`, key `a3acc19ce7caa2860bf7e40e94f307402f67bde9`
`Direction` LTR `734:10069` / RTL `734:10075`. 370 wide, stretch to the section.
Properties: `Title#734:41`, `Title AR#734:44`, `Show count#734:47` (true), `Show action#734:50` (false), `Action#734:53`, `Action AR#734:56`. Nested `Count Badge` exposed (`Count#9:0`, Tone).
Replaces: frame `Header` (title + Count Badge), iOS `14:559`, `14:582`.

### iPad/Page Title — set `734:10088`, key `438f211e18af0ec16854b40f283ac2f0a870b63c`
`Direction` LTR `734:10082` / RTL `734:10085`. 684 wide, stretch to the column.
Properties: `Title#734:59`, `Title AR#734:62`, `Subtitle#734:65`, `Subtitle AR#734:68`, `Show subtitle#734:71` (true).
Replaces: frame `Page title` (Title + Subtitle), iOS `58:3461`, `52:1353`.

### iOS/Menu — set `734:10187`, key `ad4c596fb3b77136396be932848066f7551b5f5a`
`Direction` LTR `734:10089` / RTL `734:10138`. 250 wide, hugs its items.
Property: `Items#734:76` (slot) with four `Menu Item` instances and one separator as default content.
Replaces: frame `Menu` (glass container with Menu Items), iOS `15:2182`. Put the screen's own Menu Items in the slot.

### iOS/Compact Row — set `735:8130`, key `ccff9ddcae63f110d11ad9b04a5ff9464f1ce545`
`Trailing` = None | Value | Chevron; `Direction` = LTR | RTL. 336 wide, stretch to the card.
Nodes: None `735:8016` / `735:8034`, Value `735:8052` / `735:8072`, Chevron `735:8092` / `735:8111`.
Properties: `Leading#735:12` (slot), `Meta#735:13` (slot), `Title#735:14`, `Title AR#735:21`, `Show title#735:28` (true), `Key#735:35`, `Show key#735:42` (false), `Show tag#735:49` (false), `Subtitle#735:56`, `Subtitle AR#735:63`, `Show subtitle#735:70` (true), `Show meta#735:77` (false), `Show leading#735:84` (false), `Value#735:91`, `Caption#735:98`, `Caption AR#735:105`, `Show caption#735:112` (false). Nested `Tag` exposed.
Named `iOS/Compact Row` because `iOS/List Row` already exists (settings rows, 52 pt, 16 pt margins) and has a different structure.
Mapping of the five examples:
- Paused run `17:5431`: Trailing=None, Show key, Show meta (Status Badge + facts in the Meta slot), subtitle off.
- Run `31:5828`: Trailing=None, Show title off, Agent Chip + Status Badge in Meta, facts in Subtitle.
- Delivery `21:4503`: Trailing=Value, Title + Subtitle.
- Cost `33:1487`: Trailing=Value, Show key, Show caption. The key sits before the title on one line, not above it.
- Language `64:2630`: Trailing=Chevron, Show tag. The tag sits at the trailing end of the title row, not next to the name; the title is Subheadline Strong, not Headline.

### iOS/Lock Screen Clock — set `735:8137`, key `dcc830223f6b900439a7705c0dc3a4a70429bc84`
`Direction` LTR `735:8131` / RTL `735:8134` (only the date default changes). Properties: `Date#735:119`, `Date AR#735:122`, `Time#735:125`. Text is `text/on-dark`; the date is 100% white (the example was 85%).
Replaces: frame `Lock screen clock`, iOS `42:1093`.

### iOS/System Prompt — set `735:8146`, key `5262bef360758b9739db1606b2a99d893d5902bd`
`Direction` LTR `735:8138` / RTL `735:8142`. 160 × 148. Properties: `Icon#735:128` (swap, Icon/Face ID), `Label#735:131`, `Label AR#735:134`. Adds the `Glass/Pane` effect style, which the example lacked.
Replaces: frame `Face ID (system)`, iOS `22:1630`.

### iOS/App Icon — component `735:8147`, key `cc7bdaf7b5cf2ef93f4bef83139534f00c465ee6`
64 × 86. Properties: `Icon#735:137` (swap, `Logo/App Icon · iOS`), `Show label#735:138` (true). The label is bound to `brand/name`, so it follows the Language mode and is not typed; no Direction variant.
Replaces: frame `App` (icon + name), iOS `42:2066`.

### iOS/Push To Talk — set `735:8179`, key `d4830ab104d613d9ce38bb556bf77e6b26cd5f95`
`State` = Idle `735:8173` | Listening `735:8176` (halo: `Glow/Push To Talk`). 88 × 88. Property: `Icon#735:139` (swap, Icon/Mic). No Direction: it is symmetric.
Replaces: frame `Push to talk`, iOS `26:1088` (use State=Listening).

### iPad/Step Card — set `736:9736`, key `d14b5914394f85d7e0faf4d38200252edf114a14`
`Direction` LTR `736:9692` / RTL `736:9714`. 482 × 822.
Properties: `Content#736:55` (slot, at 41,91, 400 × 638), `Actions#736:56` (slot, at 41,753, 400 × 44, default one Capsule Button), `Show back#736:57` (true), `Show steps#736:60` (true). `Back` and `Step Indicator` exposed.
Replaces: frame `Step card`, iOS `57:98155`; its `Content` frames go in the Content slot, its `Actions` content in the Actions slot.

### iPad/Task Detail — set `736:9762`, key `f1412a718c4f8aff7a320ba0129dbfa3a672672f`
`Direction` LTR `736:9737` / RTL `736:9750`. 470 × 928.
Properties: `Content#736:65` (slot, at 1,53, 468 × 874, padding 4/20/24/20, gap 16), `Show leading#736:66` (true), `Show trailing#736:69` (true). `Leading` (Close) and `Trailing` (More) exposed.
Replaces: frame `Task detail` and its `Header`, iOS `56:24607`.

### iPad/Assistant Panel — set `736:9885`, key `1e0c6e1ccf0797554b9324a4eeee8cf51c893919`
`Direction` LTR `736:9763` / RTL `736:9824`. 400 × 928.
Properties: `Panel body#736:74` (slot, at 1,113, 398 × 746), `Show tabs#736:75` (true). `Panel Tabs`, `Assistant Header`, `Composer` exposed.
Replaces: frame `Assistant panel` with its `Header` and `Composer wrap`, iOS `57:77710`.

## 4. Small changes to existing parts (keys unchanged)
- `iOS/Home Indicator` (`392:1345`): the indicator bar is now centre-pinned, so it stays centred when the instance is resized. No change at 402.
- `iOS/Status Bar` (`392:1340`), four iPhone variants: time and indicators pinned to their edges, island to the centre. No change at 402; correct at 375.
- Section **iOS & iPadOS · Light** resized to 2072 × 11019 (the Nav Bar set grew); section **Components** moved from y 10919 to y 11219 and resized.

## 5. Verified already there, not rebuilt
- `iOS/Tab Bar` (`92:1167`, key `add5674f28733b7f0c2492ffc49657466c098179`): a component set, `Selected` = Home | Board | Inbox | Settings × `Direction` = LTR | RTL.
- Dynamic Island: the library has one component set, `iOS/Dynamic Island` (`93:1249`, key `d39fe8e4154ede6eac2823d207b32d99bc4ccd94`, Size × Direction). There is no component named `Dynamic Island`; the only other use of that name is a rectangle layer inside `iOS/Status Bar`. Nothing renamed.
- `iPad/Sidebar` (`555:11249`) is left as it is and is not used by iPad Shell.

## 6. Decisions
1. Content areas and containers are real **slots**, tested first on temporary components: a slot nests inside frames, merges across variants into one property and keeps its content when the variant changes.
2. iPad Shell uses the desktop `Sidebar` with window controls off, not `iPad/Sidebar`: the iPad screens show the workspace switcher, projects, machines and account rows, which `iPad/Sidebar` (six fixed destinations, 431 high) does not have.
3. Portrait keeps both sidebar states; the iOS file's portrait Board screen uses Expanded and its Split View screens use Collapsed.
4. Scroll Edge is one generic part, kept in the iOS Components section to stay off the pages the second agent edits.
5. High-contrast modes get stronger alpha values, as `backdrop/scrim` does.

## 7. Checks
- Structure check over all 15 new or changed sets: 0 raw fills or strokes, 0 unstyled text, 0 raw effects (the only gradient is the Scroll Edge mask). 0 overlaps in the Components section; every child is inside the section. No temporary frames left on the page.
- Screenshots in Light and Dark with English and Arabic: iPhone Shell (6 variants with content in the slot), iPad Shell (Landscape Expanded LTR, Portrait Collapsed RTL, Split View Expanded LTR, Landscape Expanded RTL), Nav Bar (all 8), Section Title, Page Title, Menu, Compact Row (all 6), Lock Screen Clock, System Prompt, App Icon, Push To Talk, Step Card, Task Detail, Assistant Panel.
- Not screenshotted: the other 30 iPhone Shell and 8 iPad Shell variants (built by the same loop), the six accessibility colour modes, and Scroll Edge `Edge=Top`.
