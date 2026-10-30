# Documentation-derived component coverage

Task `DESIGN-REFINE` · 2026-10-29 · saved, unpublished.

[Live review in Figma](https://www.figma.com/design/JxR18l6GTSHFpcfXbFd2I2?node-id=118-15) · [Full coverage report](../../20-component-coverage.md).

| Combination | Review node | Snapshot |
|---|---|---|
| EN · Light | `118:15` | [en-light.png](en-light.png) |
| EN · Dark | `118:292` | [en-dark.png](en-dark.png) |
| AR · Light | `118:511` | [ar-light.png](ar-light.png) |
| AR · Dark | `118:787` | [ar-dark.png](ar-dark.png) |

Ten new families / 44 variants: Disclosure Row, Question Card, Attachment Chip, Device Session Row, Delivery Row, Registry Item, Budget Meter, Policy Resolution Row, Secret Field, Panel Shell. Masters are on Product Patterns `116:14`. Account Meter was extended by four variants to cover Disabled/Error in both directions.

## Verified

- [Baseline inventory](library-inventory.json): 131 families / 868 variants or standalone components, excluding icons, brand, Archive, and screen/review instances.
- [Final structural/font readback](validation.json): ten new families, 44 new variants, paired LTR/RTL coverage, ten Account Meter variants, four review boards, `errors: []`.
- Every new variant axis appears in the corresponding language's review boards; Delivery Row additionally shows optional error content. Each board contains 48 instances including nested controls and no image fills.
- Font readback per board: 88 Geist text nodes + 21 Geist Mono in English; 88 Readex Pro + 21 Geist Mono in Arabic.
- All four final screenshots visually inspected. Fixed vertical wrap spacing, compacted attachment chips, exposed registry kind labels, aligned Arabic actions, distinguished delivery-error copy using the failure token, applied the documented waiting-question attention tone, and added lock icons to policy explanations.
- Source requirements and exact ownership boundaries were checked separately; corrected a false shortcut conflict (⌘J and ⌘K → Ask Diwan are complementary).

## Limits

These are editable design assets and representative values, not functioning inputs, actions, policy evaluation or numeric data bindings. Native biometric/permission/authentication interactions remain native. Credentials shown are bullets or the literal `[example value]`, never actual secrets. Storage hint defaults apply to provider credentials and must be changed for code-host credentials.

Screen compositions, full interaction/accessibility certification, responsive/mobile variants and compact density remain separate work. No executable application/test configuration exists in this checkout; runtime tests, lint, type-check and CI were not run. MCP was used directly; no Figma Agent, AI generation, new dependencies or publishing.
