# DIW-1015 · Public product site

The [security lab](../docs/diwan/visuals/README.md#try-the-security-examples) builds to `website/dist/security-lab.html`. The sample controls operate on local illustrative state only.

Approved by the maintainer on 15 December 2026. Depends on the existing brand and guide images. No open task dependencies.

## Scope and acceptance

Build static product, CLI, benchmarks, editions, downloads, release notes, getting started, security and privacy pages from the two message catalogs. Keep the hero actions immediately after the headline and introduce Claude Code and Codex under Meet Diwan and show the three localized app screenshots on the Desktop page. Separate planned capabilities by edition following [ADR-0016](../docs/adr/0016-community-and-enterprise.md). Verify navigation, workflow tabs, both themes and directions at phone and desktop widths. Preserve navigation if preference storage fails. Keep assets relative to the project path. Keep the public pages independent of the app API and telemetry. Publish the tested site automatically on pushes to `main`.

About Diwan appears under Product in the footer. Its story draws on the [vision and principles](../docs/01-vision-and-principles.md) and uses a failing test as an example. It distinguishes the desktop beta from plans for collaboration and Enterprise.

The homepage’s Meet Diwan tabs cover starting a run, live activity, code review, run controls and usage. Use arrow keys in reading order or Home and End. With JavaScript disabled all five examples stay visible. The portraits in `website/characters` are exports from [Notch · Emotions and reactions](https://www.figma.com/design/95jc4vO80BbLmGU7KTux93/Diwan-Notch?node-id=271-13101). In tab order the frames are Robot greeting (233:9116), Mariam proud (233:22919), Monkey excited (233:13504), Omar nodding (233:21299) and Talin clapping (248:24722).

Each character PNG stacks four transparent 460 × 460 layers in order from top to bottom. They hold the body, head, viewer’s left arm and viewer’s right arm. Render the original Figma layers on a shared canvas with the 240 × 420 [Notch rig](../docs/design-evidence/NOTCH/rig/notch-character-rig.json) at (110, 40). Preserve the pivots when refreshing the art. Gestures play when the portrait enters view and replay on pointer entry or tab reselection. Reduced motion keeps the portraits still.

The header places language and theme controls together, followed by GitHub and the mobile menu in reading order. Get started stays in the footer under Resources. The shared footer groups links under Product, Use cases, Resources and Legal. Editions lives under Product and Benchmarks under Resources. Both stay out of the header. The footer links to the terms of use in the current language. Native disclosures work without JavaScript. Search filters headings and text locally, and the expand and collapse control applies to matching sections. Review the revision date whenever the terms change.

Talk to us opens the contact-sales directory from Editions, Security and the shared footer. Enterprise is planned. The form prepares an email draft addressed to the public maintainer listed in the [licence section](../README.md#licence). The visitor chooses whether to send it. The page does not store the fields or submit them to a server. The email link also works without JavaScript.

## Architecture examples

The build copies the self-contained [supervision lab](../docs/diwan/visuals/README.md) to `website/dist/supervision.html`. It is an offline design exercise with example data, separate from beta features. Preview that file after the site build. The Pages job tests branches and deploys only from main.

## Build and boundary

Use the Node version in `.nvmrc` and the pnpm version in `package.json`. After `pnpm install`, run `pnpm lint:site` and `pnpm test:site`. The tests build the site. To build it separately, run `pnpm build:site`. Preview website/dist/index.html. Only the contents of website/dist belong in a GitHub Pages artifact. The build requires the existing UI fonts and fails on missing source assets or translations. Rebuild from a clean checkout before publishing. Check the beta link against the [snapshot](../docs/15-roadmap-and-tasks.md#current-implementation-snapshot) when updating the site.

```mermaid
flowchart LR
  Sources["Catalogs, brand, fonts, Notch characters and guide images"] --> Build["Static generator"]
  Reports["DIW-949 JSON reports"] --> Build
  Build --> Files["Tested website/dist"]
  Files -->|Push to main only| Pages["GitHub Pages"]
  Pages --> Browser["Visitor"]
  Browser --> English["English at /diwan/"]
  Browser --> Arabic["Arabic at /diwan/ar/"]
  English <-->|Switch language at the same section| Arabic
  Browser -->|Installer, checksum or release details| GitHub
  Browser -->|Downloads link| Downloads["Downloads overview"]
  Browser -->|Product| About["About Diwan"]
  About --> Editions
  Browser -->|Product| Editions["Editions"]
  Browser -->|Resources| Benchmarks["Benchmarks"]
  Browser -->|Legal| Terms["Terms of use"]
  Terms --> Privacy
  Browser -->|Talk to us| Sales["Enterprise enquiry"]
  Sales -->|Visitor opens draft| Email["Visitor’s email app"]
  Privacy -->|Download Diwan| Downloads
  Browser -->|Platform menu| Device["Desktop, iOS and Android pages"]
  Device --> Desktop["macOS, Windows and Linux sections"]
  Desktop -->|Desktop installers| GitHub
  Browser -->|Homepage card or Security page privacy section| Privacy["Local privacy page"]
  Browser -->|Use cases| Coding["Coding tasks, prototype charts and example fix"]
  Coding --> Reports
  Browser -->|Use cases| Security["Security"]
  Security -->|Security reviews| Reviews["Local review and existing CI checks"]
  Reviews -->|Download beta| Downloads
  Browser -->|Security policy or reporting guidance| GitHub
  Browser -->|Explicit link| GitHub["GitHub releases and docs"]
```

## Page addresses

English pages start at `/diwan/`. Arabic pages use the same routes under `/diwan/ar/`. For example, the Coding pages are `/diwan/use-cases/coding/` and `/diwan/ar/use-cases/coding/`. Each directory contains an `index.html` file so GitHub Pages can serve direct visits and refreshes without a client router. The generator sets the base path relative to the project root for shared assets and navigation.

Old bookmarks still serve the full page. With JavaScript enabled, the browser replaces the old address with the clean one and retains the query string and section. Local file previews keep filenames so links work without a server.

## Publication

The [Pages workflow](../.github/workflows/pages.yml) lints, builds and tests the site on pull requests targeting `main` and on pushes to `main`. Only pushes to `main` upload the tested artifact. The separate deployment job uses the `github-pages` environment and the short-lived GitHub Pages and identity token permissions. It never checks out code. Set the Pages source to GitHub Actions. The public address is [nasraldin.github.io/diwan](https://nasraldin.github.io/diwan/).

Before a squash merge, check the proposed commit title and body for [instructions that skip GitHub Actions](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs). GitHub can include messages from earlier commits even when the latest PR checks passed. Remove any skip instructions so the push to `main` starts deployment.

After merging, find the merge commit in the [Pages runs on main](https://github.com/nasraldin/diwan/actions/workflows/pages.yml?query=branch%3Amain). Confirm that both jobs passed, then open the [English](https://nasraldin.github.io/diwan/) and [Arabic](https://nasraldin.github.io/diwan/ar/) homepages.

The workflow publishes the release pinned in the generator. A newly published desktop beta needs a release entry and bilingual notes before the site offers it.

## Checks

Check keyboard navigation in both languages. At phone width, open the menu and tab past its last link. The menu should close and leave the next control visible. At desktop width, press Arrow Down on Use cases and move the pointer over Downloads. Focus should stay on the first use case until you move it or press Escape. Open the language link in a new tab from a release heading and check that the same release is in view.

Local preview built on 15 December 2026. The site tests in `website/site.test.mjs` check the two sets of links and guide images. Chrome rendered all 12 pages at 320, 390, 600, 950, 1130, 1280, 1281 and 1440 CSS pixels in each language and theme without horizontal overflow. At 390 and 1440, the language switch, FAQ and theme persistence worked. The theme also switched with storage blocked. The screenshots keep their original app theme.

The homepage uses viewport height to space the hero and active example on desktop. On phones the portrait sits beside the task heading. In Chrome, all five tabs fit without scrolling at 1710 × 940, 1366 × 768, 1280 × 720 and 375 × 812 in both languages. Shorter phone screens retain natural scrolling. Chrome verified the direct jump from the hero to Meet Diwan and tab selection in English and Arabic at 320, 375, 820 and 1280 pixels. Three homepage cards follow Meet Diwan. They link to features, language and appearance settings information, and Privacy. Chrome verified the default, hover and keyboard highlights and privacy navigation at eight widths in both themes and languages.

The homepage waves move in staggered 10 and 12 second loops. Each side fades to transparent at the center so the two waves never overlap. The page selects a static SVG by default and loads the animated asset only when motion is allowed. The wave test checks the two assets and the media query. Chrome captures 1.1 seconds apart showed motion with the default preference and identical frames with reduced motion on English desktop and Arabic mobile.

The Downloads label and the Privacy page download button open the overview. Hover over Downloads in the desktop header, press Arrow Down on the link or tap the adjacent arrow to reveal the platform pages. Escape closes the list. Chrome verified these interactions in both languages.

The Desktop page groups macOS, Windows and Linux into linked sections. Each shares the overview’s installer data and shows a different localized screenshot. Chrome checked each jump and kept the Linux section in view when switching languages. The iOS and iPadOS page and the Android page show concept artwork and link to the overview. iOS is planned and Android is on hold.

The download pages live at `/diwan/downloads/` and `/diwan/ar/downloads/`. Browser hints reorder the cards locally without selecting a processor or starting a download. When changing the pinned beta, verify the filenames, rounded decimal MB sizes and checksum link against the release assets. Chrome checks covered the manual controls, timer, zoom, reduced motion, hosted subpath navigation and platform selection for macOS, Windows, Linux and Android.

## Release history

The release-notes directory lists published desktop betas newest first. The first tag in the releases array in build.mjs also supplies the download links. Compare each pair of tags on GitHub before summarizing changes in both catalogs. The [beta 84 comparison](https://github.com/nasraldin/diwan/compare/v0.1.0-beta.83...v0.1.0-beta.84) covers the new node methods. The [beta 83 comparison](https://github.com/nasraldin/diwan/compare/v0.1.0-beta.82...v0.1.0-beta.83) contains tests and documentation. The roadmap snapshot predates this release. Chrome checks covered the version index, direct links and retaining the selected version across languages.

The iOS and Android cards display availability only. Add store links when the respective builds are published.

## Platform artwork and motion

The download cards use local images with adjacent platform names. The store icons identify planned platforms and have no store links. Check brand permissions before public distribution, including [Apple’s marketing guidelines](https://developer.apple.com/app-store/marketing/guidelines/).

| Image | Source |
|---|---|
| Apple | [Apple logo, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Apple_logo_black.svg) |
| Windows | [Windows logo, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Windows_logo_-_2021.svg) |
| Linux | [Tux by Larry Ewing, Linux Kernel Archives](https://www.kernel.org/theme/images/logos/favicon.png) |
| App Store | [Apple Developer](https://developer.apple.com/assets/elements/icons/app-store/app-store-128x128_2x.png) |
| Google Play | [Google](https://fonts.gstatic.com/s/i/productlogos/play_prism/v8/192px.svg) |

With motion enabled, pointer hover lifts the cards. Keyboard focus on a download link also lifts its card. Hovering or focusing the latest release straightens it and turns the Bloom once. Reduced motion keeps the resting angles and omits the lift and spin.

The header and footer call the release history Changelog in English and سجل التغييرات in Arabic. Its URL remains /release-notes/. The header marks the current page or linked section with a brush stroke and aria-current. The stroke draws from the reading direction on hover and keyboard focus, appearing immediately with reduced motion.

## Developer pages

The CLI page uses the brand slug for the six standalone CLI archives and command examples. Mark a release with `cli: true` in the site release list once all six archives are published. Until then the page shows build instructions and commands defined by [the node CLI](../node/internal/cli/run.go). Copy buttons put plain text on the clipboard only after a click. A failed write selects the command for manual copying. The page never executes commands or contacts the node.

The benchmarks page reads the six committed JSON reports from [DIW-949](../spikes/node-temporal/README.md#measurements) at build time. The five-second load timer comes from the study protocol. The thirty-second crash test timer is separate. Use this study only to compare the prototype configurations. Counts and bars animate on entry. Static HTML, assistive technology and reduced motion expose the final values.

The repository and release links use the [GitHub Octicons mark](https://github.com/primer/octicons/blob/main/icons/mark-github-24.svg) under the [MIT licence](logos/octicons-license.txt), copied into the artifact. Terminal examples use IBM Plex Mono from the installed UI fonts.

## Privacy page

The illustrated story follows a failing test from a local workspace to a cloud provider, then explains the Usage view and site preferences. It follows the [privacy boundary](../docs/14-security-and-privacy.md#4-privacy) and [run guide](../docs/user-guide/everyday-use.md). Chrome verified the illustrations animate only when motion is allowed in both languages.

## Security page

The Use cases dropdown opens use-cases/coding and use-cases/security. The original security directory also renders the same content for existing bookmarks and fragments. Coding reuses the DIW-949 prototype measurements for the interactive charts. The prompt, diff and tests show an illustrative search fix and execute no code.

The security page summarizes the [security policy](../SECURITY.md) and [current controls](../docs/14-security-and-privacy.md). The privacy section explains local storage, telemetry, cloud providers and site preferences. It links to the matching language on the privacy page. The site collects no reports. Visitors can jump to the reporting guide and switch languages without losing their place. GitHub reported private vulnerability reporting disabled on 15 December 2026. The policy lists the maintainer contact for requesting a private channel. Recheck repository settings and policy together before publication.

Between privacy and reporting, the review section pairs three animated Notch characters with examples of agent-assisted review, security testing and alert triage. The team’s existing CI performs the automated checks. The game development and finance scenarios sit beside an animated Notch character and a sample review prompt on desktop. On phones the prompt follows both scenarios. The contact action opens the sales page. The reporting link in the hero still opens the private reporting instructions. The [Security walkthrough](../docs/user-guide/everyday-use.md#trying-desktop-workflows) uses sample data. Built-in scanning is planned under DIW-817 through DIW-820 in the [roadmap](../docs/15-roadmap-and-tasks.md).

## Homepage previews and controls

Sync, Tab Tiling, tab stacks in Workspaces and Translate appear as design concepts. Basic workspace creation already exists. The sync illustration is an original SVG. The page does not collect or synchronise data, translate pages or add desktop functionality.

The main actions, package links and icon buttons share an inset top highlight, a hover and keyboard focus glow and pressed feedback. Reduced motion disables the movement of controls and the sync illustration.

## Resource examples

The build copies [the offline simulator](../docs/diwan/visuals/resources.html) to `resource-lab.html`. Edit the source only. Follow the [visual guide](../docs/diwan/visuals/README.md#try-the-resource-examples) to check profile selection, memory fit and transfer refusal. The site test verifies the exact copy and screens for network and device APIs.

## Storage examples

The build copies [the bilingual storage lab](../docs/diwan/visuals/storage.html) to `storage-lab.html`. The four calculators use offline synthetic data. Follow the [visual guide](../docs/diwan/visuals/README.md#try-the-storage-examples) when changing a fixture.

## AI examples

The build copies [the offline routing, cost and capacity lab](../docs/diwan/visuals/ai.html) to `ai-lab.html`. Check [the visual guide](../docs/diwan/visuals/README.md#try-the-ai-examples). Inputs and scores are synthetic. The lab cannot contact providers or inspect local hardware.

## Extension examples

The build copies [the offline extension lab](../docs/diwan/visuals/extensions.html) to `extensions-lab.html`. Verify tool context, active memory estimates, scoped permissions and catalogue filters in both languages and themes. All inputs are synthetic.

## Network examples

The build copies [the offline network lab](../docs/diwan/visuals/network.html) to `network-lab.html`. Check both languages and themes, heartbeat rates, event filtering, profiles, recovery choices and reset. The lab never contacts a runner or modifies grants.

## Reliability examples

The build copies [the offline reliability lab](../docs/diwan/visuals/reliability.html) to `reliability-lab.html`. Verify retention, profiles, storage, playbook limits, bundle selection, error budgets and reset in both languages and themes. Inputs are synthetic. The lab cannot inspect devices, apply repairs or transmit reports.

The build copies [the distribution lab](../docs/diwan/visuals/distribution.html) to `distribution-lab.html`. Test role selection, transfer savings and rollback eligibility offline in both languages and themes.

The build copies [the recovery lab](../docs/diwan/visuals/recovery.html) to `recovery-lab.html`. Test space, time, profiles, scheduling, center and drill decisions offline in both languages and themes.

The build copies [the identity lab](../docs/diwan/visuals/identity.html) to `identity-lab.html`. Check the switcher, sharing controls, permission verdicts and offboarding in English and Arabic. All examples run offline.

The build copies [the workspace lab](../docs/diwan/visuals/workspace.html) to `workspace-lab.html`. Test private installation, switching, tokens, routing and recovery offline in English and Arabic.

The build copies [the session lab](../docs/diwan/visuals/sessions.html) to `sessions-lab.html`. Exercise all eight offline scenarios in English and Arabic.

The build copies [the project lab](../docs/diwan/visuals/projects.html) to `projects-lab.html`. Test seven bilingual offline examples including stale integration and candidate exclusion.

The build copies [the environment lab](../docs/diwan/visuals/environments.html) to `environments-lab.html`. Exercise seven offline simulations in Arabic and English.

The build copies [the quality lab](../docs/diwan/visuals/quality.html) to `quality-lab.html`. Exercise five offline simulations in Arabic and English.

The build copies [the delivery lab](../docs/diwan/visuals/devops.html) to `devops-lab.html`. Exercise four bilingual offline simulations including revoked recovery.

The build copies [the infrastructure lab](../docs/diwan/visuals/infrastructure.html) to `infrastructure-lab.html`. Seven offline simulations include authorization failures.

The build copies [the interaction lab](../docs/diwan/visuals/interaction.html) to `interaction-lab.html`. Nine offline simulations include a lost Save response, exclusive takeover and independent verification.

The build copies [the workflow lab](../docs/diwan/visuals/workflow.html) to `workflow-lab.html`. Seven offline simulations cover scheduling, effects, approvals and engine qualification.

The build copies [the cross-domain review lab](../docs/diwan/visuals/reviews.html) to `reviews-lab.html`. Six offline scenarios cover cost, file revisions, replies, handoff, licensing and recovery.
