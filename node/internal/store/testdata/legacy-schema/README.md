# Historical PostgreSQL schema

These are byte-for-byte copies of `apps/server/drizzle/0000_*.sql` through `0006_*.sql` at `be5cbdc` (PR #172). Treat them as read-only inputs. Never apply them to a deployed database or regenerate them from Go migrations.

`TestTheSchemaIsTheTypeScriptServers` applies these files to a disposable database and compares its PostgreSQL catalog with a separate database migrated by the Go node through 0006. Only the event trigger function's product name and the Go migration ledger are normalized.
