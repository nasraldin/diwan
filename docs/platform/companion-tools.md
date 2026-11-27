# Companion tools

**Status:** direction stated by the owner on 11 November 2026; not implemented, and the packaging is not decided. Community scope. Requirement FR-108. The decision record is task DIW-861 in the [terminal plan](../superpowers/plans/2026-11-11-terminal.md).

**Scope diagram:** none of its own until DIW-861 decides the packaging; today's desktop app and its parts are in [containers](../architecture/containers.md).

## Purpose

Moca Studio is building a set of tools that the main app uses and that are also useful alone. The owner named two: the [terminal](terminal.md) and the [Notch](../22-notch.md). More will follow. This page records the rule they share, so each one is not designed from scratch.

## The rule

A companion tool:

1. **Works by itself.** It starts and is useful without the main app open. Where it needs Moca Studio's data (the Notch shows runs), it says plainly what is missing when Moca Studio is not reachable and still does what it can.
2. **Is the same tool inside the main app.** One implementation, embedded in the app and shipped alone. Never two.
3. **Depends inward only.** It may use the shared packages (tokens, UI parts, i18n, contracts). The main app may depend on it. It does not depend on the main app.
4. **Follows the same standards:** English and Arabic, light and dark and every theme, the same policy and security rules when it touches Moca Studio's data.
5. **Adds no second authority.** It has no task board, policy engine, account store or notification rules of its own ([22](../22-notch.md#product-boundaries) already says this for the Notch).

## What is known today

| Tool | State | Standalone today |
|---|---|---|
| Terminal | Read-only run transcript inside the desktop app | No. Planned: DIW-871 |
| Notch | Specified ([22](../22-notch.md), [ADR-0013](../adr/0013-notch-host.md)); designs in their own Figma file | The specification makes it an optional surface of the desktop app; whether it also ships alone is part of DIW-861 |

## Open decisions (DIW-861)

1. **Packaging.** One installer that includes the tools, separate apps, or both. This is an architecture decision and needs a new decision record; none of the accepted records is edited.
2. **How a standalone tool finds Moca Studio.** Proposed: the same local control plane address and device session the desktop app uses ([ADR-0014](../adr/0014-owner-account-and-device-sessions.md)); no second sign-in.
3. **Which other tools are companion tools.** The owner said more are planned and named none beyond these two. Each new one is added to the table above when it is specified.
4. **Updates and versions.** Whether a tool updates with the main app or on its own.

## Out of scope

A plugin system for third parties to add their own desktop tools. Extensions are specified separately ([extensions](extensions.md)).
