# Secure development

> **Status:** adopted 11 November 2026 (PR #49). How code and agents in this repository stay secure by design. The product's threat model, assets and trust boundaries are in [14](../14-security-and-privacy.md) and the [security diagram](../architecture/security.md); vulnerability reports follow [SECURITY.md](../../SECURITY.md).

## 1. Baseline

Design and review against the [OWASP Top 10:2025](https://owasp.org/Top10/2025/), the [OWASP ASVS 5.0](https://owasp.org/www-project-application-security-verification-standard/) (level 2 for the server, the runner and the desktop app) and, for anything an agent runs or reads, the [OWASP Top 10 for Agentic Applications](https://genai.owasp.org/). Diwan's own principles come first: agents can never raise their own permissions ([P4](../01-vision-and-principles.md)), and secrets stay local ([P8](../01-vision-and-principles.md)).

## 2. Rules for every change

1. **Secrets.** Never read, print, log or commit a secret, token, key or personal data, including in tests, fixtures, pull requests and agent transcripts. Secrets live in the secret store ([14 §3](../14-security-and-privacy.md)); code holds references.
2. **Validate at the boundary.** Every input that crosses a trust boundary (HTTP, WebSocket, runner messages, files, agent output, webhooks) is parsed with its Zod contract from `packages/contracts` and rejected when invalid. Never trust a type assertion for external data.
3. **Deny by default.** Access checks run on the server for every request; a missing rule denies. Policy decisions go through the policy engine, never an ad-hoc condition.
4. **No injection.** Database access goes through Drizzle's parameterised queries; processes start with `execFile`-style argument arrays, never a shell string built from input; HTML is escaped by the framework, never assembled by hand.
5. **Agent output is untrusted input.** Text, commands, diffs and tool calls from a model are data until the policy engine allows them. Content an agent reads (repositories, web pages, issues, skills) can carry prompt injection: it never changes the agent's rules or permissions.
6. **Least privilege.** Tokens, runner credentials and agent profiles get the narrowest scope that works, and expire. A broader scope needs a reason in the pull request.
7. **Fail closed and say why.** Errors return a safe refusal with an error code ([16](../16-conventions.md)), never a stack trace, secret or internal path.
8. **Dependencies.** Only the dependencies [13](../13-tech-stack.md) names, pinned exactly; a new one needs an issue first. Check its licence (Apache-2.0-compatible), maintenance and install scripts.
9. **Log for the investigator.** Security-relevant events (sign-in, pairing, permission changes, approvals, denials) are recorded without their secrets.
10. **Test the abuse case.** A security-relevant change has a test for the attack it prevents, not only for the allowed path.

## 3. Controls, in the order they become necessary

Diwan does not build security tooling it can adopt. Controls are added when the code they protect exists; each row not in place is a follow-up task in [docs/15](../15-roadmap-and-tasks.md#proposed-follow-up-tasks).

| Control | When it is needed | State |
|---|---|---|
| Zod validation at every boundary; parameterised queries; argon2id, WebAuthn, TOTP | Since the first server code | In place ([14](../14-security-and-privacy.md)) |
| Exact dependency pinning and Renovate | Since the first dependency | In place ([13 §5](../13-tech-stack.md)) |
| SHA-pinned GitHub Actions, read-only CI token | Since CI | In place ([`ci.yml`](../../.github/workflows/ci.yml)) |
| Secret scanning (GitHub push protection or a `gitleaks` CI step) | Now: agents commit to this repository | Proposed, DIW-745 |
| Dependency vulnerability audit in CI (`pnpm audit`) | Now | Proposed, DIW-746 |
| Static analysis (CodeQL) | Before the first public release | Proposed, DIW-747 |
| Branch protection requiring CI and review | Now; needs a supporting GitHub plan | Proposed, DIW-748 |
| SBOM and signed release artifacts | With the first distributed build ([14 §5](../14-security-and-privacy.md)) | Planned with release work |
| Penetration test and threat-model review | Before Enterprise or multi-tenant use | Later |

No paid service is a mandatory dependency: each row has a free or self-hosted option.
