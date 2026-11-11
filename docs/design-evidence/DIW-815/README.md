# DIW-815 · Extension screens (first states)

Built on 11 November 2026 through the official Figma MCP in *Diwan — Desktop App* (`hSP2B27tqrvRslqODuVMeU`), page **06 · Settings & Policies**, section `113:188`, five rows at the end, inside the Settings modal with *Skills and connections* selected. Written from [extensions](../../platform/extensions.md). The list of installed extensions ("Yours") is the *Skills and connections* section in [DIW-778](../DIW-778/README.md).

| Screen | EN·Light | EN·Dark | AR·Light | AR·Dark |
|---|---|---|---|---|
| Discover: source and kind filters, results with Review, one already installed | `238:31468` | `238:31755` | `238:32036` | `238:32323` |
| Sources: yours, and adding a Git repository, a folder or an existing marketplace | `238:32604` | `238:32886` | `238:33168` | `238:33450` |
| Review before install: what it is, the pinned version, what it contains, scope, approve | `238:33732` | `238:34024` | `238:34316` | `238:34608` |
| Update: what changed between the pinned and the new version; keep or approve | `238:34900` | `238:35163` | `238:35426` | `238:35689` |
| New skill: name, description, instructions, files, format check, try, export, publish | `238:35952` | `238:36254` | `238:36556` | `238:36858` |
| A source that cannot be reached: the last list with its age, retry, a folder source that still works | `289:53103` | `289:53419` | `289:53729` | `289:54071` |
| An install that is refused: content that does not match the listing, instructions loaded from the network | `289:54405` | `289:54708` | `289:55009` | `289:55336` |
| Connection states: connected, needs sign-in, failed to start, not available to one agent, an update | `289:55661` | `289:55976` | `289:56291` | `289:56630` |

Built with the section builder of DIW-777 (`../DIW-777/scripts/sections.js`) and the same library parts.

## Checked

Looked at *Review before install* in EN·Light and *Discover* in AR·Dark. The other eighteen frames were not looked at one by one. Of the three states added later: *Source unreachable* in EN·Light and again in AR·Light after its icon was corrected, *Install refused* in AR·Dark and *Connection states* in AR·Light ([1](source-unreachable-ar-light.png), [2](install-refused-ar-dark.png), [3](connection-states-ar-light.png)); the other nine were not looked at one by one.

## Not done: still owed by DIW-815

- How these screens are reached from *Skills and connections* (a back control or tabs for Yours, Discover and Sources); here each is drawn as its own state of the section.
- Search in Discover, categories, no results.
- The full contents view: every script and what it would run, the full tool list with each tool's access.
- Refusal for an unsupported format.
- The sign-in and failure detail views behind *Sign in* and *Details*.
- The skill editor itself, a failed validation, packaging several into a plugin.
- The formats are confirmed by DIW-806; nothing here fixes a format detail.

## Notes

The names (acme/skills, Issue tracker, Database) and versions are invented examples.
