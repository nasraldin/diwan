# Notch Character native sizes — root-cause fix (19 Nov 2026)

Notch file `95jc4vO80BbLmGU7KTux93`. Design System `JxR18l6GTSHFpcfXbFd2I2` was **read only, not edited**. Nothing published.
Session `2b561aca-53f4-402c-b9a3-c471c655fb04`. Scripts and evidence in this folder; running log `LOG.md`.

## Root cause (recap)
The character art existed only at 240×220, with MIN constraints on most layers, so every small use shrank an instance by scale.
A swap keeps the small box but loads the new art at full size → empty ring. Fix: native small sizes inside the component, used at scale 1.

## 1. What was built — Notch Character `111:870` (set key `db340150eef62eb73eaacd102fa8dc6a6d12299d`)
- New variant property **Size**. The 28 existing variants are now `…, Size=Full` (same nodes, **keys unchanged** — checked).
- 168 new variants = 7 characters × 4 colours × 6 sizes (full matrix, so Character and Colour work at every size).
  Built with `clone()` + `rescale()` **inside the component**: strokes, blurs, shadows (offset/spread), corner radii scale with the art.
  Every layer of the new sizes is constrained SCALE/SCALE. Glow `Glow#119:4` re-linked where the source had it.
- Properties now: `Character` (7), `Colour` (4), `Size` = Full / LG / Avatar / MD / SM / XS / 2XS, `Glow#119:4`. Default Robot v1 / Graphite / Full.
- The set is freeform now (positions of the 28 Full variants unchanged); small sizes sit right of them (row = character, one group per colour). Set 3080×2180, section `112:1363` widened to 3240.
- Descriptions of Notch Character and Notch Avatar updated.

| Size | px (w×h) | factor | used by | Robot v2 / Graphite key (DS default) |
|---|---|---|---|---|
| Full | 240 × 220 | 1 | Full body, scenes, DS Assistant Character Full | `c6fb588f4973bd9b173d5ad1b1d880d92aadaf25` |
| LG | 68 × 62.333 | 0.28333 | DS Assistant Character LG | `82cce2797878d2f2eecdabff7c8730afb75f61b8` |
| Avatar | 44 × 40.333 | 0.18333 | Notch Avatar `119:944` | `997b90bb07b3715661ac1edd0e0f29d60ea5b647` |
| MD | 28 × 25.667 | 0.11667 | DS Assistant Character MD | `ebbdafee160fa40e05595bf9ffbd0efcb1bf0f2f` |
| SM | 20 × 18.333 | 0.08333 | DS Assistant Character SM | `ea482b3ae27c5dfb4089d172a1c383f3baf81bd1` |
| XS | 17.1429 × 15.7143 | 1/14 | DS Assistant Character XS | `5f7ff9a91f0c5c4ad1193d6c04f58fee99147dc2` |
| 2XS | 15.7143 × 14.4048 | 11/168 | DS Assistant Character 2XS | `e1032252aeafb16398f7bdce3fe0086df90a9c07` |

All 196 keys/ids: `notch_character_keys.tsv`. Sizes equal the DS Assistant Character frames exactly (read from the DS).

## 2. Census (read-only, before any change)
- Notch Character has no expression axis; expressions (Emotions page) are overrides on 240 instances. States used small = Notch Avatar poses (Idle/Listening/Thinking/Speaking).
- Notch Avatar `119:944` (28 = Character × Pose, Graphite) nested the character at scale 0.1833 (44 px). Page avatars are scaled further: 03 Settings 28 (26.4 px), 06 Ask assistant 224 (26.4 / 44 px; 84 with a Colour override), 07 24 (30.8–70.4 px).
- Notch Identity, Full body (scale 1), Side: no scaled character. Character bubble: none.
- DS Assistant Character LG/MD/SM/XS/2XS render the character at 68 / 28 / 20 / 17.14 / 15.71 px; Character and Colour are exposed (all 28 combinations reachable) → full matrix needed.

## 3. Notch file now uses them
- Notch Avatar: all 28 nested characters (same node ids, still exposed, name "Character") now `Size=Avatar` at **scale 1**; avatar-level overrides (glow opacity, rim opacity, rim stroke 1.1) restored. 0 differences (x/y/w/h/rotation and every child box/stroke/opacity).
- 84 page-06 avatars whose nested character had a Colour override (pointing at a Full variant) set to `Size=Avatar` (`consumers.js`), strokes restored to the variant × avatar scale (incl. the 3 avatars `231:20413/20483/20553` whose rim was already 0.22 before). Pages 03 and 07 needed nothing.
- Note for future runs: right after the main changes, such overridden consumers report full-scale stroke values; take "before" values from a baseline captured before the change (I had to correct this once; final state verified below).

## 4. How verified
- **Numeric, all 168 new variants (3,336 layers)** vs Full × factor: x, y, w, h, stroke, effect radius/offset/spread, corner radius, fills, visibility, opacity, property refs, clipping, constraints → 0 mismatches.
- **Screenshot**, all 7 characters × 4 colours × 6 sizes, scaled Full instance beside native instance at 2× → identical.
- **Scenes unchanged**: before/after geometry of every Notch Avatar instance on 03, 06, 07 and every Notch Character instance on 07 and Characters 01–07:
  - 0.1-rounded fingerprints equal before/after on 03, 07, Characters 02/03/04/06.
  - Page 06 (224 avatars): before-format at 0.01 (avatar box, character box, body box, rim stroke) equals the saved baseline for all 224 (hashes `168caf94` for 84 coloured, `cdb5f74e` for 140 Graphite; baselines `baseline06_*.txt`). The 0.1-rounded hash differed; that rounding is boundary-sensitive (72 values sit at .x5), the 0.01 comparison is exact.
  - Characters 01 (the 28 Notch Avatar mains): 0 differences at full precision in the conversion script.
- **Screenshots before and after** (same): Settings EN Dark `37:1008`, AR Light `37:1260`; Ask assistant Robot v1 EN Dark `120:5652`; Robot v2 Indigo AR Light `399:53708` (converted); iPhone DI expanded EN Light `418:20065`; Android AR Dark `312:10250`; Notch Avatar set `119:944`. After only: `231:20408` (Robot v2 Indigo EN Dark, converted).
- **Swap safety** (scratch frame, removed): 420 tests — every size × 28 variants by property change and by direct `swapComponent`; every Notch Avatar pose with nested property change, nested direct swap, and nested swap inside an avatar scaled 0.6 → 0 failures (Size kept, native width, art inside the box); screenshot shows faces at the right size everywhere.
- **Invalid-asset scan**, all 17 pages (13 component owners): 0 unused properties, 0 clashing names, 0 hidden names, 0 missing/duplicate variant combinations.

## 5. Publish status (not CURRENT) — the coordinator must publish the Notch library
- `111:870` Notch Character — CHANGED (Size axis, 168 variants, description)
- `119:944` Notch Avatar — CHANGED (nested Size=Avatar, description)
- `169:3229` Notch Character · Full body — CHANGED (dependency only: nests Notch Character Full at scale 1)
- `202:3133` Notch Character · Full body (Archive page) — CHANGED (dependency only)
- All other Notch components CURRENT.

## 6. Design System — next steps (prepared, not run)
1. Publish Notch. In the DS file accept the Notch library update.
2. Run `ds_adopt.js` (use_figma, DS file). It aborts without changes if the update is not there. It switches the nested `Character` of Assistant Character LG/MD/SM/XS/2XS (`895:3927/3935/3943/3951/3959`) to the same Notch Size at scale 1 (same node, exposed, Character/Colour/Glow kept, Full unchanged) and updates the set description. All Assistant Character / Assistant Avatar variant keys stay the same.
3. Run `ds_verify.js` with `__PAGES__ = []` (set check), then with DS page ids (1–3 per call): every Assistant Character instance must nest the Notch size equal to its own Size; 0 broken scale.
4. Run `consumer_fix.js` on every DS page (instances with an old Character/Colour override keep a Full variant until fixed), re-run `ds_verify.js`, then publish the DS.
- Mapping: Assistant Character Size → Notch Character Size: Full→Full, LG→LG, MD→MD, SM→SM, XS→XS, 2XS→2XS (keys in the table above; other characters/colours in `notch_character_keys.tsv`).
- All three scripts were syntax-checked only (node), never run.

## 7. Every consumer file (Desktop, Web, iOS, Android, Mockups; Notch already done)
After the DS is published: accept the update, then run `consumer_fix.js` page by page, then `ds_verify.js` per page (0 problems), and view avatars by screenshot. Never scale an avatar; use Assistant Avatar XS / 2XS.

## 8. Left, and why
- **Page-level scaled character art** (not inside a part): page 07 = 332 instances (sf 0.167–0.583: 40, 44, 84, 86.4, 110, 120, 132, 140 px); Characters 06 = 5 (172.8 and 244 px). They are scene illustrations with pose overrides at sizes outside the set. They render correctly; they are only at risk if someone swaps them. I did not add one-off sizes for them. If wanted: swap each to the nearest native size and resize, or add sizes.
- **Glow property** is linked only on Robot v1 / Monkey v1 / Donkey v1 Graphite (all sizes, as on Full). On the other 25 colour/character variants Glow does nothing (before and after). Linking it would hide the glow where `Glow=false` is set (e.g. DS Assistant Character uses Glow off) — a visible change, so not done; owner decision.
- The exposed nested character now also shows **Size** on Notch Avatar / Assistant Character instances; a user could set a wrong Size. Descriptions say to keep it; `ds_verify.js` flags mismatches.
- Pre-existing, seen in screenshots, not in scope: `231:20408` header reads "Ask Smiling Robot" (character name typed in UI text).
