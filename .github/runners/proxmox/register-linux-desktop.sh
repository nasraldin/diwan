#!/usr/bin/env bash
# Run as the desktop user. Supply the registration token on standard input.
set -euo pipefail

repository=${1:?GitHub owner/repository required}
name=${2:?runner name required}
label=${3:?runner label required}
[[ "$repository" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]
[[ "$name" =~ ^ci-[a-z0-9-]+$ && "$label" =~ ^ci-[a-z0-9-]+$ ]]
cd "$HOME/actions-runner"
if [[ -f .runner ]]; then
  echo "This guest already has a registered runner." >&2
  exit 1
fi
read -r token
./config.sh --unattended --url "https://github.com/$repository" --name "$name" \
  --no-default-labels --labels "$label" --token "$token"
