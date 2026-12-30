# Clients and experience

[Review index](reviews.md) · [ADR-0059](../adr/0059-review-clients.md) · FR-554–563 · [DIW-1038](../15-roadmap-and-tasks.md#active-direction) · Accepted design, qualification pending

An owner starts a task on Linux, reviews it from a phone and returns to a customized Arabic desktop. The run, approvals and accessibility guarantees must survive changes in presentation.

Share versioned semantic actions and scoped projections across clients. Render using the [presentation contract](ui-design.md). Keep the desktop shell, optional companion and execution service independently restartable. Use responsive web for phone access in release one.

A pixel-identical shell forces desktop gestures onto phones. Separate implementations of policy drift when clients reconnect. Test behavioral parity against recorded state transitions and expose unavailable capabilities explicitly.

![Continue a session on another device](visuals/review-clients.svg)

[Try this example offline](visuals/README.md#try-the-cross-domain-examples) · A different layout can preserve selection by item ID and discard stale actions.

## Client capability matrix

This is the minimum target for each surface, subject to current grants. Full means complete within the authorized workspace. A handoff opens the same resource in a capable client and never transfers credentials.

| Capability | Desktop | Web | iOS and iPadOS | Android | Notch |
|---|---|---|---|---|---|
| Inspect run and evidence | Full | Full | Adaptive | Adaptive | Summary |
| Approve or stop | Protected UI | Protected UI | Step-up when needed | Step-up when needed | Stop with context, hand off approval |
| Author layouts | Full | Full | Select eligible | Select eligible | Hand off |
| Terminal input | Separate grant | Separate grant | Hand off initially | Hand off initially | Hand off |
| Native availability | Release one target | Responsive at release one | After release one | Native delivery on hold | Optional at release one |

```mermaid
flowchart TD
 A[Open resource] --> B{Membership current}
 B -->|No| C[Lock and clear projection]
 B -->|Yes| D{Supported action}
 D -->|No| E[Explain and offer handoff]
 D -->|Yes| F[Accessible review]
 E --> G[Reopen on trusted client]
 G --> B
 F --> H{Revision still current}
 H -->|No| I[Refresh evidence]
 H -->|Yes| J[Submit once]
```

## Worked session

A phone sees a notification for revision 17. A desktop has already accepted revision 18. The phone opens the current run with a stale-request notice, preserves the selected organization and cannot submit the old approval. On returning to the desktop, the shell restores focus by semantic item ID even if the current style uses a table instead of a board.

## Verification matrix

Each review below defines an independently testable slice. Gate numbers identify the first fixture, including simulated dependencies. Live qualification waits for the owning services and [integrated checks](reviews.md#qualification-protocol). All examples are synthetic.

## P31

**Desktop application and native OS integration** · R89 · FR-554 · G2 · [Prior specification](../platform/desktop-shell.md)

_Which window, tray, shortcut and sleep behaviors are platform-specific?_

**Desktop host.** Use GPUI behind a platform adapter for windows, tray, shortcuts, notifications and secure storage. Own subscriptions per visible window. Closing the last window releases renderer resources while the service observes its independent lifetime policy.

**Registry links.** [UI-42 rendering capability](ui-registry.md) · [UI-47 ui recovery](ui-registry.md).

**Fixture fields.** window ID, display, focus key, last cursor, scale.

**Failure and recovery.** On wake rediscover the endpoint, refresh membership and request deltas or a snapshot. Restore windows within available displays. Fall back to a safe built-in after a layout crash.

**Acceptance.** Resume active work on all three systems and test keyboard focus. Cycle 100 opens, display removals and sleeps. Inspect handle count, resident memory after idle and duplicate shortcut registration.

**Additional test.** Restore a secondary window after removing its display. Confirm bounds, shortcuts and subscriptions are corrected.

## P32

**Web application and remote access** · R90 · FR-555 · G2 · [Communication and networking](communication.md) · [Workspace architecture](workspaces.md)

_Which browser capabilities and session limits apply remotely?_

**Web client.** Use React and TypeScript over the same versioned command and event interfaces. Keep browser state scoped and minimal. Support approved HTTPS reverse proxies, explicit origins, secure sessions and anti-forgery checks. Never expose a runner port.

**Registry links.** [NET-06 client capability](network-registry.md) · [NET-08 device session](network-registry.md).

**Fixture fields.** origin, session, capability revision, cursor, client build.

**Failure and recovery.** When a stream stalls, retry with jitter and cursor validation. On revoked access discard projections and cached responses, stop reconnect and require sign-in. Reload incompatible clients after preserving safe drafts.

**Acceptance.** Reconnect through a proxy after revocation and client upgrade. Test a proxy that buffers streams, a stale browser tab and two organizations on one device. No cached protected page should survive sign-out.

**Additional test.** Switch tenants in a second tab while reconnecting. Reject the old tenant stream and clear outdated suggestions.

## P33

**iOS, iPadOS and mobile companion** · R91 · FR-556 · G2 · [Interactive sessions and continuation](sessions.md) · [Multi-device session recovery](session-recovery.md)

_What can be viewed, approved or resumed in the background?_

**Apple companion.** Use SwiftUI after release one. Offer a compact inbox on iPhone and split navigation on iPad. Push carries an opaque reference. Fetch live evidence after unlock and use device authentication plus server policy for sensitive actions.

**Registry links.** [IAM-33 session policy](identity-registry.md) · [SES-42 session recovery](session-registry.md).

**Fixture fields.** notification reference, selected scope, displayed revision, expiry.

**Failure and recovery.** Keep only permitted encrypted drafts across suspension. Never queue approvals offline. A revoked session closes sensitive views and invalidates local access before reopening.

**Acceptance.** Recover after suspension and reject expired push actions. Test VoiceOver, Dynamic Type, split resizing and duplicate notifications. Verify one decision bound to the displayed artifact.

**Additional test.** Open the same push twice during a locked-device transition. Count successful server decisions.

## P34

**Android and tablet architecture** · R92 · FR-557 · G2 · [Interactive sessions and continuation](sessions.md) · [Multi-device session recovery](session-recovery.md)

_How do adaptive panes, background limits and offline actions interact?_

**Android companion.** Keep native delivery on hold under [release scope](../adr/0031-release-1-scope.md). Target Kotlin and Jetpack Compose with window-size adaptation, keyboard navigation, stylus support and a single navigation state. Use responsive web meanwhile.

**Registry links.** [UI-16 component state](ui-registry.md) · [SES-42 session recovery](session-registry.md).

**Fixture fields.** route, draft handle, selected item, restored revision.

**Failure and recovery.** Persist route IDs and drafts across process death, never the authority to act. Reconstruct views from current grants. Defer background work when the OS restricts it.

**Acceptance.** Rotate, suspend and reconnect a tablet during handoff. Verify no duplicate input after rotation, split-screen, process eviction and return from a deep link.

**Additional test.** Rotate a tablet during step-up authentication and terminate the process. The draft may return, the approval may not.

## P35

**Diwan Notch, floating assistant and quick access** · R93 · FR-558 · G2 · [Workspace architecture](workspaces.md) · [UI architecture and design system](ui-design.md)

_Which surfaces may float and what stays hidden?_

**Quick access host.** Retain the independent lifetime of ADR-0030 under [ADR-0033](../adr/0033-diwan.md). Use an optional lightweight native surface without requiring Electron. Subscribe to summaries only. Show the current tenant, pause indication and explicit quit.

**Registry links.** [UI-19 widget](ui-registry.md) · [UI-24 widget resource budget](ui-registry.md).

**Fixture fields.** surface, privacy state, summary subscription, lifetime policy.

**Failure and recovery.** Hide sensitive content during lock or known capture. Default to redacted when capture state is uncertain. Fall back to tray or a keyboard panel where overlay support is absent. Release hooks on quit.

**Acceptance.** Check screen sharing, focus restoration and unsupported displays. Quit desktop and companion separately. Measure idle wakeups and confirm neither exit cancels approved work.

**Additional test.** Simulate unavailable overlay support and lock the screen. Verify tray fallback without exposing task titles.

## P36

**Settings, preferences and configuration center** · R94 · FR-559 · G2 · [Prior specification](../platform/settings.md)

_How are user, device, project and organization overrides resolved?_

**Settings resolver.** Declare type, owner, scope, default and restart impact per setting. For overridable presentation keys apply built-in, preset, organization default, project, user then device preference. Enforce mandatory policy and device veto independently. Show effective value and source.

**Registry links.** [UI-03 workspace preference](ui-registry.md) · [UI-05 workspace revision](ui-registry.md).

**Fixture fields.** setting, source layer, effective value, override revision, restart impact.

**Failure and recovery.** Reject stale writes and invalid combinations atomically. Reset removes only the selected override. Restore last valid preferences after a failed renderer reload. Never export secrets.

**Acceptance.** Explain a locked value and restore defaults across devices. Verify one device reset preserves another device override and organization locks remain visible in Arabic.

**Additional test.** Change policy while a user is editing the same key offline. Present both the rejected override and controlling rule.

## P37

**Onboarding, setup wizard and first run** · R95 · FR-560 · G2 · [Installation presets and component lifecycle](setup.md) · [Deployment and installation](distribution.md)

_How are interrupted setup and optional components explained?_

**Setup coordinator.** Offer create local, host or join existing service. Start with Personal Balanced, Adaptive resources, Majlis and on-demand Neo4j. Show a component plan, download size, offline availability, ownership and explicit grants before installation.

**Registry links.** [DIST-11 dependency resolution](distribution-registry.md) · [DIST-18 package ownership](distribution-registry.md).

**Fixture fields.** plan digest, component owner, install checkpoint, rollback path.

**Failure and recovery.** Checkpoint each verified step. Resume only with a matching plan digest and current permissions. Clean only installer-owned partial files. If an optional component is missing offer the lightweight alternative explicitly.

**Acceptance.** Resume an offline Personal Lite install and opt into Neo4j. Start twice without duplicate services. Confirm no graph process wakes through a settings preview.

**Additional test.** Interrupt after verification and before activation. Resume without redownloading a verified local payload.

## P38

**Accessibility, internationalization and RTL** · R96 · FR-561 · G2 · [UI architecture and design system](ui-design.md) · [Agent-generated interfaces](ui-packages.md)

_Which accessibility criteria apply to every shell and extension?_

**Accessibility contract.** Require named roles, logical focus order, visible focus, reduced motion, keyboard access, high contrast and text scaling. Mirror layout direction, isolate mixed-direction identifiers and keep code, paths and numeric digests stable. Localize plurals and dates.

**Registry links.** [UI-30 motion policy](ui-registry.md) · [UI-36 focus policy](ui-registry.md).

**Fixture fields.** semantic role, direction, focus order, announcement priority.

**Failure and recovery.** Reject a custom surface that obscures approval scope or traps focus. Restore a built-in and announce the reason. Throttle live region updates and retain a readable transcript.

**Acceptance.** Complete approvals with keyboard and screen reader in Arabic and English. Test both themes, 200% zoom, long Arabic labels, IME composition and a mixed-direction resource path. Verify the announced target matches submission.

**Additional test.** Switch language while a dialog is open. The focused decision, target and cancel action must stay discoverable.

## P39

**Design identity, branding and iconography** · R97 · FR-562 · G2 · [Prior specification](../platform/design-handoff.md)

_Which assets and tokens define the product across clients?_

**Brand library.** Use [repository assets](../../brand/README.md) and semantic tokens for the Diwan name, glyph, typography, focus and status. Keep the identity and security indicator outside customizable content. Bundle local scalable symbols and label interactive icons.

**Registry links.** [UI-25 design token](ui-registry.md) · [UI-26 theme](ui-registry.md).

**Fixture fields.** token revision, asset variant, contrast pair, fallback font.

**Failure and recovery.** Reject packages that imitate protected controls. Fall back to shipped assets for missing glyphs. Use shape and text alongside status color. Do not mirror brand marks or technical identifiers.

**Acceptance.** Check legibility, contrast and icon variants at native sizes. Compare light, dark and high-contrast renders at small sizes with fonts unavailable. Verify no network dependency.

**Additional test.** Hide a package font and icon in both themes. Verify that fallback text alone still identifies destructive actions.

## P40

**Client feature parity and adaptive UX** · R98 · FR-563 · G2 · [Prior specification](../platform/app-shells.md)

_Which capabilities are required, conditional or unsupported per client?_

**Parity owner.** Maintain the matrix above per negotiated client capability. Compare actor, authorization, evidence, action ID, outcome and pending state across clients. Device limitations may change presentation but never grant additional authority.

**Registry links.** [NET-06 client capability](network-registry.md) · [UI-42 rendering capability](ui-registry.md).

**Fixture fields.** action ID, minimum surface, evidence revision, handoff reference.

**Failure and recovery.** Offer a short-lived resource reference for unsupported actions. Require the receiving client to authenticate again as needed. Resolve stale routes to an explanation, never a different project.

**Acceptance.** Map one end-to-end task to each client and expose gaps. Run the revision 17 scenario on every eligible client, including a custom layout. Report unsupported platforms separately from passing ones.

**Additional test.** Replay one task on compact and wide layouts. Compare command payloads after excluding client presentation metadata.
