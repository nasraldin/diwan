#!/bin/bash
set -euo pipefail
repository=$1
label=$2
read -r registration_token
test -n "$registration_token"
for index in 01 02 03 04; do
  name="ci-linux-$index"
  if ! sudo docker container inspect "$name" >/dev/null 2>&1; then
    sudo docker run -d --name "$name" --hostname "$name" --init --restart unless-stopped --cpus 4 \
      --mount "type=volume,source=$name-state,target=/home/runner/actions-runner" \
      --mount type=volume,source=ci-go-cache,target=/home/runner/.cache/ci \
      --mount type=volume,source=ci-pnpm-cache,target=/home/runner/.local/share/pnpm \
      ci-runner:amd64 >/dev/null
  fi
  sudo docker exec "$name" pnpm config set --global storeDir /home/runner/.local/share/pnpm/store
  if sudo docker exec "$name" test -s .runner; then
    printf '%s registered\n' "$name"
    continue
  fi
  printf '%s\n' "$registration_token" | sudo docker exec -i "$name" bash -euc '
    read -r token
    ./config.sh --unattended --url "$1" --token "$token" --name "$2" --labels "$3" --no-default-labels --work _work
  ' bash "$repository" "$name" "$label"
done
unset registration_token
