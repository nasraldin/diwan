#!/bin/sh
# Starts temporalio/server with its database password read from the secret file, so it is
# never in the Compose file or `docker inspect`. The image's embedded config template reads
# POSTGRES_PWD; it is set in this process only, then the image's own entrypoint takes over.
set -eu

: "${DIWAN_SECRETS_DIR:=/run/diwan-secrets}"
POSTGRES_PWD=$(cat "$DIWAN_SECRETS_DIR/temporal-db-password")
export POSTGRES_PWD
exec /etc/temporal/entrypoint.sh "$@"
