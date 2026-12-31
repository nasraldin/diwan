# Node service

Use [`diwan`](../user-guide/README.md#command-line) in the terminal. The desktop bundles the same executable. The service, its data and the OS credential namespace use `diwan-node` so they remain separate from the desktop application on case-insensitive filesystems.

For [knowledge graph operation](../diwan/graph.md), supervise the managed Neo4j process independently of the desktop. Respect on-demand start and personal idle shutdown. Never manage the process behind an external endpoint. Personal Lite starts without Neo4j.

The [current contract](../diwan/README.md) requires one authority per project and headless operation. The Go beta runs PostgreSQL and the API during the staged Rust migration. It does not install a separate workflow service.

**Status** · Community FR-113. [ADR-0023](../adr/0023-headless-node.md) and [ADR-0025](../adr/0025-schema-first-api.md) define headless operation and the service contract. [ADR-0062](../adr/0062-clean-cutover.md) supersedes the Go target and conflicting engine choices in [ADR-0024](../adr/0024-go-for-the-node.md) and [ADR-0026](../adr/0026-replaceable-engines.md). Use the [task register](../15-roadmap-and-tasks.md#headless-node-go-core-and-one-api-21-november-2026) and [migration plan](../superpowers/plans/2026-11-21-go-node-migration.md) for beta evidence. The [cutover register](../diwan/cutover.md) governs replacement.

**Scope diagram:** [node architecture](../architecture/node-architecture.md).

## Purpose

One answer to "what is running when no window is open, and how do I reach it". The node is the whole system: it can be installed, started, used, upgraded and removed without any graphical client.

## Roles

One binary; a machine enables the roles it needs.

| Role | Does | Needs |
|---|---|---|
| Server | Serve the API, enforce policy, record events and connect runners | PostgreSQL in the beta. See [delivery](../diwan/delivery.md) for the workflow runtime decision. |
| Runner | Runs agents, terminals, development servers and environments on this machine; keeps the durable outbox | A connection out to a server role |
| Command line | Every API method as a command; offline commands that work when the node is down | Nothing running, for the offline commands |

On macOS and Linux the user service supervises the enrolled local runner. On Windows the node runs under its service account and the runner starts in the owner’s session through a limited, interactive scheduled task. Its signing key is protected with the owner’s Windows DPAPI credentials.

The desktop, CLI method commands, MCP and the health probe use the local socket or named pipe by default. A TCP listener alone cannot establish service health.

A fresh installation writes `desktopVersion: 2` even when only the local socket is enabled. The service, CLI and desktop require that version. An older or unversioned configuration requires a clean installation. A newer one requires its matching program. Never edit the version by hand.

The desktop uses `configure-desktop` to add a missing loopback listener and passkey settings to a current `diwan-node` installation. It preserves the data and node identity and refuses incompatible relying-party settings. The owner chooses the runner home in Start a run. The desktop sends the one-use enrollment token to `diwan runner attach` over standard input. The runner connects to the node over its local socket or named pipe.

### Local runner authorization

Enrollment establishes the machine identity. Each run attempt also requires approval on that machine, including after a pause or retry. Configure an owner-controlled executable with `diwan runner start --authorize-run <absolute-path>` or set `DIWAN_RUN_AUTHORIZER` in the runner’s environment. The managed runner reads the environment of its service or scheduled task. With no authorizer, the runner can register and connect but refuses work.

The runner sends one JSON object on standard input containing `serverUrl`, `runnerId`, `runId`, `providerAccountId`, `adapter`, `workspace`, `project` and the resolved absolute `folder`. The executable must verify the local signed-in identity and provider entitlement, then authorize the requested scope. Exit zero only for an approved attempt. A nonzero result, timeout or missing executable denies the attempt. Keep the program outside project folders and under the machine owner’s control.

The runner reserves the attempt before requesting consent so the owner can pause or stop it during the prompt. The authorization request names the canonical folder. The runner rejects a changed directory identity before worktree setup. Resuming a paused attempt requires fresh consent.

## Lifecycle

The [service rename](../user-guide/update-and-uninstall.md#clean-installation-for-the-service-rename) requires fresh setup. Before installation, activation or upgrade, the node checks for the previous service registration, program and data markers. A conflict or inaccessible marker reports `install_blocked`. No prior data or credentials are imported. A current configuration must specify its local endpoint.

```mermaid
flowchart TD
  A[Read service status] --> D{Previous installation ruled out?}
  D -->|No| E[Block setup and preserve data]
  D -->|Yes| B{Current registration?}
  B -->|Yes| C[Connect to this installation]
  B -->|No| F[Recheck before installation]
  F -->|Clear| G[Install one node]
  F -->|Conflict| E
  E --> H[Stop previous service and verify backup]
  H --> I[Retire old registration and archive data]
  I --> A
```

| Event | Behaviour |
|---|---|
| Install | Registers a service with the system's service manager (launchd, systemd, a Windows service), for the signed-in user by default and for the machine when asked. Nothing listens on a network address until the user chooses it |
| Start | At login or boot. The supervisor starts managed services in dependency order and reports each one's health |
| Client opens or closes | No effect on the node |
| Stop | By the user (command line, tray, Processes), by the service manager, or on a fatal error. Running agents are paused at a checkpoint first, within a stated time limit |
| Crash | The service manager restarts the node; the supervisor adopts or cleans what it finds from the process records, as the control plane does today |
| Upgrade | A new binary is verified, the node drains (pauses runs at checkpoints), migrates the database forward, and starts. A failed start returns to the previous binary; a forward migration is never reversed automatically, so a migration that cannot be undone needs a backup first and says so |
| Remove | Stops and unregisters the service. Data is kept unless the user asks for it to be deleted |

### How it is installed (DIW-970)

`diwan install` copies the program into its own folder, apart from the data, writes the installation's configuration (`node.json`: the data folder and the API's address on 127.0.0.1), registers the service, starts it and waits until the node answers. `--bundle <folder>` copies archives (the pinned PostgreSQL build) into the data folder's cache, for a machine with no network.

If an installation in the current service namespace left a configuration, `diwan install` validates it before copying a binary or registering a service. An unreadable or invalid configuration stops the install and stays available for repair.

| | macOS | Linux | Windows |
|---|---|---|---|
| Service | A launchd agent of the user's session (`~/Library/LaunchAgents/local.diwan-node.plist`): started at login, started again only after a failure (`KeepAlive` `SuccessfulExit` false, so a stop holds), its process group left alone when it exits (`AbandonProcessGroup`) | A systemd user unit (`~/.config/systemd/user/diwan-node.service`), `Restart=on-failure`; lingering is turned on so it starts at boot with no one logged in; `KillMode=process`, so the unit's stop signals the node alone | A service of the service control manager, automatic start, restarted after a crash or a reported failure up to three times at five-second intervals, running as its own virtual account `NT SERVICE\diwan-node` |
| Program | `~/Library/Application Support/diwan-node/program` | `~/.local/share/diwan-node/program` | `%ProgramFiles%\diwan-node` |
| Data | `~/Library/Application Support/diwan-node/data`, owner-only | `~/.local/share/diwan-node/data`, owner-only | `%ProgramData%\diwan-node\data`, an access list of its own: SYSTEM, the administrators and the service's account |

**Folders it trusts:** the service runs programs from its program folder and from its data folder (PostgreSQL's programs are unpacked there), so whoever can write either could make the service run theirs. On Windows, `%ProgramData%\diwan-node` and its `data` folder are created already owned by the administrators with their protected access list, so no one can open them first; a folder that exists must be a plain folder (not a link or a junction) owned by SYSTEM, the administrators or the installing administrator, or `install` refuses it, because whoever owns a folder can change its access list. The program folder must pass the same check. On macOS and Linux both folders must be plain folders owned by the user and not writable by others. Commands that may have more rights than the service (`uninstall`, `upgrade`, `stop`, run by an administrator) never run a program found in the data folder: a PostgreSQL that outlived a crashed node is stopped by signalling the process the node recorded, once it is shown to still be the pinned postmaster on that data folder (on Windows a kill, which PostgreSQL recovers from at its next start).

**Stopping what a crashed node left:** PostgreSQL outlives a crash of the node by design, so `upgrade` and `uninstall` stop one that is still running. They never run a program from the data folder (a command run as an administrator must not run what the service's account could have planted there): they signal only the process the node recorded, after checking it is still that process and runs the pinned postmaster on this data folder. On Windows, where only a kill reaches another process, the signal goes through PostgreSQL's own signal pipe (`\\.\pipe\pgsignal_<pid>`, what `pg_ctl` uses), opened for identification only (its server, run by the service's account, cannot act with the administrator's rights) and only when that pipe's server is the process identified, so it does a fast shutdown and its children exit with it; the command turns on the administrator's `SeDebugPrivilege` for itself, without which it cannot identify a process the service's account runs. The offline bundle is copied into the data folder's cache through the data folder itself, so a link or junction placed at the cache cannot send the copy elsewhere. A stop waits until the service manager reports the service stopped, not stop-pending, before the program is replaced or the service started again.

**Scope (open decision 3, decided here):** the signed-in user on macOS and Linux, as proposed; on Windows the machine, because a Windows service cannot run as the signed-in user without keeping their password, and the service's own virtual account is the least it needs: never an administrator or SYSTEM (PostgreSQL refuses to run as an administrator anyway). Reading Windows service status requests only the service manager connection and service query rights. An isolated Windows installation uses a named pipe specific to its root. An installation for the whole machine on macOS and Linux is not built yet.

`KillMode=process` (Linux) and `AbandonProcessGroup` (macOS) keep a PostgreSQL started by the node running when the node crashes, so the restarted node adopts it ([supervisor](../../node/internal/supervisor/doc.go)); a stop asked for by the user or the service manager stops the node, which stops its services itself.

On a fresh node start, PostgreSQL can move to another loopback port if the chosen port is taken before it binds. The supervisor records the replacement on disk before using it. If the write fails, the previous record stays in place. In-process restarts keep the address the node has already given to the API and event listener.

`diwan upgrade <program>` runs the new program's `version`, stops the service, keeps the installed program as `diwan.previous`, puts the new one in place and starts it; the upgrade is done when the node answers with the new version. When it does not, the previous program is put back and started, and the command fails saying so. If the upgrade cannot move the installed program, it restarts the service if it was running and reports the failed move. Recovery continues within its own deadline if the upgrade was cancelled or timed out. The data is never touched; the database is migrated forward by the new program as it starts. `diwan uninstall` stops and unregisters the service and removes the program; `--purge` also removes the data. `status`, `start` and `stop` ask the service manager and the node's API.

On Windows, PostgreSQL setup runs in a dedicated job. If setup stops during initialization, the supervisor terminates any remaining members and checks that the job is empty before releasing it. This prevents a bootstrap process from keeping the unfinished folder open across a restart. The running database server has a separate lifetime.

On macOS, uninstall stops the node and asks launchd to remove the agent. A stopped agent can still own its label. The uninstaller keeps the property list, program and data until launchd confirms the label is absent. An error or timeout stops removal, including a requested purge. The [native lifecycle test](../../node/internal/supervisor/service/e2e/coverage-local.sh) reinstalls immediately and checks the original node identity.

**Not built yet:** the node verifies the signature of an upgrade's program (today it runs it); the release signs the macOS programs, and the node will check the signature before replacing itself.

## Reaching the node

- **On the same machine (DIW-973):** a Unix domain socket (macOS, Linux) or a Windows named pipe, in `node.json` as `local`, protected by the operating system's permissions (socket file mode 0600; named-pipe ACL without Everyone, with an optional `accessSid` for the installer when the service runs as `NT SERVICE\diwan-node`). `node/internal/local` listens and dials it; `diwan status` and install health checks use it by default. On Windows, overlapped I/O supports concurrent HTTP reads and writes. Closing the listener releases the pipe before a service restart. An optional `listen` of `127.0.0.1:<port>` is only written when install is given `--port`. The desktop shell dials this endpoint (DIW-975): the main process uses the socket for Connect RPC and the event stream, and publishes `http://127.0.0.1:<port>` for callers that cannot.
- **From other devices:** one HTTPS address. The user chooses how it is exposed; Tailscale is supported and not required ([14](../14-security-and-privacy.md)).
- **Runners:** connect outwards to the server role and authenticate with their key ([ADR-0015](../adr/0015-runner-identity-and-channel.md)).
- Every caller is authenticated and every method is checked by policy; being on the same machine grants nothing by itself.

### Run and machine operations

Both local and external nodes serve the same run and machine RPCs. [RunService](../../proto/app/runs/v1/runs.proto) lists runs, fetches a run and its event pages, and starts, pauses, resumes or stops a run. [RunnerService](../../proto/app/runners/v1/runners.proto) issues enrolment codes, registers machines, lists machines and provider accounts, and revokes machines.

A refused run command includes the recognised machine reason and its translation key. The RPC omits the original machine message, which can contain local paths.

The stores cover the whole installation. These RPCs require an unlocked owner or administrator session, except when registering a machine with its one-use enrolment code and public key. The node rate-limits registration attempts by address. Issuing a code and revoking a machine also require sign-in within the last ten minutes. The desktop uses the generated Connect client (DIW-976). Only the runner calls `EnrollRunner`.

## Command line

- Generated from the API schema: one command per method, with `--json` for scripts.
- A build check fails when a method has no command, or a command has no method.
- `diwan mcp` serves those methods as MCP tools on standard input and output (DIW-972). Each unary method is one tool, named as the command is. A method the caller may not use is left out. A call is the API call, so the method's access rule and policy gate apply. Streams are not tools.
- Browser, office and connector tools from [ADR-0019](../adr/0019-evidence-and-platform-automation.md) are included when the schema defines a method for each. It does not yet, so they are not offered.
- Offline commands read the process records and the service manager: status, start, stop, logs, a doctor report, and the process list of [Processes](system-processes.md).
- Its name comes from the brand configuration ([ADR-0022](../adr/0022-product-name-in-one-place.md)).

## Data and state

- The Go beta uses PostgreSQL. Target [presets](../diwan/setup.md) support SQLite personal authority and PostgreSQL for Pro and shared deployments. Use the [lifecycle engine](../diwan/lifecycle.md) for all transitions.
- Shared service sessions, runner connections and stream positions belong to PostgreSQL independently of the API process.
- Secrets are sealed as today ([14](../14-security-and-privacy.md)); the key file's handling is unchanged.

## Failure cases the node must handle

| Case | Expected |
|---|---|
| PostgreSQL authority stops | Report not ready. Restart only a managed instance. Preserve runner outboxes and reconnect to external services without controlling them. |
| The knowledge graph stops | Idle shutdown is healthy. Wake managed instances on authorized demand. Report unexpected failures and preserve operational work. |
| One of several API copies stops | Its runners reconnect to another copy; no command is lost or run twice |
| The disk fills | The node refuses new runs and says why, before a service fails |
| A second node is started on the same data | The data-folder lock refuses the start before it can create or change the node identity |

## Security

- The node runs as the user, never as an administrator, on a personal installation.
- The local socket's permissions are part of the test suite on each system.
- Upgrade packages are signed and verified before use.
- Nothing in this page weakens a rule in [14](../14-security-and-privacy.md) or [secure development](../engineering/secure-development.md).

## Open decisions

1. Use the [workflow comparison](../diwan/delivery.md) before adopting a runtime. Personal installs have no mandatory external workflow service.
2. Whether the event stream uses the schema's streaming method or stays on WebSocket: decided by DIW-950.
3. The service's default scope on Windows and Linux (user or machine): decided in DIW-970 (22 November 2026): the user on Linux (and macOS), the machine on Windows, as its own virtual account; see *How it is installed*.

For a macOS startup refusal involving the node authentication key, follow [Recover the macOS node authentication key](node-key-recovery.md).
