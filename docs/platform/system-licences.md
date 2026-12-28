# System › Licences

Apply [ADR-0034](../adr/0034-knowledge-graph.md). Community graph access needs no commercial module. Preserve source evidence across edition changes and rebuild the projection when store compatibility is uncertain. Confirm distribution terms before packaging.

**Status:** Proposed — requested by the owner on 21 November 2026 ("we need to design this for any apps we use in future that have a licence, so it is easy for the user to license his apps if he has licences"); not approved as a specification and not built. Adding a licence on a node is Community scope; distributing licences to many nodes is Enterprise ([23](../23-editions-and-commercial-boundary.md)). Requirement FR-117. Decision [ADR-0028](../adr/0028-system-tools.md) (accepted target, 22 November 2026). Tasks DIW-990–991, in the [modules and System plan](../superpowers/plans/2026-11-21-modules-and-system-tools.md).

**Scope diagram:** [node architecture](../architecture/node-architecture.md#one-manifest-four-readers).

## Purpose

One place where the user adds a licence he owns for any licensed component the platform runs, and sees what each licence covers and when it ends. The first case is the knowledge graph: Neo4j Community Edition by default, and a commercial edition for a user who holds that licence ([ADR-0026](../adr/0026-replaceable-engines.md)).

The licences of a project's dependencies are a different subject: [project security](project-security.md).

## The licence slot

A component declares in its manifest ([modules](modules.md#the-manifest)):

| Field | Meaning |
|---|---|
| What it unlocks | An edition, a feature set or a capacity |
| Form | A key, a file or an activation code |
| Check | How validity and expiry are read, offline where the vendor allows it |
| Without a licence | What the component does: the open edition, a reduced mode, or it does not start |
| On expiry | What changes, and that no data is deleted |

A component with no slot does not appear here.

## Adding and applying

1. The user picks the component and adds the licence, from any client or the command line.
2. The node validates it by the component's declared check and shows what it covers and when it ends.
3. The licence is stored encrypted with the platform's other secrets ([14](../14-security-and-privacy.md)). It is never shown again in full, never written to a log, and never sent to a model.
4. The node applies it: it reconfigures or replaces the component as its manifest describes, and reports the result.
5. Removing a licence returns the component to its behaviour without one. Its former expiry no longer appears on the card.

## Status and expiry

- Each licence shows: valid, ending soon, expired or invalid, with the date.
- A notice is raised before expiry, through the notification channels the user chose.
- On expiry the component follows its declared behaviour. Data is kept. Where a component's data cannot be read by its open edition, the node says so before the licence is applied, and what it will do at expiry (for the knowledge graph: rebuild from the event log).

## Network

Checks are offline first. If a component's vendor requires an online check, the node says which address will be contacted and asks before the first contact; an air-gapped installation can refuse and keep the open edition.

## The platform's own licence

The Enterprise licence of [24](../24-extensions-and-distributions.md) appears in the same list with the same status and expiry behaviour. Community starts and works without it ([ADR-0016](../adr/0016-community-and-enterprise.md)).

## Security

- Adding or removing a licence is policy-checked (`system.licence.add`, `system.licence.remove`) and recorded, without the licence's content.
- A module cannot read another component's licence.
- A licence file is untrusted input: it is parsed by the component's declared format with size limits, and a malformed file is refused.

## Open decisions

1. Whether the node may hold several licences for one component (for example per machine): proposed one per component per node in release 1.
2. Central distribution in Enterprise: specified with the fleet features, not here.
