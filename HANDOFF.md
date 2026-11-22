# HANDOFF — DIW-971

## Done

- `node/internal/cli`: schema-driven method commands, parity check, Connect JSON calls with protovalidate on `--json` output, offline `status`/`start`/`stop`/`logs`/`doctor`.
- `node/cmd/appnode` delegates offline and API commands to `cli`; packaging stays in main.
- Tests listed in the plan Outcome; docs/15, plan Outcome, CHANGELOG updated.

## Next

- Open / merge the PR once CI is green.
- DIW-972 (MCP) builds on this command set.
- Token keychain storage remains with DIW-855/856; local socket default is DIW-973.

## Decisions

- Method commands are `<service>.<method>` kebab-case from descriptors at runtime (no codegen file), so parity stays automatic when a method is added.
- `--json` is required for method commands so script output always validates.
- Offline commands are outside the method/command parity set (node-service.md).

## Open questions

- None for this task.
