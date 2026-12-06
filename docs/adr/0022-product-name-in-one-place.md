# ADR-0022 · The product name lives in one place; code and configuration use neutral names

**Status:** Proposed — the owner stated the rule on 16 November 2026 ("we should not involve the product name in code or config; once I find a good name it should only change the brand name"). The rule is the owner's; the neutral names chosen below are proposals and become *Accepted target* when the owner approves this record. Nothing here is built.

## Context

The product has had one name in the repository (Diwan) and is being renamed; the design system file already shows a second (Ergonda), and the owner has not settled on the final one. Today the name is part of how the code is written:

| Where | Today | Count on `main` (17254bb), outside documents |
|---|---|---|
| CSS custom properties | `--dw-*`, taken from Figma code syntax by the token generator | about 2,020 uses |
| Package scope | `@diwan/contracts`, `@diwan/ui`, `@diwan/tokens` and eight more | about 330 uses |
| Environment variables | `DIWAN_PORT`, `DIWAN_SECRET_KEY_FILE`, `DIWAN_RP_ID` and about thirty more | about 400 uses |
| What the system or network sees | `productName`, the app id, the `diwan://` scheme, the data folder, database and Temporal names, Keychain entries | dozens |
| In total | the name appears about 2,360 times in 374 of 969 code and configuration files | |

Renaming the product therefore means editing a third of the code base, twice if the name changes again. DIW-899 asked which name the code should use. The owner's answer is: neither.

## Decision

1. **Neutral names in code and configuration.** Use neutral names for internal identifiers, tokens and variables. Workspace packages keep the established `@diwan/*` scope.

   | Kind | Neutral form (proposed) |
   |---|---|
   | CSS custom properties and Figma code syntax | `--ds-*` (design system) |
   | Package scope (retained) | `@diwan/*` |
   | Environment variables | `APP_*` |
   | Part, layer, property and variable names in Figma | by role: *Ask Assistant Button*, *Assistant Avatar*, `Sender=Assistant` |

2. **One brand configuration.** Everything that must carry a name because a person, the operating system or the network sees it is read from one file, `config/brand.json`, validated by a schema in `packages/contracts`: the display name in each language, the command-line name, the app id and bundle id, the URL scheme, the names of the data folder, database and Temporal namespace, the Keychain service, and the default domains. Build configuration (`electron-builder`, `Info.plist`, protocol registration) and run-time code read it; nothing repeats a value from it.
3. **Strings interpolate the name.** Catalog strings use a `{brand}` placeholder; no catalog entry spells the name. Feature names do not contain it (*Assistant*, not a name-plus-Assistant).
4. **A check keeps it that way.** `pnpm check:governance` fails when the product name appears in a code or configuration file outside `config/brand.json`, except for workspace package names and references. Documents may use the name in prose.
5. **Changing the name is one edit**: `config/brand.json`, the brand assets, and the brand-name variable in the design system file. Nothing is released, so there is no data to migrate; a developer's local data folder is recreated.

## Consequences

- One large mechanical change, split by kind into separate pull requests so each can be verified ([plan](../superpowers/plans/2026-11-16-neutral-names.md)). After it, a rename costs nothing in code.
- The token generator takes prefixes from Figma code syntax, which is now `--ds-*` in the design system file; the next export renames every CSS variable in one step.
- Environment variable names are a deployment contract ([13](../13-tech-stack.md), `deploy/`). Because nothing is released, the old names are removed, not aliased.
- Identifiers the system sees (app id, URL scheme, Keychain service, passkey RP ID) change when the name changes, by their nature. Having them in one file makes that explicit; it does not make them neutral.
- The task-key prefix (`DIW-`) and the repository's own name are tracker and hosting names, not code. They are left for the owner to change when the name is final.
- Document file names that contain the name (`18-diwan-assistant.md`, `22-diwan-notch.md`) are renamed by role; prose keeps the working name until the final one is chosen, then changes in one pass.

## Alternatives considered

- **Adopt the new name everywhere now** (DIW-899's first option). Rejected by the owner: the name is not final.
- **Keep the current name in code as a "code name".** Rejected by the owner: a second rename would still be visible everywhere, and two names for one product confuse readers.
- **A build-time search and replace of the name.** Rejected: fragile, and it hides the real names from anyone reading the code.
