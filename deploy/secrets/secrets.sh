#!/bin/sh
# Secrets for the Compose stack, kept as files in the `secrets` volume (mounted read-only at
# /run/diwan-secrets in the services that need them). Never in the Compose file, the
# environment Docker shows (`docker inspect`) or the logs: this script prints names, not values.
#
#   secrets.sh ensure              make every missing secret; existing ones are never replaced
#   secrets.sh import-secret-key   read a server secret key (base64 of 32 bytes) from stdin;
#                                  refuses to replace a different key that is already there
#
# Each file belongs to the one image user that reads it:
#   postgres-password      Postgres superuser          999 (postgres)           0400
#   diwan-db-password      role `diwan`                10001 (server), group 999 0440
#   temporal-db-password   role `temporal`             1000 (temporal), group 999 0440
#   diwan-secret-key       server secret key           10001 (server)           0400
# Group 999 is the postgres image's `postgres` group: its init script and the backup service
# read the role passwords; nothing but the server reads the secret key.
set -eu

DIR=${DIWAN_SECRETS_DIR:-/secrets}
BACKUPS=${DIWAN_BACKUPS_DIR:-/backups}
POSTGRES_UID=999
SERVER_UID=10001
TEMPORAL_UID=1000

log() { echo "diwan-secrets: $*" >&2; }

# 32 random bytes as 64 lowercase hex characters (safe in URLs and libpq strings unquoted).
hex_secret() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }
# 32 random bytes as base64, like `openssl rand -base64 32`.
base64_key() { head -c 32 /dev/urandom | base64 -w0; }

valid_key() {
  # base64 of exactly 32 bytes: 43 characters and one `=`, decoding to 32 bytes.
  printf '%s' "$1" | grep -Eq '^[A-Za-z0-9+/]{43}=$' &&
    [ "$(printf '%s' "$1" | base64 -d 2>/dev/null | wc -c)" -eq 32 ]
}

# write NAME OWNER GROUP MODE VALUE-COMMAND: creates the file only when it is missing.
write() {
  name=$1 owner=$2 group=$3 mode=$4
  shift 4
  path="$DIR/$name"
  if [ -s "$path" ]; then
    chown "$owner:$group" "$path"
    chmod "$mode" "$path"
    return 0
  fi
  tmp="$DIR/.$name.tmp"
  # Left over from a run cut off after its chown: no longer writable by root without
  # DAC_OVERRIDE, so remove it first.
  rm -f "$tmp"
  (umask 077 && "$@" >"$tmp")
  chmod "$mode" "$tmp"
  chown "$owner:$group" "$tmp"
  mv "$tmp" "$path"
  log "made $name"
}

# Compose cannot check a value, and this step runs before every other service, so it refuses
# to let the API be published on every interface (docs/14: no public ports) unless the
# operator says so explicitly.
check_publish_address() {
  case "${DIWAN_PUBLISH_ADDRESS:-127.0.0.1}" in
    0.0.0.0 | :: | "[::]" | "*")
      if [ "${DIWAN_PUBLISH_ALL_INTERFACES:-}" != "yes" ]; then
        log "DIWAN_PUBLISH_ADDRESS=${DIWAN_PUBLISH_ADDRESS} would publish the API on every interface; use 127.0.0.1 with tailscale serve, or the tailnet IP (deploy/README.md). To do it anyway, also set DIWAN_PUBLISH_ALL_INTERFACES=yes"
        exit 1
      fi
      log "warning: the API is published on every interface (DIWAN_PUBLISH_ALL_INTERFACES=yes)"
      ;;
  esac
}

ensure() {
  check_publish_address
  mkdir -p "$DIR"
  chown 0:0 "$DIR"
  chmod 0755 "$DIR"
  write postgres-password "$POSTGRES_UID" "$POSTGRES_UID" 0400 hex_secret
  write diwan-db-password "$SERVER_UID" "$POSTGRES_UID" 0440 hex_secret
  write temporal-db-password "$TEMPORAL_UID" "$POSTGRES_UID" 0440 hex_secret
  write diwan-secret-key "$SERVER_UID" "$SERVER_UID" 0400 base64_key
  if ! valid_key "$(cat "$DIR/diwan-secret-key")"; then
    log "diwan-secret-key is not base64 of 32 bytes; fix or remove it (deploy/README.md)"
    exit 1
  fi
  # The backup folder belongs to the backup service (postgres user), private to it.
  if [ -d "$BACKUPS" ]; then
    chown "$POSTGRES_UID:$POSTGRES_UID" "$BACKUPS"
    chmod 0700 "$BACKUPS"
  fi
  log "secrets ready"
}

import_secret_key() {
  mkdir -p "$DIR"
  key=$(head -c 1024 | tr -d ' \r\n')
  if ! valid_key "$key"; then
    log "the key on stdin is not base64 of exactly 32 bytes (openssl rand -base64 32)"
    exit 1
  fi
  path="$DIR/diwan-secret-key"
  if [ -s "$path" ]; then
    if [ "$(cat "$path")" = "$key" ]; then
      log "diwan-secret-key is already this key"
      return 0
    fi
    log "a different diwan-secret-key is already there; refusing to replace it (deploy/README.md)"
    exit 1
  fi
  write diwan-secret-key "$SERVER_UID" "$SERVER_UID" 0400 printf '%s' "$key"
}

case "${1:-ensure}" in
  ensure) ensure ;;
  import-secret-key) import_secret_key ;;
  *)
    log "unknown command ${1}; use ensure or import-secret-key"
    exit 2
    ;;
esac
