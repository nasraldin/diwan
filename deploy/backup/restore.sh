#!/bin/sh
# Restores a backup set (deploy/backup/backup.sh) into this stack's Postgres, replacing the
# `diwan`, `temporal` and `temporal_visibility` databases.
#
#   diwan-restore [--expect-sha256 HEX] SET   a set in /backups (diwan-backup list)
#   diwan-restore [--expect-sha256 HEX] -     a set as a tar on stdin (diwan-backup export SET)
#
# Before it changes anything it checks every dump against SHA256SUMS, refuses while the server
# or Temporal is still connected (docker compose stop server temporal), and takes a set of the
# current databases labelled pre-restore, so a restore can itself be undone.
#
# SHA256SUMS lives inside the set, so it only catches corruption: whoever can change a set can
# change its SHA256SUMS too. Against tampering, keep the "sums" value diwan-backup logs for
# each set (the SHA-256 of its SHA256SUMS; also `diwan-backup sums SET`) somewhere the backup
# target cannot write, and pass it with --expect-sha256.
#
# The superuser connection only drops and makes the databases. Each dump is loaded by
# pg_restore connected as the database's own role (`diwan` or `temporal`), never as the
# superuser, so SQL in a crafted dump (RESET ROLE, functions run by constraints or defaults)
# has that role's rights and no more. Roles and
# their passwords belong to this stack and are not in a set. The server secret key is not in a
# set either: put the old one in place first (deploy/README.md), or the restored TOTP secrets
# and recovery codes stop working.
set -eu

BACKUPS=${DIWAN_BACKUPS_DIR:-/backups}
SECRETS=${DIWAN_SECRETS_DIR:-/run/diwan-secrets}
DATABASES="diwan temporal temporal_visibility"

log() { echo "diwan-restore: $*" >&2; }
fail() {
  log "$*"
  exit 1
}

owner_of() {
  case "$1" in
    diwan) echo diwan ;;
    *) echo temporal ;;
  esac
}

password_file_of() {
  case "$1" in
    diwan) echo "$SECRETS/diwan-db-password" ;;
    *) echo "$SECRETS/temporal-db-password" ;;
  esac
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

# Hold the backup lock for the whole restore, so no nightly set is taken of half-restored
# databases; the pre-restore set below runs under it.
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

[ -f "$dir/SHA256SUMS" ] || fail "$set_name has no SHA256SUMS"
if [ -n "$expected" ]; then
  actual=$(sha256sum "$dir/SHA256SUMS" | cut -d' ' -f1)
  [ "$actual" = "$expected" ] || fail "$set_name is not the set you expected (its sums value is $actual)"
fi
for database in $DATABASES; do
  [ -f "$dir/$database.dump" ] || fail "$set_name has no $database.dump"
  # sha256sum --check verifies only the lines SHA256SUMS has: every dump must be one of them.
  grep -Eq "^[0-9a-f]{64} [ *]$database\.dump$" "$dir/SHA256SUMS" ||
    fail "$set_name's SHA256SUMS does not list $database.dump"
done
(cd "$dir" && sha256sum --check --quiet --strict SHA256SUMS) || fail "$set_name does not match its SHA256SUMS"
for database in $DATABASES; do
  pg_restore --list "$dir/$database.dump" >/dev/null || fail "$database.dump in $set_name does not read"
done

# Close the databases to their roles first, so no writer can connect between the check below
# and the drop (the superuser, which takes the pre-restore set, is not affected). Each is
# opened again if the restore stops before replacing it; a re-created database is open to its
# owner anyway.
closed=""
reopen() {
  for database in $closed; do
    psql_admin -c "GRANT CONNECT ON DATABASE $database TO $(owner_of "$database")" >/dev/null 2>&1 ||
      log "could not reopen $database: GRANT CONNECT ON DATABASE $database TO $(owner_of "$database")"
  done
}
trap 'reopen; [ -z "$cleanup" ] || rm -rf "$cleanup"' EXIT
# sh runs the EXIT trap on exit, not on a signal it does not trap: turn the catchable ones
# (Ctrl-C, a closed terminal, `docker compose exec` stopped) into an exit so the databases are
# opened again. SIGKILL cannot be caught; `diwan-backup heal-access` (the db-access step of
# every `docker compose up`) repairs that case.
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
for database in $DATABASES; do
  psql_admin -c "REVOKE CONNECT ON DATABASE $database FROM PUBLIC, $(owner_of "$database")"
  closed="$closed $database"
done

writers=$(psql_admin -c "SELECT count(*) FROM pg_stat_activity
  WHERE datname IN ('diwan', 'temporal', 'temporal_visibility') AND pid <> pg_backend_pid()")
if [ "$writers" -ne 0 ]; then
  fail "$writers connections are still open to the databases; run: docker compose stop server temporal"
fi

log "saving the current databases first"
DIWAN_BACKUP_LOCK_HELD=1 DIWAN_BACKUP_NO_PRUNE=1 diwan-backup now pre-restore

for database in $DATABASES; do
  owner=$(owner_of "$database")
  log "restoring $database from $set_name"
  psql_admin -c "DROP DATABASE IF EXISTS $database WITH (FORCE)"
  closed=$(echo "$closed" | tr ' ' '\n' | grep -vx "$database" | tr '\n' ' ')
  psql_admin -c "CREATE DATABASE $database OWNER $owner"
  psql_admin -c "REVOKE ALL ON DATABASE $database FROM PUBLIC"
  owner_password=$(cat "$(password_file_of "$database")")
  PGUSER=$owner PGPASSWORD=$owner_password \
    pg_restore --exit-on-error --no-owner --no-acl --dbname="$database" "$dir/$database.dump" ||
    fail "pg_restore of $database failed; the pre-restore set has the old data"
done

log "restored $set_name; start the stack again: docker compose up -d"
