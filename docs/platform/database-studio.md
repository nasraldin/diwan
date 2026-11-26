# Database Studio

**Status:** approved target requirements; not implemented. Community scope. This specification does not claim runtime support.

**Scope diagram:** [platform feature scope](../architecture/platform-features.md#files-documents-and-database-studio). Tasks and their components: [traceability](../architecture/traceability.md#platform-plan-tasks).

## Discovery and permission

Import can inspect code, ORM definitions, migrations, deployment manifests and explicitly supplied configuration before any database is running. Discovery is read-only and must not execute repository scripts. Parse secrets locally into secure references before sending reports to a model or index. Resolve connection network context; localhost in a container is not necessarily the host.

Present discovered candidates with environment-unconfirmed status. Register authorised connections after validation. Schema introspection, row browsing, queries, writes and migrations are separate scopes. Reach private databases through an eligible authorised node/tunnel, not a newly public database port. A saved connection does not grant every agent access.

## Workspace and providers

Start with PostgreSQL and read-only/snapshot SQLite inspection. SQLite here is a user's project database, not Moca Studio's operational store. Stage MySQL/MariaDB, MongoDB and Redis through driver conformance; additional SQL/analytical/graph/search providers follow demand. Different engines declare different query/introspection/write capabilities.

Provide navigator, virtualised/paginated grids, Monaco query editor, cancellation/timeouts, schema/index inspection, query history and ER diagrams. Declare foreign keys separately from inferred document references. Apply database-level read-only roles/session restrictions plus resource limits; a SELECT prefix is not sufficient safety. Mask or omit data the task/model does not need.

Maintain declared, observed and historical schema snapshots. Compare named revisions/environments, link drift to source migrations and generate reviewable plans with destructive/compatibility notes. Production migration is a separate protected operation and has no universal rollback guarantee.

Acceptance: offline import retains inferred schema; authorised live schema registers in Studio; query cancellation/limits and write refusal work; secrets never reach prompts/logs; schema mismatch links both snapshots and migration evidence. Tasks: DIW-724/725/727.
