# Scenarios

> How the built containers work together, step by step. Sources: the code paths named in each heading, [03 §2.4](../03-architecture.md#24-runner-appsrunner), [17](../17-first-run-and-project-lifecycle.md). The planned end-to-end task flow (dispatcher, review, QA, approval, merge) is [03 §3.1](../03-architecture.md#31-task-execution).

## 1. First run on one Mac (built)

`apps/desktop/src/control-plane`, `apps/server/src/routes/owner.ts`, `routes/auth.ts`

```mermaid
sequenceDiagram
  actor Owner
  participant App as Desktop app
  participant CP as Control plane
  participant API as API server
  participant DB as PostgreSQL
  App->>CP: start (A2 "This Mac")
  CP->>CP: take the data folder lock
  CP->>DB: start embedded PostgreSQL
  CP->>CP: start Temporal dev server
  CP->>API: start child process, send secret key over IPC
  API->>DB: apply migrations
  API-->>CP: ready
  Owner->>App: name, email, password (B1)
  App->>API: create owner (loopback: no setup code needed)
  API->>DB: owner, device, session
  API-->>App: session tokens
  Owner->>App: passkey or Touch ID, recovery codes, workspace (B1b–B3)
```

## 2. Enrolling a machine (built)

`routes/runners.ts`, `apps/runner/src/identity.ts`, `connection.ts`, ADR-0015

```mermaid
sequenceDiagram
  actor Owner
  participant App as Desktop app
  participant API as API server
  participant R as diwan-runner
  participant KC as Keychain
  Owner->>App: add this machine
  App->>API: create enrollment token
  API-->>App: dwe_… token (short-lived, single use)
  Owner->>R: diwan-runner enroll --server URL --token dwe_…
  R->>KC: create and keep Ed25519 private key
  R->>API: register public key with the token
  API-->>R: runner id
  R->>API: connect (WebSocket)
  API-->>R: challenge (nonce)
  R->>API: auth (signature over the nonce)
  API-->>R: welcome
  R->>API: hello (capabilities, tool scan, active runs)
```

## 3. Starting a run on a local folder (built)

`routes/runs.ts` (`startRun`), `runners/hub.ts`, `apps/runner/src/runs.ts`, `outbox.ts`, `runs/projection.ts`

```mermaid
sequenceDiagram
  actor Owner
  participant App as Desktop app
  participant API as API server
  participant Hub as RunnerHub
  participant R as Runner
  participant A as Agent CLI
  Owner->>App: folder, prompt, agent
  App->>API: POST start run
  API->>API: create run (starting), publish run.updated
  API->>Hub: startRun(runner, spec)
  Hub->>R: run.start
  R->>R: check Git, capacity, read secrets, make worktree
  R-->>Hub: command.result ok
  API-->>App: 201 run
  R->>A: spawn in the worktree
  loop while the agent works
    A-->>R: output
    R->>R: event, redact, append to outbox (fsync)
    R->>Hub: run.events batch
    Hub->>API: EventLog.append + applyRunEvent
    Hub-->>R: run.ack
    API-->>App: run.updated over the event stream
  end
  A-->>R: exit
  R->>R: checkpoint commit, check HANDOFF.md
  R->>Hub: checkpoint, finished
```

If the machine refuses the run or cannot be reached, the run is `failed` at once and the owner sees the reason.

## 4. Pause and resume (built)

`pauseRun` and `resumeRun` in `routes/runs.ts`

```mermaid
sequenceDiagram
  actor Owner
  participant API as API server
  participant R as Runner
  Owner->>API: pause
  API->>R: run.pause
  R->>R: stop the agent, checkpoint
  R->>API: paused (requested), machine done
  Owner->>API: resume
  API->>API: refuse unless the machine is done and not removed
  API->>API: new run (handoffFrom = old), old run handed_off
  API->>R: run.start (continues from the checkpoint)
  Note over API,R: if the new run cannot be sent, the old run goes back to how it was
```

## 5. A machine comes back without the run (built)

`runs/reconcile.ts`

```mermaid
sequenceDiagram
  participant R as Runner
  participant API as API server
  R->>API: hello (active runs: none)
  API->>API: runs the server thinks are active there become paused (machine_lost)
  Note over API: the owner can resume them. A removed machine's runs become paused (machine_revoked) and can only be stopped
```

## 6. An agent asks a question (partial)

```mermaid
sequenceDiagram
  participant A as Agent CLI
  participant R as Runner
  participant API as API server
  actor Owner
  A-->>R: question
  R->>API: question event
  API-->>Owner: run is waiting (Needs you)
  Owner--xAPI: answer: no route yet (DIW-216)
  Note over API,R: RunnerHub.sendToRun and run.send exist, the API route and UI do not
```
