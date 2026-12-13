#!/usr/bin/env bash
# Fails when any non-merge commit in a git range lacks a Signed-off-by trailer
# (Developer Certificate of Origin — docs/16 §2, CONTRIBUTING.md).
#
#   check-dco.sh <git-range>
#
# Examples:
#   check-dco.sh 'HEAD^1..HEAD^2'   # pull_request merge commit: PR commits only
#   check-dco.sh "${BEFORE}..HEAD"  # push: commits introduced by the push
set -euo pipefail

range=${1:?usage: check-dco.sh <git-range>}

if ! git rev-parse -q --verify "${range%%..*}^{commit}" >/dev/null 2>&1 \
  || ! git rev-parse -q --verify "${range##*..}^{commit}" >/dev/null 2>&1; then
  echo "check-dco: cannot resolve range '$range' (shallow clone?)" >&2
  exit 1
fi

fail=0
count=0
while IFS= read -r sha; do
  [ -z "$sha" ] && continue
  count=$((count + 1))
  # Read the complete trailer block. An early grep -q match can close the pipe
  # while Git is still writing a long squash message and fail under pipefail.
  signoffs=$(git log -1 --format='%(trailers:key=Signed-off-by,valueonly)' "$sha")
  if [[ ! "$signoffs" =~ [^[:space:]] ]]; then
    subject=$(git log -1 --format=%s "$sha")
    echo "missing Signed-off-by: $sha $subject" >&2
    fail=1
  fi
done < <(git rev-list --no-merges "$range")

if [ "$count" -eq 0 ]; then
  echo "check-dco: no non-merge commits in $range"
else
  echo "check-dco: checked $count non-merge commit(s) in $range"
fi

exit "$fail"
