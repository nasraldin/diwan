# DIW-1015 · GitHub Pages

The bilingual site and [publication workflow](.github/workflows/pages.yml) are ready for review. The [site guide](website/README.md) describes the 16 pages, local checks and deployment. The maintainer requested a non-draft PR with SonarQube reviewed in CI.

GitHub Pages is configured for Actions. PRs build and test the site. After a merge to main, a successful Pages build publishes website/dist. The site pins beta 84. The iOS and Android pages have no store downloads.

Local evidence includes a clean installation matching the Pages workflow, all 30 site tests, 55,183 i18n tests, formatting, workspace and site lint, governance, Mermaid, actionlint and zizmor. All 14 linked release files match the published beta.

Before merging, review CI and SonarQube and remove this handoff once the checks and review are complete. After merge, confirm the Pages deployment and check both languages at the project URL.

PR #167 coverage follow-up. The first macOS coverage run timed out waiting for the account-limit banner. The test now triggers the fake agent’s limit through stdin after its activity appears, then checks the same pause, reset, resume and stop behavior. Desktop lint, typecheck, formatting and 30 site tests passed. The signal and exit check passed ten times. The local Mac has no Tart base image, so the full Electron check runs in CI.

CodeQL follow-up for PR #167. The homepage test checks reference branding as literal text. The link test parses absolute URLs and requires the GitHub origin and Diwan repository path. All 30 site tests, lint and formatting passed. Platform CI including macOS coverage and SonarQube passed on 3058456. Confirm the new commit’s checks before merging.

OSV follow-up for PR #167. CodeQL passed on aa34aad. The workspace resolves semver 7 to 7.8.6 for GHSA-rfgr-cjwv-66j6, including the five callers still using 7.7.4. Frozen install, OSV vulnerability and licence checks, production audit, formatting, 30 site tests and 44 governance tests passed locally. Check the new Platform CI run before merge.

Meet Diwan on PR #167. Five bilingual homepage tabs pair current desktop tasks with the exported Notch portraits listed in website/README.md. Chrome checks passed at 320, 375, 820, 901 and 1280 pixels in English light and Arabic dark, including arrow keys, Home, End and tab fit. All panels remain readable without scripts. Site tests (32), i18n tests (55,631), site lint, formatting, governance and Mermaid passed. Review the latest PR checks and Sonar before removing this handoff.

Notch motion follow-up. The five portraits use local four-layer sheets from the Figma poses and animate at the neck and shoulders. Chrome verified all five gestures, replay and live reduced-motion changes on desktop English and mobile Arabic. Site tests (32), lint, formatting and governance (44) passed. Check CI and Sonar on the motion commit before merge.

Homepage order follow-up. Meet Diwan now directly follows the hero. The three localized installer previews stay on Desktop. Removed the homepage slideshow, zoom dialog, timer and unused messages. Site tests (32), localization (55,547), lint, formatting, governance and Mermaid passed. Chrome verified the jump and tabs at four widths in both languages and rechecked all five gestures. Check the new CI run before merge.

Security page extension. The review workflow follows privacy and leads into private reporting. It separates agent tasks and existing CI from planned scans and the sample Security board. All 34 site and 55,981 i18n tests passed, along with lint, formatting, governance and Mermaid. Chrome checked both languages and themes at 320, 375, 800 and 1280 pixels, plus all three gestures on mobile and desktop. Check CI and Sonar before merge.

Homepage and Security copy refresh. Hero actions follow the headline. Meet Diwan introduces Claude Code and Codex. The security section lists 15 examples using connected tools, with the team’s own infrastructure and illustrative scenarios. The contact action links to reporting guidance. Browser checks passed at four widths for each page in English and Arabic. All 34 site and 56,107 localisation tests, formatting, site lint, governance and Mermaid passed. Check the latest CI and Sonar results before merging.

Meet Diwan fit follow-up. Chrome measured each tab in both languages. At 1710 × 940 the resting panel ends at 896 px in English and 910 px in Arabic. All five panels also fit at 1366 × 768, 1280 × 720 and 375 × 812. Short phones scroll normally. Animations, hero navigation, 34 site tests, lint, formatting, 44 governance checks and 92 diagrams passed locally. Review CI and Sonar on the latest head before merge.

Security examples follow-up. Two case cards stack next to the animated Notch monkey and shield with a labelled sample prompt. Chrome checked English and Arabic in both themes at 320, 375, 800 and 1280 px and verified motion and reduced motion. All 36 site tests, 56,135 localisation tests, site lint, formatting, governance and Mermaid passed. Review the latest CI and Sonar results before merging.

Terms follow-up. The footer links to ten searchable sections on provider terms, charges, permissions, data handling, output review and licensing. Chrome checked both languages at 320, 375, 760, 1024 and 1280 px, including keyboard use without JavaScript at 760 px. All 38 site tests, 56,513 localisation tests, lint, formatting, 44 governance checks and 92 diagrams passed. Review legal wording and latest CI and Sonar results before merging.

Sales follow-up. Talk to us opens the bilingual Enterprise contact page from Security, Editions and every footer. The maintainer approved the public README inbox. The form prepares a draft in the visitor’s mail app. Chrome checked both languages across six widths from 320 to 1280 px, draft encoding with synthetic values and the fallback link without JavaScript. No email sent. All 40 site tests, 56,849 localisation tests, lint, formatting, 44 governance checks and 92 diagrams passed locally. Review latest CI and Sonar before merging.

Terms search focus. Chrome confirmed a single rounded focus ring around the icon and field in English and Arabic, light and dark, with Shift+Tab, Tab and pointer activation. All 40 site tests, formatting and lint passed. Check CI and Sonar before merge.

Use cases follow-up. Coding and Security share a dropdown and nested routes. Existing Security bookmarks still work. Coding uses the prototype reports and a sample search fix. Chrome tested both languages at 320, 375, 760, 1130, 1200 and 1280 px under a local /diwan/ path, including keyboard, hover, menu links, tab switching and legacy reporting links. All 44 site tests, 57,451 localisation tests, lint, formatting, 44 governance checks and 92 diagrams passed locally. Check CI and Sonar before merge.

Footer follow-up. Removed Benchmarks and Editions from the shared header. The four bilingual footer groups place Editions under Product and Benchmarks under Resources. Chrome verified links and widths in both directions at 320, 375, 680, 919, 920, 1130 and 1280 px. All 44 site tests, 57,493 localisation tests, lint, formatting, 44 governance checks and 92 diagrams passed locally. Review CI and Sonar before merge.

Header follow-up. Get started remains under Resources in the footer. Language and theme precede GitHub in reading order. Chrome verified both directions at 320, 356, 375, 600, 1129, 1130 and 1280 px. All 44 website tests, lint, formatting, 44 governance checks and 92 diagrams passed locally. Check CI and Sonar before merge.

About page. The Product footer links to /about/ in both languages. The story uses an illustrative failing test and the name’s origin in the vision document, separating desktop beta capabilities from team plans. Chrome verified the link from nested Security, language switching and layout at 320, 375, 600, 760, 920 and 1280 px. All 46 site tests, 57,703 localisation tests, site lint, formatting, 44 governance checks and 92 diagrams passed. Check CI and Sonar before merge.

PR #167 review. Fixed mobile menu focus, desktop hover while navigating by keyboard and new-tab language links. Chrome verified both languages under /diwan/ at 375 and 1280 px, including middle-clicking the language link for beta 83 and 82. All 46 site tests, site lint, formatting, 44 governance checks and 92 diagrams passed. CI was stopped by the maintainer. Full verification and Sonar were not rerun for this commit. Remove this handoff once merge checks are complete.
