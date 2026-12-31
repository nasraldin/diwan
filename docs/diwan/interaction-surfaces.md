# Browser and desktop boundaries

[Interaction Engine](interaction.md) · [Environment isolation](isolation.md) · [Authority](interaction-authority.md)

## Eight browser modes

| Mode | Use | Boundary |
|---|---|---|
| Headless Browser | Unattended web task | Same origin, account and evidence policy as visible work |
| Headed Browser | Visible inspection | Only authorized viewers see the session |
| Isolated Browser | Untrusted content | Choose a qualified environment before navigation |
| Persistent Browser | Repeated project work | Explicit persistence grant, encrypted scope, expiry and purge |
| Remote Browser | Authorized runner on another host | Authenticate transport and recheck local veto |
| User Attached Browser | Explicit personal handoff | Narrow tab, origin, account and duration or refuse |
| Disposable Browser | One job | Destroy temporary state and verify cleanup |
| Browser Farm | Parallel scheduling | Separate trust pools, budgets and per-session identities |

![Three independent projects](visuals/int-browser.svg)

Example nine logical sessions. Posta uses Gmail test, Outlook test and UI QA. Marsa uses Docker documentation, release QA and web tests. Diwan uses GitHub test, admin QA and OAuth test. Each has independent cookies, local storage, IndexedDB, session storage, cache policy, download root, network policy, credential binding, grant, resource budget and expiry. Keep extension installation separately reviewed. Validate redirects, popups, frames and new origins before releasing input or credentials.

Use [browser contexts](https://playwright.dev/docs/browser-contexts) for state separation within a qualified trust boundary. A context or profile alone cannot isolate mutually untrusted tenants. Separate processes and environments as required by L0–L5. Never load a personal profile by default. Treat [authenticated browser state](https://playwright.dev/docs/auth) as secret material. A dedicated project session cannot silently become a shared account.

## Native adapters

| Platform | Target integration | Qualification |
|---|---|---|
| Windows | UI Automation and Windows Graphics Capture | Win32, WPF, WinUI, dialogs, focus and DPI |
| macOS | Accessibility and ScreenCaptureKit | Menus, controls, window attribution and OS consent |
| Linux | AT-SPI, PipeWire and XDG Desktop Portal | GTK, Qt, Wayland and X11 tested separately |

Use supported [portal sessions](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.RemoteDesktop.html) for Linux remote input where available. Respect denial and compositor limitations. Expose unavailable capabilities. Target legacy ERP, accounting, design tools, internal applications, approved administration consoles, remote desktops and qualified Android emulators and iOS test environments. For remote surfaces verify both the local viewer and remote target. Never assume nested controls are accessible.

![Independent input](visuals/int-desktop.svg)

## Six desktop modes

| Mode | Condition |
|---|---|
| Background Semantic Control | Use a verified control without stealing focus or moving the physical pointer |
| Isolated Browser | Serve a web flow without attaching to personal tabs |
| Virtual Desktop Session | Require verified separation of user, display, input and clipboard |
| Dedicated VM | Use a separate guest OS and test identity |
| Remote Device | Require enrollment, destination authority and a verified reset |
| Shared Desktop | Require explicit attended consent and immediately yield to the owner |

Default to L4 Full VM for untrusted desktop applications, or a proven equivalent under the isolation contract. A workspace switch alone shares too much state. Disable implicit host folders, clipboard, devices and session forwarding. Do not silently downgrade isolation when a pool is full. Queue or select another qualified runner. Marsa is optional when a compatible VM provider qualifies. Diwan must install and run independently.

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Requested
  Requested --> Authorized
  Requested --> Denied
  Authorized --> Queued
  Queued --> Provisioning
  Provisioning --> Active
  Active --> Idle
  Idle --> Active
  Idle --> Suspended
  Suspended --> Restoring
  Restoring --> Active
  Active --> AwaitingHuman
  AwaitingHuman --> Active
  Active --> Verifying
  Verifying --> Completed
  Verifying --> Recovering
  Recovering --> Active
  Recovering --> Quarantined
  Completed --> Cleanup
  Cleanup --> Released
  Cleanup --> Quarantined
  Released --> [*]
```

On stop or revocation fence input, settle pending effects and clean up regardless of phase. Persist deadlines across suspension. On cleanup detach viewers, close subscriptions and tabs, terminate child trees, release virtual input and remove temporary data under retention policy. Require verified reset before reuse. Quarantine failed resets. Reserve capacity for verification and emergency stops.
