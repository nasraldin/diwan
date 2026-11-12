# HANDOFF — fix/sonar-issues-swf

## Done
- Cleared Sonar SWF bugs/vulns (prior commit) and the bulk of code smells in the working tree: await-in-loop (S9382), complexity (S3776), nested ternary (S3358), Readonly props (S6759), a11y roles (S6819), replaceAll (S7781), sorts (S2871), regex (S8786), governance/policy tests, etc.
- `AgentProcess.output()` is a pull iterator (no await-in-loop).
- Breached-password list is SHA-256 (S4790) from the first-pass commit.

## Verify (this branch)
- `pnpm format:check`, `check:governance`, `check:mermaid`: pass
- `turbo build lint typecheck`: pass (37/37)
- Tests: adapters 195, runner 145, i18n 10209, ui 66, policy 403, contracts 354, tokens 249: pass
- Server: 402–406/409 under load (timeouts); previously failing cases pass alone
- Desktop `src` unit (no e2e): 418/419 (1 flaky guarded IPC timing)
- Local Sonar uploads succeeded; CE sometimes failed when the tree changed mid-scan (line-count / chronology). Re-scan after push for the authoritative open count.

## Next
1. After push, run `sonar-scanner -Dsonar.projectKey=SWF` on a frozen tree; confirm CE SUCCESS and open-issue drop.
2. CI green + review; remove this `HANDOFF.md` before merge.
