# Agent-authored packages and widgets

[ADR-0047](../adr/0047-workspace.md) · [Installation flow](workspaces.md#install-a-style-from-an-agent) · [Runtime](ui-runtime.md)

## From a conversation to Saha

A user asks for **Saha / ساحة** in personal projects only, with projects above, agents on the left, conversation in the center and approvals and cost on the right. Give the designer the permitted catalogue, sanitized current manifest, viewport constraints and synthetic fixtures. Keep real prompts, projects, credentials and files out of the design context. Explain the difference between logical start/end and explicit physical sides in RTL.

Illustrative manifest for `saha.diwan-ui`. Numbers are relative weights. The host supplies all commands and protected controls.

```json
{
  "schema": 1,
  "id": "personal.saha",
  "displayName": {"en": "Saha", "ar": "ساحة"},
  "revision": 1,
  "scope": "user",
  "hostApi": 1,
  "navigation": "top-tabs",
  "root": {
    "kind": "split",
    "axis": "horizontal",
    "weights": [20, 55, 25],
    "children": [
      {"kind": "view", "id": "agents.directory"},
      {"kind": "tabs", "views": ["conversation.main", "review.diff", "run.terminal"]},
      {"kind": "stack", "views": ["approvals.queue", "cost.summary"]}
    ]
  },
  "tokens": {"density": "compact", "accent": "teal", "radius": "medium"},
  "fallback": "builtin.majlis"
}
```

Apply the personal project restriction in host preferences. A manifest cannot grant itself access. For “widen chat and replace cost with recent changes”, fork revision 1, show the structural and permission diff and validate revision 2 against its base. Retain the last good revision. An update cannot silently add a tool, data source or account.

## Package inventory

| Entry | Contract |
|---|---|
| `manifest.json` | Stable ID, owner, revision, schema, host API, dependencies and content digests |
| `layout.json` | Externalized root and responsive variants |
| `tokens.json` | Validated token overrides |
| `navigation.json` | Routes and launcher model |
| `shortcuts.json` | Nonreserved mappings |
| `widgets.json` | Required widget descriptors and versions |
| `locales/` | Bilingual names and translation keys |
| `assets/` | Bounded approved local resources |
| `previews/` | Synthetic screenshots with no personal data |
| `tests/` | Inert fixtures and expected outcomes |
| `permissions.json` | Requested capabilities only |
| `signature` | Publisher evidence required for distribution |

Normalize inline and file-based descriptions into one unambiguous definition. Reject competing roots, path escapes, links, duplicate entries, oversized expansion, remote resources, executable fields, unknown commands and reserved IDs. Check signatures and provenance according to origin. Bound bytes, nesting, node counts, weights, asset dimensions, focus paths and resource demand. Reject broken dependencies before staging. Do not embed secrets, user data or executable code. Export only the approved revision. Use the [extension trust path](extensions.md) for distribution, marketplace review, revocation and isolated execution.

```mermaid
flowchart TD
  A[Agent draft] --> B[Validate schema and policy]
  B --> C{Compatible and within budget?}
  C -->|No| D[Return actionable diagnostics]
  D --> A
  C -->|Yes| E[Compile and preview with fixtures]
  E --> F{Owner choice}
  F -->|Cancel| G[Discard private draft]
  F -->|Install| H[Register without selection]
  F -->|Install and use| I[Stage first frame]
  I --> J{Frame and revision valid?}
  J -->|Yes| K[Commit registration and selection]
  J -->|No| L[Keep previous catalogue and view]
```

Provide rename, request changes, update, duplicate, fork, export, import, share, disable, rollback and uninstall in the same library. Fork built-ins. Identical imports are idempotent. Distinguish conflicts by immutable ID, normalized label and base revision. Refresh every selector after commit. Personal styling delegation is narrow and revocable. Publishing and recipient installation require separate decisions. No commercial cap on installed styles.

## Widget contracts

| Domain | Examples |
|---|---|
| Projects | Tree, health and favorites |
| Agents | Directory, status and activity |
| Conversations | Chat, thread and message inspector |
| Tasks | Kanban, table and dependencies |
| Development | Editor, diff and terminal |
| Supervision | Mission control, approvals and decisions |
| Resources | CPU, RAM, GPU and runner capacity |
| Financial | Cost summary, budget and forecast |
| Knowledge | Graph, documents and search |
| Security | Alerts, permissions and audit |
| Operations | Logs, metrics and deployment status |
| Collaboration | Team activity, presence and mentions |

```json
{
  "id": "agents.activity",
  "version": 1,
  "category": "agents",
  "view": "activity-stream",
  "dataSources": ["agents.activity.summary"],
  "actions": ["agent.inspect"],
  "refresh": "event-driven",
  "lifecycle": "visible-only",
  "limits": {"visibleRows": 50, "bufferRows": 20}
}
```

Resolve data and actions against the authorized semantic catalogue. Declare typed inputs, state ownership, empty/loading/error/offline states, accessibility, localization, cleanup and resource ceilings. For cost versus successful tasks, first reconfigure an existing widget. Next compose a declarative chart and table from approved aggregates with explicit time window, denominator, missing charges and visibility. Only genuinely new logic enters a separately permissioned extension. Evaluate isolated WASM or a restricted process with CPU, memory, I/O and lifetime limits. No generated JavaScript, native library injection or general shell in the host. A renderer change has its own review and release cycle.
