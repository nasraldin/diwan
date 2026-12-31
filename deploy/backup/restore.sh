#!/bin/sh
# Restores a backup set (deploy/backup/backup.sh) into this stack's Postgres, replacing the
# diwan database.
#
#   diwan-restore [--expect-sha256 HEX] SET   a set in /backups (diwan-backup list)
#   diwan-restore [--expect-sha256 HEX] -     a set as a tar on stdin (diwan-backup export SET)
#
# Checks the set before changes, refuses active writers and saves the current database
# under the pre-restore label before replacement.
#
# SHA256SUMS lives inside the set, so it only catches corruption: whoever can change a set can
# change its SHA256SUMS too. Against tampering, keep the "sums" value diwan-backup logs for
# each set (the SHA-256 of its SHA256SUMS; also `diwan-backup sums SET`) somewhere the backup
# target cannot write, and pass it with --expect-sha256.
#
# Only the database owner loads the dump, never the superuser. Install the original
# server secret key separately first (deploy/README.md) for TOTP and recovery codes.
set -eu

BACKUPS=${APP_BACKUPS_DIR:-/backups}
SECRETS=${APP_SECRETS_DIR:-/run/diwan-secrets}

log() { echo "diwan-restore: $*" >&2; }
fail() {
  log "$*"
  exit 1
}

export PGHOST="${PGHOST:-postgres}" PGPORT="${PGPORT:-5432}"
ADMIN_PASSWORD=$(cat "$SECRETS/postgres-password")
# Passwords reach libpq through PGPASSWORD in this process's environment for one command each,
# never through argv.
psql_admin() {
  PGUSER=postgres PGPASSWORD=$ADMIN_PASSWORD \
    psql --no-psqlrc --set ON_ERROR_STOP=1 --quiet --tuples-only --no-align --dbname=postgres "$@"
}

expected=""
if [ "${1:-}" = "--expect-sha256" ]; then
  expected=$(printf '%s' "${2:?--expect-sha256 needs the sums value of the set}" | tr 'A-F' 'a-f')
  echo "$expected" | grep -Eq '^[0-9a-f]{64}$' || fail "--expect-sha256 takes 64 hex characters"
  shift 2
fi
source=${1:?name a set (diwan-backup list) or - for a tar on stdin}

# Hold the backup lock for the whole restore, so no nightly set is taken of a half-restored
# database. the pre-restore set below runs under it.
exec 9>"$BACKUPS/.lock"
flock 9
umask 077
cleanup=""
trap '[ -z "$cleanup" ] || rm -rf "$cleanup"' EXIT

if [ "$source" = "-" ]; then
  incoming=$(mktemp -d "$BACKUPS/.incoming-XXXXXX")
  cleanup=$incoming
  tar -C "$incoming" -xf - --no-same-owner --no-same-permissions
  count=$(find "$incoming" -mindepth 1 -maxdepth 1 -type d | wc -l)
  [ "$count" -eq 1 ] || fail "the tar must hold exactly one set folder"
  dir=$(find "$incoming" -mindepth 1 -maxdepth 1 -type d)
else
  case "$source" in
    */* | .*) fail "name a set from diwan-backup list" ;;
  esac
  dir="$BACKUPS/$source"
  [ -d "$dir" ] || fail "no set $source in $BACKUPS"
fi
set_name=$(basename "$dir")

# Check the entire input before revoking access. Never accept just the first dump
# from a multi-database set, even if all its checksums are valid.
[ ! -L "$dir" ] || fail "unexpected set link"
for file in MANIFEST SHA256SUMS diwan.dump; do
  [ -f "$dir/$file" ] && [ ! -L "$dir/$file" ] || fail "missing or unsafe $file in $set_name"
done
[ "$(find "$dir" -mindepth 1 -maxdepth 1 -printf . | wc -c)" -eq 3 ] &&
  grep -qx 'databases=diwan' "$dir/MANIFEST" || fail "unsupported backup set. Preserve the original set and see deploy/README.md"
if [ -n "$expected" ]; then
  actual=$(sha256sum "$dir/SHA256SUMS" | cut -d' ' -f1)
  [ "$actual" = "$expected" ] || fail "$set_name is not the set you expected (its sums value is $actual)"
fi
grep -Eq '^[0-9a-f]{64}  diwan\.dump$' "$dir/SHA256SUMS" ||
  fail "$set_name's SHA256SUMS does not list diwan.dump"
actual=$(cd "$dir" && sha256sum -- diwan.dump)
[ "$(cat "$dir/SHA256SUMS")" = "$actual" ] || fail "$set_name does not match its SHA256SUMS"
pg_restore --list "$dir/diwan.dump" >/dev/null || fail "diwan.dump in $set_name does not read"

# Close access before inspecting connections so a writer cannot race the drop.
# Catchable signals reopen it. The startup db-access step handles SIGKILL.
closed=false
reopen() {
  if [ "$closed" = true ]; then
    psql_admin -c "GRANT CONNECT ON DATABASE diwan TO diwan" >/dev/null 2>&1 ||
      log "could not reopen diwan. Run the db-access step before starting the server"
  fi
}
trap 'reopen; [ -z "$cleanup" ] || rm -rf "$cleanup"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
closed=true
psql_admin -c "REVOKE CONNECT ON DATABASE diwan FROM PUBLIC, diwan"
writers=$(psql_admin -c "SELECT count(*) FROM pg_stat_activity
  WHERE datname = 'diwan' AND pid <> pg_backend_pid()")
[ "$writers" = 0 ] || fail "$writers connections still open. Run docker compose stop server"

log "saving the current database first"
APP_BACKUP_LOCK_HELD=1 APP_BACKUP_NO_PRUNE=1 diwan-backup now pre-restore
owner_password=$(cat "$SECRETS/diwan-db-password")
log "restoring diwan from $set_name"
psql_admin -c "DROP DATABASE diwan"
closed=false
psql_admin -c "CREATE DATABASE diwan OWNER diwan"
psql_admin -c "REVOKE ALL ON DATABASE diwan FROM PUBLIC"
PGUSER=diwan PGPASSWORD=$owner_password \
  pg_restore --exit-on-error --no-owner --no-acl --dbname=diwan "$dir/diwan.dump" ||
  fail "pg_restore of diwan failed. The pre-restore set has the old data"

log "restored $set_name. Start the stack again with docker compose up -d"
