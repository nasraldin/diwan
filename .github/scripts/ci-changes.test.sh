#!/usr/bin/env bash
# Regression tests for ci-changes.sh, in throwaway git repositories. ci.yml runs it in the
# changes job; run it locally with `bash .github/scripts/ci-changes.test.sh`.
set -euo pipefail

script=$(cd "$(dirname "$0")" && pwd)/ci-changes.sh
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export GIT_AUTHOR_NAME=ci GIT_AUTHOR_EMAIL=ci@example.invalid
export GIT_COMMITTER_NAME=ci GIT_COMMITTER_EMAIL=ci@example.invalid
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
failures=0
n=0

# A repository with a base commit; prints its path.
new_repo() {
  local repo
  repo=$(mktemp -d "$work/repo.XXXXXX")
  git -C "$repo" init -q -b main
  mkdir -p "$repo/packages/contracts/swift" "$repo/docs" "$repo/.github/workflows" "$repo/packages/ui"
  echo base > "$repo/packages/contracts/swift/Client.swift"
  echo base > "$repo/docs/a.md"
  echo base > "$repo/.github/workflows/ci.yml"
  echo base > "$repo/packages/ui/index.ts"
  git -C "$repo" add -A
  git -C "$repo" commit -q -m base
  echo "$repo"
}

# Turns the PR commit at HEAD into GitHub's merge commit: main moves on, then merges the PR.
as_pull_request() {
  local repo=$1 pr
  pr=$(git -C "$repo" rev-parse HEAD)
  git -C "$repo" checkout -q -B base 'HEAD^1'
  echo "main moved on" > "$repo/unrelated.txt"
  git -C "$repo" add -A
  git -C "$repo" commit -q -m "main moves on"
  git -C "$repo" merge -q --no-ff --no-edit "$pr"
}

expect() {
  local name=$1 repo=$2 event=$3 before=$4 want=$5 got
  n=$((n + 1))
  got=$(cd "$repo" && "$script" "$event" "$before" | grep -E '^(scope|swift)=' | tr '\n' ' ' | sed 's/ $//')
  if [ "$got" = "$want" ]; then
    echo "ok $n - $name"
  else
    echo "not ok $n - $name: want '$want', got '$got'"
    failures=$((failures + 1))
  fi
}

pr_case() {
  local name=$1 want=$2 repo
  shift 2
  repo=$(new_repo)
  (cd "$repo" && eval "$*" && git add -A && git commit -q -m pr)
  as_pull_request "$repo"
  expect "$name" "$repo" pull_request "" "$want"
}

pr_case "docs only" "scope=affected swift=false" 'echo x >> docs/a.md'
pr_case "one package" "scope=affected swift=false" 'echo x >> packages/ui/index.ts'
pr_case "contracts file" "scope=affected swift=true" 'echo x >> packages/contracts/swift/Client.swift'
pr_case "non-ASCII name under contracts" "scope=affected swift=true" \
  'echo x > "packages/contracts/swift/عربي.swift"'
pr_case "space in a name under contracts" "scope=affected swift=true" \
  'echo x > "packages/contracts/swift/two words.swift"'
pr_case "newline in a name under contracts" "scope=affected swift=true" \
  'echo x > "packages/contracts/swift/line'$'\n''break.swift"'
# Read line by line, this path would look like packages/contracts/fake.md.
pr_case "newline cannot fake a contracts path" "scope=affected swift=false" \
  'mkdir -p "docs/x'$'\n''packages/contracts" && echo x > "docs/x'$'\n''packages/contracts/fake.md"'
pr_case "file moved out of contracts" "scope=affected swift=true" \
  'git mv packages/contracts/swift/Client.swift docs/Client.swift'
pr_case "file moved into contracts" "scope=affected swift=true" \
  'git mv docs/a.md packages/contracts/a.md'
pr_case "ci.yml changed" "scope=all swift=true" 'echo x >> .github/workflows/ci.yml'
pr_case "change detector changed" "scope=all swift=true" \
  'mkdir -p .github/scripts && echo x > .github/scripts/ci-changes.sh'
# Changes to the verification chain must exercise the full matrix.
pr_case "build workflow changed" "scope=all swift=true" 'echo x >> .github/workflows/build.yml'
job_pr_case() {
  local name=$1 want=$2 repo got
  shift 2
  repo=$(new_repo)
  (cd "$repo" && eval "$*" && git add -A && git commit -q -m pr)
  as_pull_request "$repo"
  n=$((n + 1))
  got=$(cd "$repo" && "$script" pull_request "" | grep "^${want%%=*}=")
  if [ "$got" = "$want" ]; then
    echo "ok $n - $name"
  else
    echo "not ok $n - $name: want '$want', got '$got'"
    failures=$((failures + 1))
  fi
}
job_pr_case "deploy scripts run workspace checks" "desktop=true" 'mkdir deploy && echo x > deploy/docker-compose.yaml'
job_pr_case "tool changes run the tool tests" "go=true" 'mkdir -p scripts/release && echo x > scripts/release/version.mjs'
job_pr_case "security workflow runs all checks" "schema=true" 'echo x >> .github/workflows/security.yml'
job_pr_case "verify workflow runs all checks" "go=true" 'echo x >> .github/workflows/verify.yml'
job_pr_case "build workflow runs the desktop build" "desktop=true" 'echo x >> .github/workflows/build.yml'
job_pr_case "docs only leaves the desktop build off" "desktop=false" 'echo x >> docs/a.md'

job_pr_case "shared brand reaches the desktop" "desktop=true" 'mkdir config && echo {} > config/brand.json'
job_pr_case "shared samples reach Go schema tests" "go=true" \
  'mkdir -p packages/api-client/testdata && echo {} > packages/api-client/testdata/proto-parity.json'

# Tokens: the Swift tokens package runs only when packages/tokens changes.
tokens_pr_case() {
  local name=$1 want=$2 repo got
  shift 2
  repo=$(new_repo)
  mkdir -p "$repo/packages/tokens"
  (cd "$repo" && echo base > packages/tokens/Tokens.swift && git add -A && git commit -q -m tokens-base)
  (cd "$repo" && eval "$*" && git add -A && git commit -q -m pr)
  as_pull_request "$repo"
  n=$((n + 1))
  got=$(cd "$repo" && "$script" pull_request "" | grep -E '^tokens=')
  if [ "$got" = "$want" ]; then
    echo "ok $n - $name"
  else
    echo "not ok $n - $name: want '$want', got '$got'"
    failures=$((failures + 1))
  fi
}
tokens_pr_case "tokens package changed" "tokens=true" 'echo x >> packages/tokens/Tokens.swift'
tokens_pr_case "docs only leaves tokens off" "tokens=false" 'echo x >> docs/a.md'

# A pull request whose checkout is not a merge commit: unknown, so everything runs.
repo=$(new_repo)
(cd "$repo" && echo x >> docs/a.md && git commit -qam pr)
expect "pull request without a merge commit" "$repo" pull_request "" "scope=all swift=true"
got=$(cd "$repo" && "$script" pull_request "" | grep -E '^tokens=')
n=$((n + 1))
if [ "$got" = "tokens=true" ]; then echo "ok $n - unknown checkout runs tokens"; else echo "not ok $n - unknown checkout runs tokens: got '$got'"; failures=$((failures + 1)); fi

# A merge group can have a merge-shaped HEAD and a docs-only final commit.
as_pull_request "$repo"
expect "merge queue runs everything" "$repo" merge_group "" "scope=all swift=true"
(cd "$repo" && "$script" merge_group "" | grep -E '^(go|schema|desktop|code|security_config|tokens)=' | grep -c '=true$' | grep -qx 6)

# Push to main: every task, Swift only when contracts changed and the parent is the old tip.
repo=$(new_repo)
old=$(git -C "$repo" rev-parse HEAD)
(cd "$repo" && echo x >> docs/a.md && git commit -qam docs)
expect "push, docs only" "$repo" push "$old" "scope=all swift=false"
expect "push, unknown before" "$repo" push "0000000000000000000000000000000000000000" "scope=all swift=true"
(cd "$repo" && echo x >> "packages/contracts/swift/Client.swift" && git commit -qam contracts)
expect "push, contracts" "$repo" push "$(git -C "$repo" rev-parse 'HEAD^1')" "scope=all swift=true"

echo "1..$n"
if [ "$failures" -ne 0 ]; then
  echo "$failures of $n failed" >&2
  exit 1
fi
