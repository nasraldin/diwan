# Notch workflow design evidence

[Open the journey index](https://www.figma.com/design/95jc4vO80BbLmGU7KTux93?node-id=61-773) · Page05 Workflows 59:14.

27 states /108 MacBook screens in EN/AR and Light/Dark. The index is the prototype starting point; each journey offers four language/theme entry points. Existing Activities, startup, Settings, Search and cover designs are retained.

- `copy-and-states.json`: bilingual design fixtures, row targets and intended state sequences; not a production i18n catalog.
- `frames.json`: every resolved screen ID and family.
- `audit.json`: shell/eyes/open-top/control bounds and link checks; reachability of 109 frames including the index.
- PNGs: representative rendered evidence for the journey index, review/CI, runs/usage, reply composition and feedback.

All product UI is editable Figma text, auto-layout, vectors and reused linked components. These are representative navigation prototypes; no backend writes, real input, authentication or runtime animation are certified. The approval handoff links to the existing Desktop S05 design, not a live merge action. Feedback saves locally because no delivery destination is specified.

`../scripts/workflows-build.js` records the baseline builder using four existing Settings/MacBook compositions as shell sources. Semantic-dot colors, the journey index and existing S05 links were polished after baseline creation. Run any future scripts only in the task file/session after inspecting current state; do not duplicate pages blindly.
