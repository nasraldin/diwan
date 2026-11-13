#!/bin/sh
# Nightly backups of the Compose stack (docs/03 §5): one set per night with a custom-format
# pg_dump of each database (Diwan's and Temporal's two), checked and checksummed.
#
#   diwan-backup run          the service: one set every night at DIWAN_BACKUP_AT (HH:MM in TZ,
#                             default 02:30 UTC), and one at start when there is none yet, the
#                             newest is too old, or a night was missed while it was down
#   diwan-backup now [label]  take a set now, labelled `manual` unless you name another label
#   diwan-backup list         the sets, newest first
#   diwan-backup sums SET     the set's sums value, for diwan-restore --expect-sha256
#   diwan-backup export SET   write SET as a tar to stdout (to move it to another host)
#   diwan-backup prune        apply the retention below
#   diwan-backup check        healthcheck: the newest nightly set is younger than
#                             DIWAN_BACKUP_MAX_AGE_HOURS (26)
#   diwan-backup heal-access  give each database's role back CONNECT if a restore that was
#                             killed (SIGKILL) left it closed; waits for any running restore
#   diwan-backup next-run [EPOCH]  when the next nightly set is due (seconds since the epoch)
#
# A set is a folder /backups/<UTC time>Z[-label] holding <database>.dump, SHA256SUMS and
# MANIFEST. It is written under a .partial- name and renamed only when every dump has been
# read back with pg_restore --list, so a set that exists is complete. Nightly sets have no
# label; the newest DIWAN_BACKUP_KEEP (14) are kept. Labelled sets (manual, pre-restore, …)
# never count against the nightly ones: the newest DIWAN_BACKUP_KEEP_LABELLED (14) are kept.
#
# DIWAN_BACKUP_AT is local time in TZ. On a night when the clocks go forward past it (02:30 in
# most US and EU zones), the set is taken at the first minute after the change; on a night when
# a time happens twice, at its first occurrence only. The server secret key is never in a set: keep it
# apart (deploy/README.md). Each dump is a consistent snapshot of its database; the three are
# taken one after another, so a set taken while the server and Temporal run is consistent per
# database, not across them (stop them first for one snapshot: docker compose stop server temporal).
set -eu

BACKUPS=${DIWAN_BACKUPS_DIR:-/backups}
SECRETS=${DIWAN_SECRETS_DIR:-/run/diwan-secrets}
AT=${DIWAN_BACKUP_AT:-02:30}
KEEP=${DIWAN_BACKUP_KEEP:-14}
KEEP_LABELLED=${DIWAN_BACKUP_KEEP_LABELLED:-14}
MAX_AGE_HOURS=${DIWAN_BACKUP_MAX_AGE_HOURS:-26}
RETRY_SECONDS=${DIWAN_BACKUP_RETRY_SECONDS:-3600}
DATABASES="diwan temporal temporal_visibility"
SET_PATTERN='[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z*'
NIGHTLY_PATTERN='[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z'
LABELLED_PATTERN="$NIGHTLY_PATTERN-*"

log() { echo "diwan-backup: $*" >&2; }
fail() {
  log "$*"
  exit 1
}

check_settings() {
  echo "$AT" | grep -Eq '^([01][0-9]|2[0-3]):[0-5][0-9]$' || fail "DIWAN_BACKUP_AT must be HH:MM"
  echo "$KEEP" | grep -Eq '^[1-9][0-9]*$' || fail "DIWAN_BACKUP_KEEP must be a whole number from 1"
  echo "$KEEP_LABELLED" | grep -Eq '^[1-9][0-9]*$' ||
    fail "DIWAN_BACKUP_KEEP_LABELLED must be a whole number from 1"
  echo "$MAX_AGE_HOURS" | grep -Eq '^[1-9][0-9]*$' ||
    fail "DIWAN_BACKUP_MAX_AGE_HOURS must be a whole number from 1"
  echo "$RETRY_SECONDS" | grep -Eq '^[1-9][0-9]*$' ||
    fail "DIWAN_BACKUP_RETRY_SECONDS must be a whole number from 1"
  # date(1) reads an unknown zone as UTC without a word: the set would run at the wrong hour.
  case "${TZ:-UTC}" in
    "" | /* | *..* | *[!A-Za-z0-9_+/-]*) fail "DIWAN_BACKUP_TZ must be a time zone name such as Asia/Dubai" ;;
  esac
  [ "${TZ:-UTC}" = UTC ] || [ -f "/usr/share/zoneinfo/$TZ" ] ||
    fail "DIWAN_BACKUP_TZ=$TZ is not a time zone this image knows (e.g. Asia/Dubai)"
}

# A set's name as diwan-backup list prints it; nothing that could reach outside $BACKUPS.
valid_set_name() {
  # shellcheck disable=SC2254 # SET_PATTERN is a glob on purpose (a set's name shape).
  case "$1" in
    "" | */* | .*) return 1 ;;
    $SET_PATTERN) return 0 ;;
    *) return 1 ;;
  esac
}

connect() {
  export PGHOST="${PGHOST:-postgres}" PGPORT="${PGPORT:-5432}" PGUSER="${PGUSER:-postgres}"
  # libpq reads PGPASSWORD; it is set in this process only, never in Docker's environment.
  PGPASSWORD=$(cat "$SECRETS/postgres-password")
  export PGPASSWORD
}

# Sets matching PATTERN (default: all), newest first (names sort by time).
sets() {
  find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d -name "${1:-$SET_PATTERN}" -printf '%f\n' | sort -r
}

# The UTC epoch a set's name stands for: 20261109T023000Z… → 2026-11-09 02:30:00 UTC.
set_time() {
  date -u -d "$(echo "$1" | sed -E 's/^(....)(..)(..)T(..)(..)(..)Z.*/\1-\2-\3 \4:\5:\6/')" +%s
}

# Local wall-clock time at EPOCH in TZ as a number, YYYYMMDDHHMM.
wall() { date -d "@$1" +%Y%m%d%H%M; }

# first_at DAY: the first instant (epoch) whose local time in TZ is DAY DIWAN_BACKUP_AT or
# later. Never parses a local time, so a time the clocks skip is no error: it gives the first
# minute after the change. Scans forward from before the earliest possible local midnight
# (UTC+14), an hour at a time while local time still rises (so it never jumps over the first
# of two equal times when the clocks go back), then a minute at a time.
first_at() {
  target="$(echo "$1" | tr -d -)$(echo "$AT" | tr -d :)"
  t=$(($(date -u -d "$1 00:00" +%s) - 50400))
  w=$(wall "$t")
  while :; do
    w_next=$(wall $((t + 3600)))
    if [ "$w_next" -ge "$target" ] || [ "$w_next" -le "$w" ]; then break; fi
    t=$((t + 3600))
    w=$w_next
  done
  while [ "$(wall "$t")" -lt "$target" ]; do t=$((t + 60)); done
  echo "$t"
}

# next_run NOW: the epoch of the first nightly time strictly after NOW.
next_run() {
  now=$1
  day=$(date -d "@$now" +%F)
  for _ in 1 2 3; do
    next=$(first_at "$day")
    if [ "$next" -gt "$now" ]; then
      echo "$next"
      return 0
    fi
    day=$(date -u -d "$day 12:00 +1 day" +%F)
  done
  fail "no nightly time found after $now"
}

prune() {
  {
    sets "$NIGHTLY_PATTERN" | tail -n "+$((KEEP + 1))"
    sets "$LABELLED_PATTERN" | tail -n "+$((KEEP_LABELLED + 1))"
  } | while read -r name; do
    rm -rf "${BACKUPS:?}/$name"
    log "removed old set $name"
  done
  # A .partial- folder is a set that never finished (the service stopped mid-dump).
  find "$BACKUPS" -mindepth 1 -maxdepth 1 -type d -name '.partial-*' -mmin +60 \
    -exec rm -rf {} + 2>/dev/null || true
}

take() {
  label=${1:-}
  if [ -n "$label" ] && ! echo "$label" | grep -Eq '^[a-z0-9-]{1,32}$'; then
    fail "a label is up to 32 lowercase letters, digits and hyphens"
  fi
  connect
  name=$(date -u +%Y%m%dT%H%M%SZ)${label:+-$label}
  while [ -e "$BACKUPS/$name" ]; do
    sleep 1
    name=$(date -u +%Y%m%dT%H%M%SZ)${label:+-$label}
  done
  partial="$BACKUPS/.partial-$name"
  umask 077
  rm -rf "$partial"
  mkdir -p "$partial"
  for database in $DATABASES; do
    if ! pg_dump --format=custom --compress=6 --dbname="$database" --file="$partial/$database.dump"; then
      rm -rf "$partial"
      fail "pg_dump of $database failed; no set was written"
    fi
    if ! pg_restore --list "$partial/$database.dump" >/dev/null; then
      rm -rf "$partial"
      fail "the dump of $database does not read back; no set was written"
    fi
  done
  # Every step is checked explicitly: callers may run this where `set -e` does not apply.
  if ! (cd "$partial" && sha256sum -- *.dump >SHA256SUMS); then
    rm -rf "$partial"
    fail "could not write SHA256SUMS; no set was written"
  fi
  if ! version=$(psql --no-psqlrc --tuples-only --no-align --dbname=postgres -c 'SHOW server_version') ||
    ! printf 'created=%s\ndatabases=%s\nserver_version=%s\npg_dump=%s\n' \
      "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$DATABASES" "$version" "$(pg_dump --version)" >"$partial/MANIFEST"; then
    rm -rf "$partial"
    fail "could not write MANIFEST; no set was written"
  fi
  sync "$partial"/* 2>/dev/null || sync
  if ! mv "$partial" "$BACKUPS/$name"; then
    rm -rf "$partial"
    fail "could not move the set into place; no set was written"
  fi
  # Keep this value apart from the backups: diwan-restore --expect-sha256 checks a set by it.
  sums=$(sums_of "$name") || fail "set $name was written but its SHA256SUMS does not read"
  log "wrote set $name ($(du -sh "$BACKUPS/$name" | cut -f1)), sums $sums"
  # diwan-restore keeps every set while it restores one of them.
  [ "${DIWAN_BACKUP_NO_PRUNE:-}" = 1 ] || prune
}

# The SHA-256 of a set's SHA256SUMS: one value that pins every dump in it.
sums_of() {
  # Two steps: in a pipe, a failed sha256sum would be hidden behind cut's success.
  line=$(sha256sum "$BACKUPS/$1/SHA256SUMS") || return 1
  echo "${line%% *}"
}

# Only one set at a time, whether the nightly run or `now`; diwan-restore holds the same lock
# for its whole run and sets DIWAN_BACKUP_LOCK_HELD for the set it takes itself.
locked() {
  if [ "${DIWAN_BACKUP_LOCK_HELD:-}" != 1 ]; then
    exec 9>"$BACKUPS/.lock"
    flock 9
  fi
  "$@"
}

# Runs `locked take` with `set -e` in force and puts its exit status in $attempt_status.
# Call it as a plain statement: inside an `if`, `||` or `&&`, sh ignores `set -e` in
# everything it runs, so a failed step would go unnoticed.
attempt() {
  set +e
  (
    set -e
    locked take
  )
  attempt_status=$?
  set -e
}

run() {
  check_settings
  log "nightly sets at $AT (${TZ:-UTC}), keeping the newest $KEEP, in $BACKUPS"
  trap 'log "stopping"; exit 0' TERM INT
  now=$(date +%s)
  newest=$(sets "$NIGHTLY_PATTERN" | head -n 1)
  catch_up=""
  if [ -z "$newest" ]; then
    catch_up="no nightly set yet"
  else
    newest_at=$(set_time "$newest")
    if [ $((now - newest_at)) -ge $((MAX_AGE_HOURS * 3600)) ]; then
      catch_up="the newest nightly set $newest is older than $MAX_AGE_HOURS h"
    elif [ "$(next_run "$newest_at")" -le "$now" ]; then
      catch_up="a nightly set was missed since $newest"
    fi
  fi
  due=$(next_run "$now")
  if [ -n "$catch_up" ]; then
    log "$catch_up; taking one now"
    attempt
    if [ "$attempt_status" -ne 0 ]; then
      log "that set failed; trying again in $RETRY_SECONDS s"
      due=$(($(date +%s) + RETRY_SECONDS))
    fi
  fi
  while :; do
    now=$(date +%s)
    if [ "$now" -lt "$due" ]; then
      # Sleep in the background so a stop signal is handled at once.
      sleep "$((due - now))" &
      wait $! || true
      continue
    fi
    attempt
    if [ "$attempt_status" -eq 0 ]; then
      due=$(next_run "$(date +%s)")
    else
      log "the nightly set failed; trying again in $RETRY_SECONDS s"
      due=$(($(date +%s) + RETRY_SECONDS))
    fi
  done
}

# The role that owns each database (deploy/postgres/init.sh).
owner_of() {
  case "$1" in
    diwan) echo diwan ;;
    *) echo temporal ;;
  esac
}

# A restore closes the databases to their roles (REVOKE CONNECT) and opens them again when it
# ends, even on Ctrl-C or TERM. Only a SIGKILL (docker compose stop/restart backup mid-restore)
# leaves them closed, and then nothing can connect. This runs before Temporal and the server
# on every `up` and puts CONNECT back. It waits for the backup lock, so it never reopens a
# database a running restore has closed.
heal_access() {
  exec 9>"$BACKUPS/.lock"
  flock -w 900 9 || fail "a restore or backup has held the lock for 15 minutes; try again when it ends"
  connect
  for database in $DATABASES; do
    owner=$(owner_of "$database")
    state=$(psql --no-psqlrc --set ON_ERROR_STOP=1 --tuples-only --no-align --dbname=postgres -c \
      "SELECT has_database_privilege('$owner', datname, 'CONNECT') FROM pg_database WHERE datname = '$database'")
    case "$state" in
      t) ;;
      f)
        psql --no-psqlrc --set ON_ERROR_STOP=1 --quiet --dbname=postgres \
          -c "GRANT CONNECT ON DATABASE $database TO $owner"
        log "reopened $database to $owner (a restore was cut off before it finished)"
        ;;
      "") log "no database $database yet" ;;
      *) fail "unexpected answer about $database: $state" ;;
    esac
  done
  log "database access checked"
}

check() {
  newest=$(sets "$NIGHTLY_PATTERN" | head -n 1)
  [ -n "$newest" ] || fail "no nightly set yet"
  age=$(($(date +%s) - $(set_time "$newest")))
  [ "$age" -lt "$((MAX_AGE_HOURS * 3600))" ] || fail "the newest nightly set $newest is older than $MAX_AGE_HOURS h"
  echo "newest nightly set $newest"
}

export_set() {
  name=${1:?name the set to export (diwan-backup list)}
  if ! valid_set_name "$name" || [ ! -d "$BACKUPS/$name" ]; then
    fail "no set $name"
  fi
  tar -C "$BACKUPS" -cf - "$name"
}

case "${1:-run}" in
  run) run ;;
  now)
    check_settings
    locked take "${2:-manual}"
    ;;
  list) sets ;;
  sums)
    if ! valid_set_name "${2:?name a set}" || [ ! -f "$BACKUPS/$2/SHA256SUMS" ]; then
      fail "no set ${2}"
    fi
    sums_of "$2"
    ;;
  export) export_set "${2:-}" ;;
  check) check ;;
  prune)
    check_settings
    locked prune
    ;;
  heal-access) heal_access ;;
  next-run)
    check_settings
    next_run "${2:-$(date +%s)}"
    ;;
  *) fail "unknown command $1 (run, now, list, sums, export, check, prune, heal-access, next-run)" ;;
esac
