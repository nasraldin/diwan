# ADR-0032 · Four member roles for an installation

**Status:** Accepted · 2026-11-22 (owner, DIW-948: all ten records ADR-0023 to ADR-0032 accepted as recommended). Background: Written on 21 November 2026 from the owner's instruction to settle what the designs left open ("take the recommendation you see is correct").

## Context

[Collaboration and authority](../platform/collaboration-and-authority.md) says that role names and API identifiers need a decision before implementation, and [ADR-0018](0018-node-authority-and-isolated-execution.md) decides users and memberships without naming roles. The Members screens ([S27](../screens/S27-system-status-and-members.md#members)) were drawn with placeholder names. The server today has one account, the Owner.

## Decision

An installation has **four roles for people**. A person has one role in the installation; access to workspaces and projects is granted to the person separately.

| Role | Arabic | Identifier | May do |
|---|---|---|---|
| **Owner** | المالك | `owner` | Everything, including System (stop, remove, licences, modules, resources), members and roles. The first account is an Owner. An installation always has at least one. |
| **Admin** | مشرف | `admin` | Manage workspaces, projects, machines, policies and members below Owner; act on processes; install modules that an Owner allowed. Cannot remove the service, change licences, or change an Owner. |
| **Member** | عضو | `member` | Work in the workspaces and projects granted: create and run tasks, approve what policy lets them approve, use terminals and agents. Sees System read-only. |
| **Viewer** | مشاهد | `viewer` | Read the workspaces and projects granted. Starts nothing, approves nothing, changes nothing. |

- Roles decide **who may act**. Action policies (Off, Ask, Notify, Auto) still decide what an allowed action requires; a role never lets an agent raise its own permissions.
- An agent profile (Builder, Reviewer and the others) is an execution role and is not one of these.
- The last Owner cannot be removed or lowered.
- Enterprise may add roles and delegated administration ([23](../23-editions-and-commercial-boundary.md)); these four are Community.

## Consequences

- The contracts gain a `role` on membership with these four identifiers; the current `Owner` contract keeps its meaning.
- The policy engine checks the role before the action policy, and fails closed on an unknown role.
- The command line and the API refuse the same actions the interface hides.
- The [glossary](../glossary.md#approved-platform-planning-terms) lists Admin, Member and Viewer as planning terms. They join its Structure table, with their catalog keys, in the task that builds membership: every row of that table must have a key with exactly its English and Arabic text (`packages/i18n/src/glossary.test.ts`).

## Alternatives

- **Two roles (Owner and Member).** Simpler, but a team has no way to let someone manage people and machines without giving them the licences and the right to remove the service.
- **Per-permission grants with no named roles.** Most flexible, and hard to explain or audit for a small team; kept for Enterprise if it is wanted.
- **Roles per workspace only.** Leaves no answer for who may touch System and Members, which belong to the installation ([S28](../screens/S28-app-level.md)).
