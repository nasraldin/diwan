#!/usr/bin/env bash
# Regression tests for check-dco.sh. ci.yml runs it in the security job; run locally with
# `bash .github/scripts/check-dco.test.sh`.
set -euo pipefail

script=$(cd "$(dirname "$0")" && pwd)/check-dco.sh
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export GIT_AUTHOR_NAME=ci GIT_AUTHOR_EMAIL=ci@example.invalid
export GIT_COMMITTER_NAME=ci GIT_COMMITTER_EMAIL=ci@example.invalid
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
failures=0
n=0

new_repo() {
  local repo
  repo=$(mktemp -d "$work/repo.XXXXXX")
  git -C "$repo" init -q -b main
  echo base >"$repo/a.txt"
  git -C "$repo" add -A
  git -C "$repo" commit -q -s -m base
  echo "$repo"
}

expect() {
  local name=$1 repo=$2 range=$3 want=$4
  local status=0
  n=$((n + 1))
  (cd "$repo" && "$script" "$range" >/dev/null) || status=$?
  if [ "$status" -eq "$want" ]; then
    echo "ok $n - $name"
  else
    echo "not ok $n - $name: want exit $want, got $status"
    failures=$((failures + 1))
  fi
}

repo=$(new_repo)
base=$(git -C "$repo" rev-parse HEAD)

# Signed commit passes.
echo x >"$repo/a.txt"
git -C "$repo" add -A
git -C "$repo" commit -q -s -m signed
expect "signed commit passes" "$repo" "$base..HEAD" 0

# A squash includes sign-offs from earlier commits and a final DCO trailer.
# Exceed the pipe buffer so an early reader exit cannot go unnoticed on Linux.
base=$(git -C "$repo" rev-parse HEAD)
{
  printf 'squash\n\nSigned-off-by: ci <ci@example.invalid>\n\n'
  awk 'BEGIN { for (i=0; i<20000; i++) print "Change " i }'
} | git -C "$repo" commit -q --allow-empty -s -F -
expect "long signed squash passes" "$repo" "$base..HEAD" 0

base=$(git -C "$repo" rev-parse HEAD)
git -C "$repo" commit -q --allow-empty -m "quoted example" \
  -m "Signed-off-by: ci <ci@example.invalid>" -m "This is body text."
expect "a quoted sign-off in the body is not a trailer" "$repo" "$base..HEAD" 1

# Unsigned commit fails.
base=$(git -C "$repo" rev-parse HEAD)
echo y >"$repo/a.txt"
git -C "$repo" add -A
git -C "$repo" -c trailer.sign=false commit -q -m unsigned
expect "unsigned commit fails" "$repo" "$base..HEAD" 1

# Empty range (same tip) passes.
tip=$(git -C "$repo" rev-parse HEAD)
expect "empty range passes" "$repo" "$tip..$tip" 0

if [ "$failures" -ne 0 ]; then
  echo "$failures failure(s)" >&2
  exit 1
fi
echo "all $n tests passed"
