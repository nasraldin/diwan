# DIW-977 historical behavior inventory

The [cutover register](../diwan/cutover.md) supersedes the implementation instructions below. These counts and paths describe the earlier snapshot. Use them only to trace test behavior.

This is the first increment of [the Go migration](../superpowers/plans/2026-11-21-go-node-migration.md#diw-977-retire-the-typescript-back-end). The reference is merged main at `be5cbdc` (PR #172). Run Vitest with its JSON reporter for each workspace before removing it. Count the assertions in each result file so table rows and shared contract cases count individually.

The intact baseline had 1,632 cases in 79 suites. Of those, 1,625 passed, six needed a live provider and one needed Windows. The macOS Go race run recorded 1,617 passing tests and subtests and skipped the Linux desktop keyring round trip. Go counts include parent tests and do not measure parity.

## What can retire

The private CLI and workflows entries were empty. Their four smoke tests checked only the entry and manifest. The Go CLI command inventory, Temporal import boundary and six Temporal conformance scenarios passed separately. No other workspace is cleared by this inventory.

- **Server.** Compare authentication, error keys, access checks, event cursors, rate limits and concurrent mutations through the Go API before removing the old HTTP tests. Keep the historical PostgreSQL catalog comparison independent of the Go migration files.
- **Runner.** The desktop still uses the transport for credential safety. Its shell test also starts the legacy daemon. Preserve the network checks and exercise the actual Go runner before dropping either path. Windows command shims still need native evidence.
- **Adapters.** Run the optional tests only with explicit provider authorization in an isolated scratch repository. Codex 0.167.0 passed all four TypeScript cases and all four Go `TestLiveCodex` cases with `APP_REAL_CODEX=1`. The Go isolation test requires a successful workspace control, an actual denied outside write and no marker from the command, hook or MCP server. The CLI needs its matching code-mode host. The two Claude live tests require a signed-in CLI. Retain the fixtures and both contract suites.
- **Policy.** Decision tests do not cover permission to change policy or localized explanations. Keep all 66 of those cases until equivalents pass.
- **Contracts.** Preserve runtime checks at the renderer, IPC and transport boundaries. The website reads `config/brand.json`. The contracts build copies it into the package for the strict TypeScript reader. Preserve that validation when replacing the package. The owner confirmed no external AppAPI consumers. Keep all 16 Swift AppAPI tests and their inputs until equivalent generated-client tests pass. The NodeAPI and NodeAPIClient health tests alone do not cover those cases.

## Reading the inventory

Each case appears once. Only the four retired cases are deleted. For the other rows, compare the inputs, observable results and failure behavior before removing any test.

| Classification | Cases | Evidence |
| --- | ---: | --- |
| vector | 292 | 199 policy catalog and condition cases, 21 Codex limit cases and 72 entity cases mapped to Go assertions. The entity checks cover registration, valid samples and omission of a named required field. |
| name | 405 | One passing Go test within the listed files matches the normalized title or a long title suffix. Review the assertions. |
| review | 833 | The listed suite owns the behavior or its replacement. A matching assertion has yet to be established. |
| gap | 91 | No direct replacement established for the policy or legacy OpenAPI behavior. |
| live | 6 | Four Codex cases passed separately. Two Claude cases remain open. |
| native | 1 | Awaiting Windows. |
| retire | 4 | Removed with the empty workspaces. |

Legacy paths omit `apps/` or `packages/`, `src/` and `.test.ts`. Go paths are relative to `node/internal/` except for `node/cmd/`. A trailing slash means the package, otherwise append `_test.go`.

| Legacy suite | Cases | Disposition | Go targets or open behavior |
| --- | ---: | --- | --- |
| `cli/index` | 2 | 2 retire | Private package metadata and empty entry only |
| `workflows/index` | 2 | 2 retire | Private package metadata and empty entry only |
| `server/auth/breached` | 2 | 2 name | `auth/primitives` |
| `server/auth/hook` | 26 | 26 review | `api/access`, `api/desktop_refusal`, `api/contract` |
| `server/auth/notify` | 3 | 3 review | `api/events`, `auth/people` |
| `server/auth/password` | 9 | 9 name | `auth/primitives` |
| `server/auth/recovery-codes` | 6 | 5 name, 1 review | `auth/factors_primitives` |
| `server/auth/secrets` | 7 | 6 name, 1 review | `auth/factors_primitives` |
| `server/auth/sessions` | 15 | 15 name | `auth/sessions`, `auth/signin` |
| `server/auth/setup-code` | 14 | 11 name, 3 review | `auth/primitives`, `api/routes` |
| `server/auth/sign-in` | 6 | 6 name | `auth/signin` |
| `server/auth/tokens` | 5 | 5 name | `auth/primitives` |
| `server/auth/totp` | 7 | 7 name | `auth/factors_primitives` |
| `server/config` | 42 | 42 review | `node/cmd/appnode/`, `api/server`, `api/guard` |
| `server/db/migrate` | 8 | 8 review | `store/migrate` |
| `server/embedded/run` | 15 | 15 review | `node/cmd/appnode/`, `api/assemble` |
| `server/events/log` | 10 | 9 name, 1 review | `events/log`, `events/notifier` |
| `server/http/contract` | 15 | 15 review | `api/contracthttp`, `api/desktop_refusal`, `api/server` |
| `server/http/errors` | 8 | 8 review | `api/contracthttp`, `api/server` |
| `server/http/origin` | 17 | 14 name, 3 review | `api/guard` |
| `server/logger` | 11 | 11 review | `node/cmd/appnode/`, `api/guard` |
| `server/routes/auth-races` | 14 | 14 review | `auth/security`, `auth/sessions`, `auth/people_factors`, `api/events` |
| `server/routes/auth` | 20 | 16 name, 4 review | `api/routes`, `api/factors`, `auth/signin` |
| `server/routes/challenge-limit` | 2 | 2 name | `api/factors` |
| `server/routes/devices` | 9 | 4 name, 5 review | `api/routes`, `auth/people` |
| `server/routes/events` | 17 | 8 name, 9 review | `api/events`, `api/contract_stream_close` |
| `server/routes/owner` | 15 | 7 name, 8 review | `api/routes`, `api/local_peer` |
| `server/routes/passkeys` | 24 | 16 name, 8 review | `api/factors`, `auth/passkeys`, `api/desktop_flow` |
| `server/routes/runners` | 30 | 22 name, 8 review | `api/runners`, `api/run_rpc`, `runner/channel/` |
| `server/routes/runs` | 19 | 19 review | `api/run_rpc`, `api/run_lifecycle`, `runs/store`, `api/contract` |
| `server/routes/totp` | 9 | 4 name, 5 review | `api/factors`, `auth/factors` |
| `server/routes/usage` | 7 | 6 name, 1 review | `api/usage`, `api/workspaces` |
| `server/routes/workspaces` | 6 | 6 name | `api/workspaces` |
| `server/runs/projection` | 12 | 7 name, 5 review | `runs/projection` |
| `server/server` | 1 | 1 review | `node/cmd/appnode/`, `api/server` |
| `server/usage/period` | 5 | 5 name | `usage/usage` |
| `server/usage/summary` | 9 | 9 name | `usage/usage` |
| `runner/claude-code` | 2 | 2 review | `runner/runmgr/`, `adapters/claudecode/`, `api/run_rpc` |
| `runner/cli` | 4 | 4 review | `node/cmd/appnode/`, `runner/e2e/cli`, `runner/scan/` |
| `runner/connection` | 2 | 2 name | `runner/connection/`, `runner/redact/` |
| `runner/git` | 28 | 23 name, 5 review | `runner/git/` |
| `runner/home` | 13 | 11 name, 2 review | `runner/home/` |
| `runner/index` | 2 | 2 review | `runner/` |
| `runner/keystore` | 4 | 3 name, 1 review | `runner/keystore/` |
| `runner/outbox` | 13 | 9 name, 4 review | `runner/outbox/` |
| `runner/reconnect.e2e` | 3 | 3 name | `runner/e2e/reconnect` |
| `runner/redact` | 2 | 2 name | `runner/redact/` |
| `runner/runs` | 57 | 12 name, 45 review | `runner/runmgr/` |
| `runner/scan` | 7 | 1 name, 1 native, 5 review | `runner/scan/` |
| `runner/transport` | 20 | 5 name, 15 review | `runner/transport/` |
| `adapters/claude-code/adapter` | 26 | 2 live, 20 name, 4 review | `adapters/claudecode/adapter` |
| `adapters/claude-code/contract` | 22 | 20 name, 2 review | `adapters/claudecode/contract` |
| `adapters/claude-code/lines` | 14 | 9 name, 5 review | `adapters/claudecode/lines` |
| `adapters/claude-code/session` | 14 | 10 name, 4 review | `adapters/claudecode/session` |
| `adapters/claude-code/translate` | 20 | 12 name, 8 review | `adapters/claudecode/translate` |
| `adapters/codex/adapter.real` | 4 | 4 live | `adapters/codex/` |
| `adapters/codex/adapter` | 19 | 15 name, 4 review | `adapters/codex/adapter` |
| `adapters/codex/contract` | 22 | 20 name, 2 review | `adapters/codex/contract` |
| `adapters/codex/events` | 10 | 10 name | `adapters/codex/events` |
| `adapters/codex/limits` | 21 | 21 vector | `adapters/codex/limits` |
| `adapters/codex/lines` | 5 | 4 name, 1 review | `adapters/codex/lines` |
| `adapters/codex/version` | 2 | 1 name, 1 review | `adapters/codex/version` |
| `adapters/contract/harness` | 8 | 8 review | `adapters/contract/`, `adapters/process/` |
| `adapters/index` | 2 | 2 review | `adapters/` |
| `adapters/process` | 22 | 12 name, 10 review | `adapters/process/` |
| `policy/change` | 30 | 30 gap | Policy change authorization |
| `policy/conditions` | 24 | 24 vector | `policy/conditions`, `policy/decide` |
| `policy/decide` | 318 | 143 review, 175 vector | `policy/decide`, `policy/enforce`, `policy/validate_rules` |
| `policy/explain` | 36 | 36 gap | Localized decision explanations |
| `policy/index` | 2 | 2 review | `policy/` |
| `contracts/api` | 61 | 61 review | `api/schema`, `api/contracthttp`, `api/desktop_refusal` |
| `contracts/catalogs` | 45 | 45 review | `policy/decide`, `schema/schema` |
| `contracts/entities` | 176 | 104 review, 72 vector | `schema/schema` |
| `contracts/events` | 33 | 33 review | `schema/schema`, `adapters/adapter` |
| `contracts/openapi` | 25 | 25 gap | OpenAPI 3.1 and Swift AppAPI compatibility |
| `contracts/policy-context` | 29 | 29 review | `policy/decide`, `policy/validate_rules` |
| `contracts/proto-parity` | 1 | 1 review | `schema/schema` |
| `contracts/review-fixes` | 48 | 48 review | `schema/schema`, `api/schema`, `api/desktop_refusal` |
| `contracts/usage` | 7 | 7 review | `usage/usage`, `api/usage` |
