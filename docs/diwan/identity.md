# One local identity across independent organizations

[ADR-0046](../adr/0046-identity.md) · Accepted target · [Bilingual examples](visuals/README.md#try-the-identity-examples)

The [Go authentication package](../../node/internal/auth/doc.go) includes local sign-in, passwords, device sessions, factors, recovery, passkeys and [people operations](../../node/internal/auth/people.go) with invitations and four roles. Preserve these fixtures separately from the [beta baseline](../15-roadmap-and-tasks.md#current-implementation-snapshot). Multi-organization federation and the controls below require implementation and qualification in the target architecture.

![Personal identity and independent memberships](visuals/iam-hub.svg)

Nasr can use Personal for Marsa, Posta and Diwan, lead engineering in Company A, consult in Company B and contribute to open source. His local vault presents one switcher. Each authority sees its own account and authorized memberships. Never transmit the vault ID, other employers, private projects, unshared agents, personal models, device inventory or unrelated spend. Reusing the same public email or display name can still correlate accounts. Offer separate names and addresses.

## Twelve distinct identities

| Identity | Boundary and lifecycle |
|---|---|
| Personal Identity | Local person and vault. Remains after leaving a company. |
| Authentication Identity | Verified factor or provider subject. Replace only after proof. |
| Server Identity | Account scoped to a verified server authority. |
| Organization Membership | Current relationship, role bindings, revision and expiry in one tenant. |
| Team Membership | Organization-local assignment with its own validity. |
| Project Membership | Explicit rights on one project including approved team relationships. |
| Device Identity | Independent enrollment and device-bound trust. Replace on reenrollment. |
| Runner Identity | Revocable execution service on that device. |
| Agent Identity | Stable owner-scoped identity independent of model, run and device. |
| Service Identity | Nonhuman service principal with limited audience and rotation. |
| Workload Identity | One execution attempt under a current lease. |
| Session Identity | Expiring authenticated context bound to authority and active scope. |

Email changes preserve identity. Device replacement requires fresh proof and enrollment. Model changes preserve agent identity after capability checks. Suspension of A invalidates its delegated contexts without disabling B or the personal vault.

## Sign-in, linking and recovery

![Separate server sessions](visuals/iam-sessions.svg)

Protect local references through Keychain, Windows Credential Manager or Linux Secret Service where available. If secure storage is unavailable, disable persistent credentials until a supported protection path exists. Keep raw secrets out of logs, exports and shared profiles. Support local username/password, passkeys/WebAuthn, TOTP and recovery codes. No Diwan cloud dependency.

```mermaid
flowchart TD
  A[Select verified server] --> B[Authenticate both accounts]
  B --> C{Proof and explicit consent?}
  C -->|No| D[Leave bindings unchanged]
  C -->|Yes| E{Unique provider binding?}
  E -->|No| F[Resolve conflict with fresh proof]
  E -->|Yes| G[Store local association]
  G --> H[Request scoped session]
  H --> I{Current membership and factors?}
  I -->|Yes| J[Open permitted workspace]
  I -->|No| K[Keep organization locked]
```

For [OpenID Connect](https://openid.net/specs/openid-connect-core-1_0.html#ClaimStability), key the subject by verified issuer and subject within its configured trust boundary. Validate target audience, signature, lifetime and request binding. Never merge by email or domain. Bind SAML to the configured issuer and stable subject. For GitHub/GitLab OAuth resolve a verified provider account through its authenticated integration. Reject ambiguous subject reuse. Reauthenticate for link, unlink and recovery. Verify a remaining login path before unlinking and revoke affected tokens. Personal recovery never overrides corporate SSO or MFA.

Support OIDC and SAML 2.0 through pluggable providers including Entra ID, Keycloak, Google Workspace and Okta. Connect Active Directory and LDAP directories through authenticated encrypted channels such as LDAPS. Keep service accounts distinct from people. [SCIM 2.0](https://www.rfc-editor.org/rfc/rfc7644) provisions users and groups separately from sign-in. Track external IDs per connector and tenant, deduplicate retries, reject stale changes and reconcile missed updates. [Entra provisioning](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/use-scim-to-provision-users-and-groups) must exercise create, change, group removal and deactivation. A restored or late provisioning event cannot silently reactivate a revoked grant. During outages block actions requiring unavailable proof and surface expiry without falling back to a weaker identity.

## Organization structure

![Teams collaborate on a shared project](visuals/iam-structure.svg)

An installation hosts one or more organizations. Each organization is a data boundary. Business units and departments are optional. Teams connect people to work, groups map permissions, workspaces organize collaboration and projects own outcomes. Environments scope execution. Missions decompose into tasks with specific resources. A small team can start with one organization, project and team. Reject cycles and cross-tenant parentage.

```mermaid
erDiagram
    SERVER_ACCOUNT ||--o{ MEMBERSHIP : holds
    ORGANIZATION ||--o{ MEMBERSHIP : admits
    ORGANIZATION ||--o{ TEAM : contains
    ORGANIZATION ||--o{ PROJECT : owns
    MEMBERSHIP ||--o{ TEAM_MEMBER : joins
    TEAM ||--o{ TEAM_MEMBER : includes
    TEAM ||--o{ PROJECT_GRANT : receives
    PROJECT ||--o{ PROJECT_GRANT : scopes
```

Use unique membership edges and tenant-qualified foreign keys. One person can join multiple teams and multiple teams can access one project without duplicating either. Membership grants a ceiling. Resolve [effective access](identity-access.md) separately from [agent bindings](identity-sharing.md).
