# DIW-972 — MCP server generated from the schema

Branch: `feat/DIW-972-mcp`. Pull request: https://github.com/nasraldin/diwan/pull/129. Do not merge while this file is present.

## Done

- `node/internal/mcp` builds one tool per unary schema method from the same descriptors as the command line. Streams are not tools.
- Listing uses the method's access rule (`api.AccessOf`, `auth.Decide`). A call the caller may not make is refused before any request. An allowed call is the API call, so the access rule and the policy gate apply.
- A gated method is not listed unless the server has an authorisation `policy.Allowed` accepts. The call still goes through the API.
- `appnode mcp` serves newline-delimited JSON-RPC on standard input and output. With no `--addr`, it uses the installation's local endpoint.
- When a token is set and no session is injected, listing classifies it with `device.list-devices` (a read) and `auth.add-passkey` sent as `{}`, which schema validation rejects before a passkey can be added.

## Not done

- ADR-0019's browser, office and connector capabilities are not tools. The schema has no method for them, and the requests are not specified. Reserved command names, used only when a unary method of that name exists: `browser.playwright`, `browser.ego-lite`, `office.libre-office`, `connector.read-only`, `connector.external-managed`, `connector.collaborative`, `connector.platform-managed`, `connector.migrated`. Nothing is registered in their place.
- This worktree has no `node_modules` and no Swift proto plugins, and package installs are blocked until JFrog routing is set up, so `pnpm proto` cannot regenerate the schema here.
- `appnode serve` still registers only the public system service. Against that process a token cannot be classified, so only public tools are listed. Calls still send the token.
- The architecture page still marks every element planned. That sentence covers the whole migration and was already stale; this change updates the node-service command-line section instead.

## Evidence

`go test -race -count=1 ./internal/mcp/ ./cmd/appnode/ ./internal/cli/` passed. golangci-lint 2.15.0 reported no issues on those packages and `./internal/api/`. `go test -race -count=1 -run 'TestAGated|TestRequireAuthorisation' ./internal/api/` passed.

Acceptance tests: `TestEachExposedToolMapsToOneMethod`, `TestAToolPassesPolicyAsItsMethodDoes`, `TestAToolForAMethodTheCallerMayNotUseIsNotListed`, `TestTheAutomationToolsOfADR0019ArePresent` (logs the eight names absent from the schema).

## Next

- Pull request: https://github.com/nasraldin/diwan/pull/129. Do not merge.
- `pnpm verify` was not run: this worktree has no installed JavaScript dependencies.
- SonarQube: say in the pull request whether `SONAR_PROJECT_KEY` is set. It was not checked from this session.
- Leave this file until the final commit before merge.
