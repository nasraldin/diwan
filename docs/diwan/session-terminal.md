# Terminal engine and interactive agents

[Sessions](sessions.md) · [Trust boundaries](security.md) · [Recovery](session-recovery.md) · [Control exercise](visuals/README.md#try-the-session-examples)

## Execution console and interactive terminal

The [beta renderer](../../apps/desktop/src/renderer/terminal-view.tsx) disables stdin. Preserve a read-only execution console for logs. The interactive path requires a distinct authorized attachment to a runner-owned process.

| Workload | Host interface |
|---|---|
| Build | Bounded stdout and stderr pipes |
| Automated tests | Structured process events and artifacts |
| API agent | Provider stream |
| Interactive CLI or user shell | PTY on explicit demand |
| Log viewer | Read-only projection |

```mermaid
flowchart TB
    Desktop["GPUI"] --> Gate["Terminal gateway"]
    Web["xterm.js"] --> Gate
    Mobile["Mobile"] --> Gate
    Gate --> Access["Authorize attachment"]
    Access --> Host["Runner terminal host"]
    Host --> Adapter["PTY adapter"]
    Adapter --> Unix["Unix PTY"]
    Adapter --> Windows["Windows ConPTY"]
    Host --> Screen["Screen and scrollback"]
    Host --> Journal["Permitted output journal"]
```

Use Rust with a renderer-neutral terminal model. Qualify `alacritty_terminal` for emulation and `portable-pty` for transport against Unix PTYs and [Windows ConPTY](https://learn.microsoft.com/en-us/windows/console/creating-a-pseudoconsole-session). Test GPUI desktop, xterm.js web and mobile adapters with the same fixtures. Keep tmux optional. One authoritative parser owns terminal responses. Suppress viewer-generated input and duplicate replies. Restore a consistent screen including dimensions, alternate buffer, modes, styles, cursor and sequence before applying later deltas. Negotiate compatible snapshots or a safe text fallback. Replaying lines alone cannot reproduce Vim.

Support tabs, horizontal and vertical splits, multiple windows and displays, full screen, detach and reattach, policy-scoped command history, search, trusted file navigation, working directory, exit status and optional shell integration. Label unavailable command boundaries honestly. Test Vim, Nano, alternate screens, resizing, interrupted UTF-8, emoji, wide cells, true color, optional ligatures, GPU rendering and accessible text. Keep the cell grid LTR within an Arabic shell and isolate mixed-direction labels.

## Sharing and single-writer control

![One fenced writer and independent viewers](visuals/ses-control.svg)

| Sharing level | Exposure |
|---|---|
| Private | Owner within current policy |
| Status Only | Progress without output |
| Sanitized View | Reviewed filtered projection |
| Read Only | Authorized live screen |
| Assisted | Request specific help or commands |
| Controlled | Temporary constrained control |
| Delegated | Bounded execution under an explicit grant |

Evaluate each permission separately. A level never implies cumulative rights. Sharing an agent grants no access to personal terminals or prior conversations.

| Permission | Enforcement |
|---|---|
| Observe | Verify live visibility before each delivery. |
| Read History | Restrict retained ranges independently. |
| Request Control | Queue a request without enabling input. |
| Take Control | Require explicit grant and runner acknowledgment. |
| Send Input | Verify controller, lease epoch, expiry and input sequence. |
| Resize | Only the current controller changes PTY dimensions. Scale other views. |
| Interrupt | Authorize the specific process signal. |
| Terminate | Confirm the current target and capture outcome. |
| Restart | Create a new attempt after reconciliation. |
| Share | Check audience, expiry and revocation. |
| Record | Require separate policy and consent. |
| Export | Recheck scope and sanitize before release. |
| Recover | Validate checkpoint and destination. |
| Migrate | Fence old execution and approve placement. |

Serialize grants through one durable authority. Bind the short-lived writer lease to tenant, project, session, attempt, device, principal and increasing epoch. Pause input, reject queued old writes and wait for the runner to acknowledge the fence before enabling the new writer. Deduplicate input sequence within the current epoch. Reject stale input, resize and signals at the runner. On disconnect or expiry suspend control and reacquire explicitly. Never replay keystrokes or guess whether a broken write completed. After a partition or restart, hold takeover until exclusion is proven. A PTY input receipt alone cannot prove a command succeeded.

Protect credentials through trusted entry. Do not record keystrokes by default. Suppress sensitive echo and output capture during protected entry. Treat terminal output, title changes, links and file paths as untrusted. Restrict escape sequences and automatic clipboard operations, verify file scope and require explicit external navigation. Follow [xterm.js security guidance](https://xtermjs.org/docs/guides/security/). Redact before storage or sharing and withhold uncertain content. Isolate filesystem and network per session. Audit grants, interventions, revocation and emergency stop without secrets. Enforce local veto and revocable device rights.

## Interactive execution adapters

Prefer structured events when supported. Native API consumes model events. Structured Agent Protocol maps typed requests and receipts. Interactive CLI uses a PTY for tools such as Claude Code or Codex when needed. External Session Adapter attaches only where the provider permits. Declare observation, interrupt, resume, structured input, checkpoint and transfer capabilities before routing. Advertise unknown or unsupported states explicitly.

```mermaid
stateDiagram-v2
    [*] --> Created
    Created --> Connecting
    Connecting --> Running
    Running --> Waiting
    Running --> Disconnected
    Waiting --> Resolving
    Resolving --> Running
    Resolving --> Escalated
    Disconnected --> Recovering
    Recovering --> Running
    Recovering --> Escalated
    Running --> Completed
    Running --> Failed
    Running --> Cancelled
    Waiting --> Cancelled
```

Normalize Running, Thinking and Streaming only from observable activity. Track Waiting for Input, Approval, Credentials, Resources, Network, External Service or Another Agent with reason, deadline, responsible party and wake condition. Rate Limited honors retry timing. Context Exhausted triggers bounded context rebuild. Suspected Hang requires evidence from progress, heartbeat, expected duration and resource activity. Silence alone is inconclusive. Distinguish Disconnected from Failed. Recovering must prove progress. Record Completed, Failed or Cancelled outcomes durably.

For Ahmed’s blocked agent, verify a structured request ID, exact action digest, environment, current delegation, local veto, risk, cost and expiry. Resolve within existing authority or choose a permitted alternative. Otherwise request human help or transfer eligible work while independent tasks continue. Screen text may suggest a blocker but can never authorize a response. Never synthesize Yes from a terminal prompt. Revalidate after any command or target change.
