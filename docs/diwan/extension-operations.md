# Extension operations

[ADR-0041](../adr/0041-extensions.md) · Target across supported clients · [Offline lab](visuals/README.md#try-the-extension-examples)

![Permission preview](visuals/ext-permissions.svg)

| ID | Feature | Operator experience and acceptance |
|---|---|---|
| EXT-X1 | AI Extension Builder | Describe a Marsad widget, inspect reuse and test evidence, refuse self-approval and publishing. Follow [builder](skills.md) |
| EXT-X2 | Universal Tool Discovery | Search native, plugin and MCP metadata by task. Show why a visible tool fits. Keep excluded projects out of names, counts and context |
| EXT-X3 | Extension Permission Inspector | Compare requested, granted and effective rights by source, destination and expiry. Revoke retry and verify the next call fails |
| EXT-X4 | Extension Performance Center | Compare startup, CPU, memory, context tokens, call p95, errors and idle residency. Attribute shared cost once. Verify release after disable |
| EXT-X5 | Extension Playground | Test a pinned digest with fixtures and fault injection in a disposable environment under a test-only grant. Verify no live credentials or writes |
| EXT-X6 | Extension Time Machine | Compare versions, manifests, permissions, migration and evidence. Restore compatible state after drain. Block revoked digests |
| EXT-X7 | Dependency Visualizer | Expand direct and transitive edges, conflicts and reverse impact. Block removal of a required runtime while in use |
| EXT-X8 | Portable Extension Packs | Export locked dependencies, signatures, allowed configuration and licenses. Import offline on a second OS with fresh approvals. Exclude secrets, grants and private history |
| EXT-X9 | Extension Health Doctor | Distinguish unavailable runtime, revoked scope, schema drift, auth expiry and resource pressure. Suggest bounded repair, verify recovery or quarantine without approval bypass |
| EXT-X10 | Skill Learning & Promotion | Convert recurring verified work to a sanitized candidate. Require tests, independent review and receiving owner approval. Verify access after author departure |

In Majlis, show impact, evidence, next action and owner. A blocked retry can coexist with active diagnosis. Marsad shows aggregate trends. All styles use the same policy and audit IDs. A widget cannot gain rights by changing its placement. Localize states in Arabic and English with keyboard navigation, bidirectional names and non-color status text.

## CLI contract

The beta exposes `diwan mcp`. The following command families are proposed interfaces. They are not installed aliases. Use the canonical publisher-qualified ID when a short name is ambiguous.

| Prefix | Planned subcommands |
|---|---|
| `diwan extensions` | `list`, `search gitlab`, `inspect`, `install`, `enable`, `disable`, `update`, `rollback`, `uninstall` |
| `diwan extensions` | `create`, `validate`, `build`, `test`, `benchmark`, `package`, `sign`, `publish` |
| `diwan skills` | `list`, `create`, `import`, `inspect`, `validate`, `test`, `assign`, `export` |
| `diwan mcp` | `serve` |
| `diwan mcp servers` | `list`, `add`, `inspect`, `start`, `stop`, `test` |
| `diwan mcp tools` | `list`, `inspect` |
| `diwan tools` | `list`, `search`, `inspect`, `explain`, `invoke`, `permissions`, `history` |

Example sequence for `diwan extensions inspect org.example.pipeline-monitor` — show provenance, dependencies, permissions and resource cost. Install the reviewed digest, enable in Posta, compare health, then disable and verify release. Keep inspection side-effect free. Validate credentials by reference. Surface a pending approval ID to unattended callers, never interpret lack of input as consent. Return structured failure reasons and redacted correlation IDs consistently across CLI, SDK and UI.
