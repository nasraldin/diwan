#!/usr/bin/env bash
# Decides which CI jobs a change needs (docs/16 §8). Run it in the checked-out repository.
#
#   ci-changes.sh <event> [<before-sha>]
#
# Prints `scope=affected|all`, `swift=true|false`, `go=true|false`, `schema=true|false`,
# `desktop=true|false`, `code=true|false`, `security_config=true|false`, `tokens=true|false`,
# and `files=<count>`.
# A pull request checks out GitHub's merge commit: its first parent is the base it merges into,
# so HEAD^1..HEAD is exactly the change. A push compares with the commit it replaced when that
# is the parent. Anything else counts as unknown, and unknown runs everything.
set -euo pipefail

event=${1:?usage: ci-changes.sh <event> [<before-sha>]}
before=${2-}

parents=$(git rev-list --parents -n 1 HEAD | wc -w)
first_parent=$(git rev-parse -q --verify 'HEAD^1' || true)
known=false
if [ "$event" = pull_request ] && [ "$parents" -eq 3 ]; then
  known=true
elif [ "$event" = push ] && [ -n "$first_parent" ] && [ "$first_parent" = "$before" ]; then
  known=true
fi

workflow_changed=false
contracts_changed=false
go_changed=false
schema_changed=false
desktop_changed=false
code_changed=false
security_config_changed=false
tokens_changed=false
files=0

if [ "$known" = true ]; then
  list=$(mktemp)
  trap 'rm -f "$list"' EXIT
  # -z: names exactly as stored, never quoted or escaped (non-ASCII, spaces, newlines).
  # --no-renames: a move lists both paths, so a file moved out of contracts counts.
  git diff -z --no-renames --name-only 'HEAD^1' HEAD > "$list"
  while IFS= read -r -d '' path; do
    files=$((files + 1))
    case "$path" in
      .github/workflows/ci.yml | .github/workflows/verify.yml | .github/workflows/build.yml | .github/scripts/ci-changes.sh | .github/scripts/ci-changes.test.sh)
        workflow_changed=true
        ;;
    esac
    case "$path" in
      packages/contracts/*)
        contracts_changed=true
        ;;
    esac
    case "$path" in
      node/* | .go-version | scripts/go/* | scripts/e2e/* | scripts/release/* | scripts/user-guide/* | scripts/proto/* | proto/* | spikes/* | packages/api-client/testdata/proto-parity.json)
        go_changed=true
        ;;
    esac
    case "$path" in
      proto/* | packages/api-client/* | scripts/proto/* | packages/contracts/openapi.json | packages/contracts/swift/*)
        schema_changed=true
        ;;
    esac
    case "$path" in
      packages/tokens/*)
        tokens_changed=true
        ;;
    esac
    case "$path" in
      config/brand.json | apps/desktop/* | apps/runner/* | packages/ui/* | packages/tokens/* | packages/i18n/* | packages/contracts/* | packages/api-client/* | packages/policy/* | packages/adapters/* | node/* | .go-version | .nvmrc | pnpm-lock.yaml | pnpm-workspace.yaml | package.json | turbo.json | tsconfig.base.json)
        desktop_changed=true
        ;;
    esac
    case "$path" in
      .github/* | .gitleaks.toml | osv-scanner.toml | config/license-allowlist.txt | config/semgrep/* | deploy/server/Dockerfile)
        security_config_changed=true
        ;;
    esac
    case "$path" in
      *.md | docs/* | .github/* | LICENSE* | .prettierignore | .prettierrc.json)
        ;;
      *)
        code_changed=true
        ;;
    esac
  done < "$list"
fi

scope=all
if [ "$event" = pull_request ] && [ "$known" = true ] && [ "$workflow_changed" = false ]; then
  scope=affected
fi

if [ "$known" = false ] || [ "$workflow_changed" = true ] || [ "$event" = push ]; then
  swift=true
  go=true
  schema=true
  desktop=true
  code=true
  security_config=true
  tokens=true
  if [ "$known" = true ] && [ "$workflow_changed" = false ] && [ "$contracts_changed" = false ]; then
    swift=false
  fi
  if [ "$known" = true ] && [ "$workflow_changed" = false ] && [ "$tokens_changed" = false ]; then
    tokens=false
  fi
else
  swift=$contracts_changed
  go=$go_changed
  schema=$schema_changed
  desktop=$desktop_changed
  code=$code_changed
  security_config=$security_config_changed
  tokens=$tokens_changed
fi

echo "scope=$scope"
echo "swift=$swift"
echo "go=$go"
echo "schema=$schema"
echo "desktop=$desktop"
echo "code=$code"
echo "security_config=$security_config"
echo "tokens=$tokens"
if [ "$known" = true ]; then echo "files=$files"; else echo "files=unknown"; fi
