#!/usr/bin/env bash
# Decides which ci.yml jobs a change needs (docs/16 §8). Run it in the checked-out repository.
#
#   ci-changes.sh <event> [<before-sha>]
#
# Prints `scope=affected|all`, `swift=true|false` and `files=<count>`, one per line.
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
      .github/workflows/ci.yml | .github/workflows/verify.yml | .github/workflows/build.yml | .github/workflows/e2e.yml | .github/workflows/security.yml | .github/scripts/ci-changes.sh | .github/scripts/ci-changes.test.sh)
        workflow_changed=true
        ;;
      packages/contracts/*)
        contracts_changed=true
        ;;
    esac
  done < "$list"
fi

scope=all
if [ "$event" = pull_request ] && [ "$known" = true ] && [ "$workflow_changed" = false ]; then
  scope=affected
fi
swift=true
if [ "$known" = true ] && [ "$workflow_changed" = false ] && [ "$contracts_changed" = false ]; then
  swift=false
fi

echo "scope=$scope"
echo "swift=$swift"
if [ "$known" = true ]; then echo "files=$files"; else echo "files=unknown"; fi
