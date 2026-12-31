# Security

[Communication target](../diwan/network-operations.md) · Check session authority independently of heartbeat traffic and bound diagnostics.

**[Security target](../diwan/security.md).** See the [nine planned diagrams](README.md#security-and-execution-isolation) for enforcement and recovery across the authority and runner.

**[Supervision target](../diwan/controls.md).** Bind every decision to scoped grants and current evidence. Check again at execution.

**Baseline reference.** Add [device grant enforcement](../diwan/teams.md) and [derived-data controls](../diwan/memory.md) to the beta boundaries.

> Trust boundaries: where data crosses from one level of trust to another, and what checks it. Sources: [14](../14-security-and-privacy.md), [ADR-0015](../adr/0015-runner-identity-and-channel.md), [03 §2.4](../03-architecture.md#24-runner). For how this repository's own agents are governed, see [agent governance](../engineering/agent-governance.md).

```mermaid
flowchart LR
  subgraph clientzone["Owner's device"]
    ui["Desktop renderer<br/>no Node access"]
    mainp["Desktop main process"]
  end
  subgraph serverzone["Control plane"]
    api["API server"]
    db[("PostgreSQL")]
  end
  subgraph machine["Runner machine"]
    runner["Runner daemon"]
    kc[("Keychain")]
    subgraph sandbox["Untrusted: agent and its worktree"]
      agent["Agent CLI"]
      wt[("Worktree")]
    end
  end
  provider["Model provider"]

  ui -- "B1: preload IPC, typed channels" --> mainp
  mainp -- "B2: origin and host checks, client address rate limit,<br/>session token, validated Connect requests" --> api
  api --> db
  runner -- "B3: Ed25519 challenge per socket,<br/>validated messages, size caps" --> api
  runner -- "B4: allow-listed environment,<br/>secrets from keychain, output redacted" --> agent
  runner -- "B5: HardenedGit, path checks" --> wt
  agent --> wt
  agent -- "B6: the CLI's own connection" --> provider
  runner --> kc
```

| Boundary | What crosses | Enforced today | Not yet enforced |
|---|---|---|---|
| B1 renderer → main | UI actions | Sandboxed renderer with context isolation and no Node integration; a typed preload API | — |
| B2 client → server | Requests and the event stream | Origin and host checks, request limit by socket peer or explicitly trusted proxy's client address before session authentication, session tokens (hashed at rest), idle lock, step-up for credential changes, Protobuf request validation, rate limits on sign-in and challenges | Team roles (FR-64) |
| B3 runner → server | Hello, scans, run events, command results | Ed25519 identity per runner (ADR-0015), one connection per runner, revocation, message validation, frame and field caps, run ownership (`run.refused`) | — |
| B4 runner → agent | The prompt, secrets, the environment | Fresh local consent before launch, allow-listed environment, loader variables blocked, secrets redacted from everything sent or logged | Command and path rules through agent hooks (DIW-402) |
| B5 agent → repository | Files and Git metadata in the worktree | `HardenedGit`: fixed Git environment, locked settings, drivers disabled per call, changes detected after each call | Agents can still write the shared gitdir between checks; the fix is DIW-402 |
| B6 agent → provider | Code and prompts | Outside Diwan: the owner's CLI account | — |
| Policy on actions | Run start, push, merge | Go policy evaluator and grant checks under test. Local authorization required for each CLI attempt | Integrated policy and execution hooks (DIW-402/403) |

Secrets at rest: owner secrets are encrypted with AES-256-GCM under the server secret key, which lives in the macOS Keychain (desktop) or the Compose `secrets` volume (server), never in the database. Private runner and provider keys stay in each machine's keychain and never reach the server ([14 §1](../14-security-and-privacy.md#1-assets)).

## Where authorisation is enforced

Who decides, at each point where something is allowed. Solid: enforced by code today. Dashed: planned. Sources: [14 §2](../14-security-and-privacy.md#2-threats-and-mitigations), [07 §6](../07-settings-and-policies.md#6-policy-engine), [ADR-0005](../adr/0005-policy-engine.md), P03.

```mermaid
flowchart TB
  person(["Owner<br/>members: planned"])
  session["Session and step-up<br/>API server · built"]
  roles["Project roles<br/>planned · P14"]
  wfpolicy["Workflow layer<br/>decide() before every step<br/>planned · DIW-403, P03"]
  approval["Approval<br/>planned · DIW-403"]
  hubcheck["Run ownership and<br/>runner identity<br/>RunnerHub · built"]
  runnerpolicy["Runner layer<br/>hooks, sandbox, command and path guards<br/>planned · DIW-402"]
  sandbox["Worktree, allow-listed environment,<br/>HardenedGit<br/>built"]
  agent["Agent CLI<br/>untrusted"]

  person --> session
  session -.-> roles
  roles -.-> wfpolicy
  session -->|"today: straight to the run routes"| hubcheck
  wfpolicy -.->|"ask"| approval
  approval -.->|"Revalidate bound decision"| wfpolicy
  wfpolicy -.->|"Authorized"| hubcheck
  hubcheck --> consent{"Fresh local consent for this attempt?"}
  consent -->|"Yes"| sandbox
  consent -->|"No"| refuse["Refuse launch"]
  hubcheck -.-> runnerpolicy
  runnerpolicy -.-> sandbox
  sandbox --> agent

  classDef planned stroke-dasharray: 5 5
  class roles,wfpolicy,approval,runnerpolicy planned
```

A signed-in owner can request a run against an eligible account. Before a child starts, the runner requires a local authorization decision for that attempt. Tool discovery and enrollment grant no execution rights. The [target policy](../diwan/controls.md) also requires a current scoped grant and checks at execution.

## Secrets: where each one lives

Sources: [14 §1](../14-security-and-privacy.md#1-assets), [14 §3a–3c](../14-security-and-privacy.md#3a-code-host-credentials).

```mermaid
flowchart LR
  subgraph device["Owner's device"]
    dk["Device key and session tokens<br/>desktop: encrypted with safeStorage"]
  end
  subgraph cp["Control plane"]
    sk["Server secret key<br/>Mac node: Keychain<br/>server: key file in the secrets volume"]
    enc[("secrets table<br/>AES-256-GCM ciphertext")]
    hashes[("Token and device-key hashes,<br/>password hash (argon2id)")]
    hostcred["Code host credentials<br/>planned"]
  end
  subgraph machine["Runner machine"]
    rk["Runner private key (Ed25519)<br/>OS keychain"]
    pk["Provider keys and CLI sign-ins<br/>OS keychain, CLI config"]
    env["Agent environment<br/>allow-listed, per run"]
  end
  provider["Model provider"]

  dk -->|"bearer token"| hashes
  sk -->|"encrypts"| enc
  hostcred -.->|"short-lived push token, per run"| env
  rk -->|"signs a nonce: the key never leaves"| cp
  pk -->|"only what the run needs"| env
  env --> provider

  classDef planned stroke-dasharray: 5 5
  class hostcred planned
```

Provider keys and the runner key never reach the server. The server never returns secret material: public views drop it ([04 §5](../04-domain-model.md#5-code-identifiers-packagescontracts)). Everything an agent's process prints passes the runner's redaction before it is stored or sent.

## Agents that change this repository

The trust model for coding agents working on Diwan itself, from [agent governance](../engineering/agent-governance.md). It is separate from the product's own policy engine above.

```mermaid
flowchart LR
  maintainer(["Maintainer"])
  launch["Launches a session<br/>for one task"]
  agentx["Coding agent<br/>any tool, any model"]
  rules["AGENTS.md and adapters<br/>advisory"]
  preflight["Model policy and preflight<br/>advisory: identity is self-reported"]
  branch["Task branch"]
  ci["CI: verify, governance,<br/>Mermaid parse, dependency audit,<br/>security (gitleaks, osv, licences,<br/>actionlint, zizmor, shellcheck,<br/>hadolint, Semgrep, DCO);<br/>SonarQube when configured;<br/>CodeQL + Scorecard run independently<br/>when public"]
  review["Maintainer review and merge<br/>by hand"]
  main["main<br/>not protected: DIW-748<br/>(checklist: branch-protection.md)"]
  launcher["Trusted launcher identity<br/>planned · DIW-749"]

  maintainer --> launch
  launch --> agentx
  rules -.->|"read, not enforced"| agentx
  preflight -.->|"read, not enforced"| agentx
  agentx --> branch
  branch --> ci
  ci --> review
  review --> main
  launcher -.->|"would make the policy enforceable"| preflight

  classDef planned stroke-dasharray: 5 5
  class launcher planned
```

Today the only real controls are the ones on the right: CI on the pull request and the maintainer's review. Everything an agent is told is advisory, and an agent with push access could bypass both by pushing to `main` until branch protection exists.
