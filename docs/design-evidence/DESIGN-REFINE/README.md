# DESIGN-REFINE · Focused refinement evidence

2026-10-29. Direct official Figma MCP edits; no Figma Agent or AI generation was used in this continuation. Changes are saved and unpublished.

Live review: [Refinement · Review](https://www.figma.com/design/JxR18l6GTSHFpcfXbFd2I2?node-id=104-865).

| Review board | Figma node | Saved screenshot |
|---|---|---|
| EN · Light | `104:865` | [en-light.png](en-light.png) |
| EN · Dark | `104:1274` | [en-dark.png](en-dark.png) |
| AR · Light | `104:1624` | [ar-light.png](ar-light.png) |
| AR · Dark | `104:2033` | [ar-dark.png](ar-dark.png) |

## Acceptance evidence

| Check | Evidence |
|---|---|
| Six button states | Button `6:100`: 96 variants; Capsule Button `68:1215`: 72 variants. Both include Default, Hover, Focus, Pressed, Disabled and Loading. All six MD states are visible in every screenshot. |
| Preserve library links | Review boards use local component instances, including the unpublished refinements. Structural audit: 99 instances per board, including nested instances; zero image-filled nodes. |
| Focus visibility | All four screenshots show an uninterrupted outline separated from the button fill. Wrapper clipping was corrected after the first visual check. |
| Usage truthfulness | Active 42%, Cooling 97%, Exhausted 100%; estimate values include ≈ and a confidence note. Saved screenshots show each state in both languages/themes. |
| Radius/desktop target consistency | Input: radius 8; Checkbox: radius 4 and 24 × 24; Toggle: 44 × 24. Geometry readback and control renders inspected. |
| RTL mobile coverage | Bottom Sheet `92:1239`: Medium/Large × LTR/RTL = 4 variants. New RTL masters: `100:1755`, `100:1774`. Medium appears in all four review boards. |
| Arabic/currency typography | Font audit: English boards use Geist + Geist Mono; Arabic boards use Readex Pro + Geist Mono. Approval currency has a mono range and Arabic LTR isolation. |
| Bilingual property isolation | Arabic Approval Card Title/Context/Policy properties are separate; final English screenshots retain English defaults. |
| Shared dimensions | Existing matched gap/padding/radius values bound on 68 Work and 82 Flow component roots. No new dimension scale or dependency added. |

Final structural audit returned `errors: []` for expected variant counts and four review boards. Screenshots were inspected at their native 1200 px width. They include editable library instances, not flattened imported UI.

Scope: focused component refinement for owner review. This does not certify every library variant, mobile tap target, full app composition, runtime behavior, or accessibility requirement. No executable app/test configuration exists in this docs-only checkout; no runtime tests, lint, type-check or CI claim is made.
