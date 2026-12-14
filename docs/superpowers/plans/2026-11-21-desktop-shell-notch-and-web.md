# Desktop shell, Notch and web client Implementation Plan

> **For whoever implements this:** follow [`AGENTS.md`](../../../AGENTS.md) and the [engineering standards](../../engineering/engineering-standards.md). One task is one pull request, made by the session that owns it. No skill is required: none is adopted ([AI skills](../../engineering/ai-skills.md)). Steps use checkbox (`- [ ]`) syntax.

**Goal:** the desktop app is a thin, fast and safe shell over the node; the Notch runs as its own process with the same interface on macOS, Windows and Linux; and the web client ships in release 1 from the same interface.

**Spec:** [desktop shell](../../platform/desktop-shell.md) (FR-118, FR-119). Decisions: [ADR-0029](../../adr/0029-thin-desktop-shell.md), [ADR-0030](../../adr/0030-standalone-notch-process.md), [ADR-0031](../../adr/0031-release-1-scope.md). Diagram: [clients, node and runners](../../architecture/node-architecture.md#clients-node-and-runners).

**Proposed · reviewed 14 December 2026.** ADR-0029–0031 were accepted on 22 November. The desktop already connects to the local node ([PR #131](https://github.com/nasraldin/diwan/pull/131)). The [generated client migration](2026-11-21-go-node-migration.md#diw-976-the-desktop-main-process-uses-the-generated-client) has started with twelve node RPCs. The desktop switch still precedes DIW-996, DIW-1000 and DIW-1002.

**Architecture:** no new store or service. The shell is the existing Electron main process and page with less in it; the Notch is a second process of the same runtime; the web client is the same interface served by the node.

## What exists today

| Area | Today | Source |
|---|---|---|
| Sandbox, content policy, tokens outside the page, route allow-list, hardened flags | Built | `apps/desktop/src/main`, [03 §2.7c](../../03-architecture.md) |
| Local node connection | DIW-975 removed the embedded control plane. Session and stream handling remain in Electron until DIW-976 | `apps/desktop/src/node`, `apps/desktop/src/main` |
| Desktop on macOS, Linux and Windows with e2e in virtual machines | Built (DIW-889, DIW-890) | `scripts/e2e` |
| Desktop installers and packages | Beta published (DIW-927). Stable promotion pending | [beta.82](https://github.com/nasraldin/diwan/releases/tag/v0.1.0-beta.82) |
| The Notch | Planned as a standalone process under ADR-0030 | [22](../../22-diwan-notch.md), [Notch plan](2026-11-08-notch-native-implementation.md) |
| Web client | Planned for release 1, served by the node (DIW-1006) | [15](../../15-roadmap-and-tasks.md) |
| Performance budgets | None | — |

## Global constraints

- **The shell holds no business logic** ([desktop shell](../../platform/desktop-shell.md#what-the-shell-is)); a test enforces the main process's allowed imports.
- **One design on every system** ([ADR-0020](../../adr/0020-one-desktop-window-on-every-os.md)); a platform difference is a tested branch.
- **No budget value is written before it is measured.**
- **Both languages, both modes.** Every interface change ships EN-LTR and AR-RTL snapshots in light and dark, with logical CSS properties and strings by [19](../../19-voice-and-copy.md).
- **Designs come from the design system.** A screen is a shell instance with its own content on top (the app shells specification of pull request 89, DIW-932); no hand-built shell or control.
- **No dependency is added** without the task saying why.

## Order

```mermaid
flowchart LR
  T975["DIW-975<br/>desktop on the local node"]
  T976["DIW-976<br/>generated client"]
  T970["DIW-970<br/>service installation"]
  T958["DIW-958<br/>API core"]
  T995["DIW-995<br/>designs for release 1"]
  T996["DIW-996<br/>shell boundary"]
  T997["DIW-997<br/>start-up"]
  T998["DIW-998<br/>page performance"]
  T999["DIW-999<br/>long sessions"]
  T1000["DIW-1000<br/>security additions"]
  T1001["DIW-1001<br/>budgets"]
  T1002["DIW-1002<br/>Notch process, macOS"]
  T1003["DIW-1003<br/>Notch on Windows"]
  T1004["DIW-1004<br/>Notch on Linux"]
  T1005["DIW-1005<br/>Notch gate"]
  T1006["DIW-1006<br/>web client"]
  T1007["DIW-1007<br/>node status in tray<br/>and Settings"]
  T1008["DIW-1008<br/>first run with the service"]
  T1009["DIW-1009<br/>Web Settings page"]
  T995 --> T1009

  T976 --> T996
  T996 --> T997
  T996 --> T998
  T996 --> T999
  T976 --> T1000
  T997 --> T1001
  T998 --> T1001
  T999 --> T1001
  T976 --> T1002
  T1002 --> T1003
  T1002 --> T1004
  T1003 --> T1005
  T1004 --> T1005
  T958 --> T1006
  T995 --> T1006
  T975 --> T1007
  T995 --> T1007
  T970 --> T1008
  T995 --> T1008

  classDef other stroke-dasharray: 5 5
  class T975,T976,T970,T958 other
```

Dashed tasks belong to the migration plan. DIW-997, DIW-998 and DIW-999 own different files and may run in parallel.

## DIW-995: Designs for release 1

**Outcome:** every new release 1 surface is drawn in the design files, from design system components, to the screen specifications [S26](../../screens/S26-system.md) and [S27](../../screens/S27-system-status-and-members.md). **Depends on:** nothing. **Size:** M (design). **Files:** the design system, Desktop and Web design files; [design handoff](../../design/HANDOFF.md); [20](../../20-component-coverage.md).

**Acceptance cases**

- The System area with Processes, Resources, Licences and Modules; the module review step; node status with start and stop in the tray and Settings; sign-in and membership for several users; the state shown when the window closes while work continues; first run with the node as a service.
- Each on desktop and on web at 1440, 1024, 768 and 390; in English and Arabic; in light and dark.
- Every screen is a shell instance with its own content; no detached or hand-built part; no product name typed.
- Strings pass [19 §6](../../19-voice-and-copy.md); new terms are in the [glossary](../../glossary.md).

## DIW-996: Shell boundary

**Outcome:** the main process contains only what it is allowed to. **Depends on:** DIW-976. **Size:** S. **Files:** `apps/desktop/src/main`.

**Acceptance cases:** a test fails on an import outside the allowed list; closing the main window destroys its page and ends the desktop process, and reopening restores the same place from the node; a hidden window holds no live event stream.

## DIW-997: Start-up

**Outcome:** a fast cold start. **Depends on:** DIW-996. **Size:** M. **Files:** `apps/desktop` build configuration and routing.

**Acceptance cases:** the main process is one bundled file; each screen is its own chunk; the editor, terminal and Database Studio load on first use (asserted by the absence of their code in the first screen's requests); the window is shown at first paint.

## DIW-998: Page performance

**Outcome:** the page stays light with long data. **Depends on:** DIW-996. **Size:** M. **Files:** `packages/ui`, `apps/desktop/src/renderer`.

**Acceptance cases:** the run timeline, board and logs are virtualised and tested with one hundred thousand rows; the page holds a bounded window of events and pages older ones from the node; live events are applied once per frame under a recorded burst; diffs and highlighting run in workers; a lint rule fails on nested blur layers and on more than the allowed number per screen.

## DIW-999: Long sessions

**Outcome:** weeks of uptime. **Depends on:** DIW-996. **Size:** S. **Acceptance cases:** a hidden page over its memory limit reloads and returns to the same place; a killed page process is recreated; background browser tabs are suspended and the live count is capped.

## DIW-1000: Security additions

**Outcome:** the controls marked "to add" in [desktop shell](../../platform/desktop-shell.md#security). **Depends on:** DIW-976. **Size:** M. **Files:** `apps/desktop/src/main`, update code, Renovate configuration (this task asks for it).

**Acceptance cases:** navigation away from the app origin and every new window are refused, with tests; an update whose signature does not verify is refused; a rule keeps Electron within its supported versions and fails CI when it falls out; each refusal test runs on macOS, Linux and Windows in the e2e virtual machines.

## DIW-1001: Budgets

**Outcome:** measured budgets that fail the build. **Depends on:** DIW-997, DIW-998, DIW-999. **Size:** M. **Files:** `apps/desktop/e2e`, CI (this task asks for it), [desktop shell](../../platform/desktop-shell.md#budgets).

**Acceptance cases:** each budget in the specification's table is measured on a fixed machine profile; the first measured values are written into the specification with their date; a deliberate regression fails CI; results are kept as CI artefacts.

## DIW-1002: The Notch as its own process (macOS)

**Outcome:** the Notch runs without the desktop window. **Depends on:** DIW-976. **Size:** M. **Files:** `apps/desktop/src/notch`, `node/internal/supervisor`. It carries the native host work of the [Notch plan](2026-11-08-notch-native-implementation.md) into a separate process.

**Acceptance cases:** the node starts the Notch at login when it is on; quitting the desktop app leaves it running; it has its own device session and reaches the node through the local socket; it appears in Processes and can be stopped there; the panel sits over the menu bar and does not take focus until typing is requested.

## DIW-1003: The Notch on Windows

**Outcome:** the same views as a floating panel. **Depends on:** DIW-1002. **Size:** M. **Acceptance cases:** topmost without activation; correct on several displays and scale factors; EN-LTR and AR-RTL snapshots match macOS apart from position.

## DIW-1004: The Notch on Linux

**Outcome:** the same views, best effort on window behaviour. **Depends on:** DIW-1002. **Size:** M. **Acceptance cases:** a transparent rounded panel where the session has a compositor, and a square panel where it has none; tested on the e2e Ubuntu guest under Wayland and X11.

## DIW-1005: The Notch gate

**Outcome:** the decision of [ADR-0030](../../adr/0030-standalone-notch-process.md) point 6. **Depends on:** DIW-1003, DIW-1004. **Size:** S. **Acceptance cases:** idle animation frames, processor time and memory are measured on the three systems and recorded; a system that fails is reported with a recommendation for a native Notch there.

## DIW-1006: Web client for release 1

**Outcome:** the interface in a browser, served by the node. **Depends on:** DIW-958, DIW-995. **Size:** M. **Files:** `apps/web`. It delivers DIW-503 for release 1 and settles DIW-882 by serving the client from the API's own origin.

**Acceptance cases:** sign-in with a passkey or password and a second step; the release 1 screens work at 1440, 1024, 768 and 390 in both languages and both modes; the content policy allows only the node's origin; the same interface package as the desktop, with no copied component; Chromium and Safari both pass the snapshot suite.

## DIW-1007: Node status in the tray and Settings

**Outcome:** the user can see and stop the system without opening Processes. **Depends on:** DIW-975, DIW-995. **Size:** S. **Acceptance cases:** the tray shows whether the node runs and how many agents are working; stop pauses runs at checkpoints first; with the node stopped, the desktop app shows how to start it and does not show an error page.

## DIW-1008: First run with the node as a service

**Outcome:** onboarding matches the new architecture. **Depends on:** DIW-970, DIW-995. **Size:** M. **Files:** `apps/desktop/src/renderer/first-run`, [S12](../../screens/S12-onboarding.md).

**Acceptance cases:** the four counted stages stay four; "where it runs" offers the node on this machine or a node elsewhere; installing the service asks before it registers; the fresh-machine e2e passes on the three systems.

## Failure and recovery boundary

- If the Notch fails its gate on a system, that system gets a native Notch in a later task; the other systems keep the shared one.
- If a budget cannot be met, the task reports the measurement and the cause; the budget is not loosened to pass.
- Until DIW-975 lands, the desktop app keeps its embedded control plane and none of these tasks removes it.

## DIW-1009: The Settings page in the Web file

**Kind:** design. **Depends on:** DIW-995.

**Why:** the Web file has no Settings page. DIW-995 drew *System* there with the Settings navigation; the other sections of [S09](../../screens/S09-settings.md) are missing, so the web client cannot be built from the designs.

**Do:** draw every Settings section in the Web Shell at 1440, 1024, 768 and 390, in EN·Light, EN·Dark, AR·Light and AR·Dark: at workspace scope, and at Global scope for the app level ([S28](../../screens/S28-app-level.md)). At 1440 and 1024 the section list sits beside the content; at 768 and 390 it is a select at the top, as *System* already shows.

**Accept when:** each section of S09 has its web rows recorded in S09 with node ids; every frame is a Web Shell instance built from library parts; no product name is typed.
