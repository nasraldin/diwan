# Identity and organization registry

[ADR-0046](../adr/0046-identity.md) · [Shared catalogue](registries.md) · [Operator features](identity-operations.md)

Project 48 views from the local vault, organization directory, authorization, existing security and runtime records, resource reservations and audit. Use stable scoped IDs, source owner, revision, visibility, validity and evidence references. Keep the local cross-server map off remote authorities. Never copy secrets or create parallel authorization stores.

## Identity

| ID | View | Acceptance check |
|---|---|---|
| IAM-01 | Personal Identity | Keep the vault identifier local. |
| IAM-02 | Authentication Identity | Require fresh proof for factor replacement. |
| IAM-03 | External Identity | Reject a mismatched provider subject. |
| IAM-04 | Identity Binding | Prevent automatic email-based merges. |
| IAM-05 | Identity Provider | Verify expected issuer and audience. |
| IAM-06 | Identity Verification | Record method, freshness and result without credentials. |

## Organizations

| ID | View | Acceptance check |
|---|---|---|
| IAM-07 | Organization | Enforce an independent tenant boundary. |
| IAM-08 | Organization Membership | Reject revoked generation on reconnect. |
| IAM-09 | Business Unit | Check parent organization on reassignment. |
| IAM-10 | Department | Reject hierarchy cycles and foreign parents. |
| IAM-11 | Organization Settings | Apply theme and policy to the selected organization only. |
| IAM-12 | Organization Lifecycle | Prevent archived scopes from accepting new work. |

## Teams

| ID | View | Acceptance check |
|---|---|---|
| IAM-13 | Team | Maintain one tenant per team. |
| IAM-14 | Team Membership | Expire one team edge without removing another. |
| IAM-15 | Group | Keep policy groups distinct from delivery teams. |
| IAM-16 | Group Membership | Reconcile removed directory mappings. |
| IAM-17 | Team Assignment | Share one project without duplicating it. |
| IAM-18 | Collaboration Boundary | Require approved releases across organizations. |

## Authorization

| ID | View | Acceptance check |
|---|---|---|
| IAM-19 | Role | Keep four installation roles separate from templates. |
| IAM-20 | Role Assignment | Prevent last-owner removal under concurrent changes. |
| IAM-21 | Permission | Resolve action and resource at the correct scope. |
| IAM-22 | Access Policy | Invalidate outdated compiled revisions. |
| IAM-23 | Authorization Decision | Return a scoped denial reason without hidden facts. |
| IAM-24 | Access Request | Bind approval to exact target and inputs. |

## Agent sharing

| ID | View | Acceptance check |
|---|---|---|
| IAM-25 | Agent Binding | Resolve a distinct alias in each organization. |
| IAM-26 | Sharing Grant | Require explicit owner consent before activation. |
| IAM-27 | Sharing Profile | Default to Capability Only on first opt-in. |
| IAM-28 | Capability Delegation | Bound descendants by parent expiry and scope. |
| IAM-29 | Sharing Limit | Atomically reserve device capacity and tenant budget. |
| IAM-30 | Sharing Revocation | Fence active descendants and leave other bindings intact. |

## Sessions and devices

| ID | View | Acceptance check |
|---|---|---|
| IAM-31 | User Session | Pin server and membership context for each request. |
| IAM-32 | Device Enrollment | Require proof after replacement. |
| IAM-33 | Session Policy | Reject corporate access through weaker local authentication. |
| IAM-34 | Trusted Device | Recheck managed status before offline copies. |
| IAM-35 | Authentication Factor | Protect recovery data and test independent revocation. |
| IAM-36 | Session Revocation | Stop long-lived delivery after invalidation. |

## Administration

| ID | View | Acceptance check |
|---|---|---|
| IAM-37 | Invitation | Reject expired, replayed or misdirected acceptance. |
| IAM-38 | Onboarding Plan | Preview mappings without sharing personal resources. |
| IAM-39 | Offboarding Plan | Track incomplete cleanup and successor receipts. |
| IAM-40 | Ownership Transfer | Verify both parties and excluded assets. |
| IAM-41 | Administrative Delegation | Constrain duties to the authorized organization. |
| IAM-42 | Access Review | Flag unnecessary or expiring access. |

## Governance

| ID | View | Acceptance check |
|---|---|---|
| IAM-43 | Identity Audit | Record attribution without exposing other accounts. |
| IAM-44 | Directory Mapping | Scope provider IDs to connector and tenant. |
| IAM-45 | Provisioning Job | Deduplicate retries and reject stale reactivation. |
| IAM-46 | Privacy Boundary | Test derived data and backups against source scope. |
| IAM-47 | Identity Conflict | Require proof before resolving account collisions. |
| IAM-48 | Identity Benchmark | Attach raw workload, hardware and authorization evidence. |
