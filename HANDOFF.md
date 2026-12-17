# DIW-977 — incremental TypeScript retirement

Based on main at be5cbdc. The owner approved incremental retirement after #172 merged. DIW-964 and DIW-976 meet the migration plan's acceptance cases. DIW-966, 967 and 974 were already Done.

Next, map tests to replacements, record gaps separately and retire only independent workspaces. The Go race run and legacy suite inventory are in progress. Native Windows and opt-in provider evidence remain open for the adapter retirement. Keep the old adapters, policy engine, runtime contracts, runner and server as references while gaps remain.
