# DIW-815 · Extension screens (first states)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **06 · Settings & Policies**, section `113:188`, five rows at the end, inside the Settings modal with *Skills and connections* selected. Written from [extensions](../../platform/extensions.md). The list of installed extensions ("Yours") is the *Skills and connections* section in [DIW-778](../DIW-778/README.md).

| Screen | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Discover: source and kind filters, results with Review, one already installed | `238:31468` | `238:31755` | `238:32036` | `238:32323` |
| Sources: yours, and adding a Git repository, a folder or an existing marketplace | `238:32604` | `238:32886` | `238:33168` | `238:33450` |
| Review before install: what it is, the pinned version, what it contains, scope, approve | `238:33732` | `238:34024` | `238:34316` | `238:34608` |
| Update: what changed between the pinned and the new version; keep or approve | `238:34900` | `238:35163` | `238:35426` | `238:35689` |
| New skill: name, description, instructions, files, format check, try, export, publish | `238:35952` | `238:36254` | `238:36556` | `238:36858` |

Built with the section builder of DIW-777 (`../DIW-777/scripts/sections.js`) and the same library parts.

## Checked

Looked at *Review before install* in EN·Light and *Discover* in AR·Dark. The other eighteen frames were not looked at one by one.

## Not done: still owed by DIW-815

- How these screens are reached from *Skills and connections* (a back control or tabs for Yours, Discover and Sources); here each is drawn as its own state of the section.
- Search in Discover, categories, no results, a source that cannot be reached (last copy with its time).
- The full contents view: every script and what it would run, the full tool list with each tool's access.
- Refusals: content that does not match the listing, an unsupported format, an extension that loads instructions from the network.
- An extension an agent cannot use; a connector that needs sign-in or failed.
- The skill editor itself, a failed validation, packaging several into a plugin.
- The formats are confirmed by DIW-806; nothing here fixes a format detail.

## Notes

The names (acme/skills, Issue tracker, Database) and versions are invented examples.
