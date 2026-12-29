# Deployment

[Identity target](../diwan/identity.md) · Separate local account associations from independently authenticated server memberships.

[Recovery target](../diwan/recovery.md) · Require coordinated capture and verified object coverage.

[Distribution target](../diwan/distribution-deployment.md) · For hosting Diwan itself, follow the installation owner and fleet plan.

[Reliability target](../diwan/observability.md) · Keep lifecycle, liveness, readiness and trust separate. Assign one restart owner per component.

[Communication target](../diwan/communication.md) · Use local IPC or an authorized remote service. Enroll runners outbound and fence leadership on failover.

For the target deployment options see [placement and setup](../diwan/setup.md) and [verified transitions](../diwan/lifecycle.md#change-configuration-without-starting-over). The existing Compose and beta paths below describe their own versions.

**Baseline reference.** See [target topology](../diwan/system.md) for personal and team placement.

> Where each container runs. Sources: [03 §2.7a–b](../03-architecture.md#27a-embedded-control-plane-appsdesktopsrccontrol-plane-diw-107), [03 §5](../03-architecture.md#5-deployment-personal), [`deploy/README.md`](../../deploy/README.md), [ADR-0015](../adr/0015-runner-identity-and-channel.md), [ADR-0018](../adr/0018-node-authority-and-isolated-execution.md).

## One Mac (the node, built)

```mermaid
flowchart TB
  subgraph mac["The owner's Mac"]
    subgraph app["Diwan.app (Electron)"]
      renderer["Renderer<br/>React UI"]
      main["Main process<br/>IPC and generated client"]
    end
    node["diwan-node service<br/>API, PostgreSQL, local socket"]
    runner["Go runner<br/>supervised by diwan"]
    agents["Agent CLIs"]
    kc[("macOS Keychain")]
  end

  renderer -- "preload IPC" --> main
  main -- "On this Mac: Connect calls and StreamEvents on the local socket" --> node
  main -- "installs or finds; quit does not stop" --> node
  node --> kc
  node -- "starts enrolled runner" --> runner
  runner -- "signed channel on local socket" --> node
  runner --> agents
  runner --> kc
```

The desktop package ships `diwan` and does not contain PostgreSQL, Temporal or Node.js (DIW-975). The node downloads PostgreSQL from `repo.maven.apache.org`, verifies the pinned SHA-256 and starts PostgreSQL on the machine. The node keeps running after the app quits. Its API secret is in the keychain. The desktop encrypts the owner's session with `safeStorage`.

After PostgreSQL is ready, the node keeps its loopback database address for the lifetime of the process. The API pool and the event listener reconnect to that address after a supervised database restart. A fresh node process can choose another free port before it publishes its database address.

## Windows desktop service setup

Before requesting elevation, the desktop matches its packaged helper against the Diwan installation in the native and x86 Program Files known folders.

The packaged desktop requests elevation for the installed service helper. If it cannot prepare or run the helper, setup reports a startup failure and keeps the local endpoint unavailable. After a successful helper exit, the desktop checks service status before publishing the endpoint.

```mermaid
flowchart LR
  prepare["Match packaged helper to its Windows Program Files location"] -->|ready| helper["Run elevated service helper"]
  prepare -->|unavailable| failed["Report startup failure"]
  helper -->|failed| failed
  helper -->|successful| probe["Check node status"]
  probe -->|answers on local pipe| ready["Publish local endpoint"]
  scm["Windows service manager"] -->|"node exits with an error"| restart["Restart after five seconds, up to three times"]
  restart --> node["Node service"]
  node -->|first database start| staging["Create private data.init directory"]
  staging --> init["Initialize PostgreSQL and write configuration"]
  init -->|success| publish["Rename cluster into place"]
```

## Server with Compose (built)

```mermaid
flowchart LR
  subgraph host["Homelab or VPS: deploy/docker-compose.yaml"]
    subgraph internal["internal network, no published port"]
      pg[("postgres<br/>diwan, temporal, temporal_visibility")]
      temporal["temporal"]
    end
    server["Go node<br/>non-root, read-only root filesystem<br/>published on 127.0.0.1:4310"]
    backup["backup<br/>nightly pg_dump sets"]
    secrets[("secrets volume")]
    prepare["secrets setup<br/>rejects obsolete Compose settings"]
  end
  ts{{"Tailscale<br/>tailscale serve (https)"}}
  desktop["Desktop app"]
  runner["diwan-runner on each machine"]

  server --> pg
  temporal --> pg
  backup --> pg
  pg -->|waits for| prepare
  prepare --> secrets
  server --> secrets
  ts --> server
  desktop --> ts
  runner --> ts
```

Clients and runners accept `http` only on loopback or to a node the local `tailscaled` confirms; anything else must be `https` ([14 §3c](../14-security-and-privacy.md)).

## Several nodes (planned)

```mermaid
flowchart LR
  subgraph a["Node A: owner's Mac"]
    ca["Control plane"]
    ra["Runner"]
  end
  subgraph b["Node B: team server"]
    cb["Control plane"]
    rb["Runner"]
    vm["Isolated VMs or containers<br/>Tart, QEMU, KVM (P10–P12)"]
  end
  ca <-.->|"authority per project,<br/>enrolled node identity (P14–P15)"| cb
  ra -.-> ca
  rb -.-> cb
  rb -.-> vm

  classDef planned stroke-dasharray: 5 5
  class ca,ra,cb,rb,vm planned
```

One authority accepts shared changes for each project, and there is no implicit authority election on disconnect. Dispatch needs both project and local-node permission, and nodes reconcile after a partition without duplicate accepted work or credential transfer ([ADR-0018](../adr/0018-node-authority-and-isolated-execution.md), gate G3).
