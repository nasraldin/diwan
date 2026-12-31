# Collaboration and project authority

[Identity target](../diwan/identity-administration.md) · Revoke only affected grants and reconcile outstanding work before reassignment.

**[Supervision target](../diwan/supervision.md).** A substitute assumes only explicit delegated authority. Scheduling leadership alone grants no project role.

**[Current contract](../diwan/README.md).** Use expiring per-member sharing grants and fenced attempts. Assign supervisors independently of installation roles. Prior implementation choices below apply only where compatible.

**Status:** accepted Community scope; not implemented. Requirement FR-64. [Edition boundary](../23-editions-and-commercial-boundary.md) · [Architecture](../03-architecture.md#7-community-platform-direction).

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#collaboration-and-project-authority). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

## Purpose

A developer can start on one machine, connect remote runners and later work with a team without changing editions. Community supports shared projects across local and remote Diwan nodes, with project roles and a clear authority for changes.

## Ownership

| Concept | Responsibility |
|---|---|
| User | A person with an authenticated identity, separate from their devices and agent profiles |
| Node | A Diwan installation participating in project access or execution; not every node must hold project authority |
| Project authority | The installation responsible for accepting a project's authoritative work, policy and approval changes |
| Runner | A machine-side service executing authorised runs; connecting a runner does not make it a project authority |
| Membership | A person's access to a workspace/project, including the actions their role permits |

These are design terms. Contract fields and API identifiers require a domain/auth ADR before implementation; the four member roles are accepted in [ADR-0032](../adr/0032-member-roles.md). The existing `Owner`, `Device` and `Runner` contracts retain their current meanings until then.

## Community requirements

- Support invitations or an equivalent explicit access-grant flow, membership revocation and project RBAC without an Enterprise licence.
- Support shared projects across local and remote nodes without a commercial node or runner limit.
- Make the authority for each project visible. An offline client must not present cached state as a newly accepted approval or policy change.
- Coordinate task assignment and branch/worktree ownership so reconnecting nodes cannot start duplicate work or accept the same approval twice.
- Authenticate people, nodes and runners for their own roles. A trusted runner is not automatically a project administrator.
- Record who requested and approved an action, from which device/node and against which work or commit version.
- Preserve drafts and checkpoints through disconnects. Define conflict handling before enabling offline writes or authority transfer.
- Keep a standalone installation fully useful. A team service or organisation hierarchy must not be required for personal use.

## Policy and identity

Project roles decide which people may act. Action policies decide what an authorised action requires: Off, Ask, Notify or Auto. An agent profile is an execution role, not a human access role. Neither a membership change nor an autonomy preset can let an agent raise its own permissions.

Enterprise may add corporate identity provisioning, organisation hierarchy, central policy distribution and delegated administration. Ordinary project access, roles, approvals and audit remain Community. Existing globally locked policies are installation-wide today; their relationship to future organisation-wide controls needs a reviewed scope model.

## Decisions needed before implementation

Implement identity across nodes, the accepted single-authority topology and version/fencing rules, bounded disconnected revocation and the path from the current owner to team membership. Detailed transfer protocol and HA remain separately scoped. The vision does not choose leader election or multi-master replication; PostgreSQL remains the operational database. Keep these decisions explicit rather than treating “distributed” as a replication algorithm.

## Acceptance evidence

Demonstrate two users working on one project through separate nodes, access refusal outside membership, revocation, duplicate-assignment prevention, a stale approval rejected after reconnect, and a standalone Community installation with Enterprise absent. Define recovery evidence for authority loss before claiming high availability.

## Approved authority and disconnect behaviour

Every installation is an autonomous node: it can own personal projects, coordinate some shared projects and participate in others. Each shared project has one designated authority at a time. Both authority policy and local execution-node policy must permit a command. Enrollment binds identity, membership, consented capabilities and revocation; personal credentials/private memory stay local.

Assignments carry work version, attempt, runner/node, authority epoch, fencing token and lease. Accept progress/results only against the current assignment. Already authorised work may continue within its grant/lease while disconnected and buffer bounded events. New shared exclusive claims pause without the authority. No automatic participant promotion or multi-master writes are implied.

Lease expiry cannot undo filesystem writes. Preserve isolated outputs, reject stale authoritative updates and reconcile attempts/evidence on reconnect. Explicit quiesced authority transfer is separate from HA/leader election. Current single-owner contracts remain current implementation until additive membership/identity tasks ship. Tasks: DIW-714/715.
