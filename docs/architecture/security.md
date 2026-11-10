# Security

> Trust boundaries: where data crosses from one level of trust to another, and what checks it. Sources: [14](../14-security-and-privacy.md), [ADR-0015](../adr/0015-runner-identity-and-channel.md), [03 §2.4](../03-architecture.md#24-runner-appsrunner). For how this repository's own agents are governed, see [agent governance](../engineering/agent-governance.md).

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
  mainp -- "B2: session token, origin and host checks,<br/>Zod-validated requests" --> api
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
| B2 client → server | Requests and the event stream | Session tokens (hashed at rest), idle lock, step-up for credential changes, origin and host checks, Zod validation, rate limits on sign-in and challenges | Team roles (FR-64) |
| B3 runner → server | Hello, scans, run events, command results | Ed25519 identity per runner (ADR-0015), one connection per runner, revocation, message validation, frame and field caps, run ownership (`run.refused`) | — |
| B4 runner → agent | The prompt, secrets, the environment | Allow-listed environment, loader variables blocked, secrets redacted from everything sent or logged | Command and path rules through agent hooks (DIW-402) |
| B5 agent → repository | Files and Git metadata in the worktree | `HardenedGit`: fixed Git environment, locked settings, drivers disabled per call, changes detected after each call | Agents can still write the shared gitdir between checks; the fix is DIW-402 |
| B6 agent → provider | Code and prompts | Outside Diwan: the owner's CLI account | — |
| Policy on actions | Run start, push, merge | `decide()` exists and is tested | **Not called by any app**: nothing is policy-gated yet (P03, DIW-402/403) |

Secrets at rest: owner secrets are encrypted with AES-256-GCM under the server secret key, which lives in the macOS Keychain (desktop) or the Compose `secrets` volume (server), never in the database. Runner and provider keys stay in each machine's keychain and never reach the server ([14 §1](../14-security-and-privacy.md#1-assets)).
