#!/bin/bash
set -euo pipefail
image=ci-runner:amd64
source_dir=/opt/ci-runner/seed-source
sudo docker volume create ci-go-cache >/dev/null
sudo docker volume create ci-pnpm-cache >/dev/null
sudo docker run --rm \
  --mount "type=bind,source=$source_dir,target=/source,readonly" \
  --mount type=volume,source=ci-go-cache,target=/home/runner/.cache/ci \
  --mount type=volume,source=ci-pnpm-cache,target=/home/runner/.local/share/pnpm \
  "$image" bash -euo pipefail -c '
    mkdir /tmp/seed
    cp -a /source/. /tmp/seed/
    cd /tmp/seed
    (cd node && go run ./_tools/preparetemporal && go mod download) &
    go_job=$!
    pnpm fetch --frozen-lockfile --store-dir=/home/runner/.local/share/pnpm/store &
    pnpm_job=$!
    wait "$go_job"
    wait "$pnpm_job"
  '
