#!/bin/sh
# Creates or upgrades Temporal's two Postgres schemas (`temporal`, `temporal_visibility`) with
# temporal-sql-tool from temporalio/admin-tools, the same version as the server. Safe to run on
# every start: setup only runs on a database without Temporal's version table, and update only
# applies versions the database does not have yet. The databases themselves are made by
# deploy/postgres/init.sh, so the `temporal` role needs no CREATEDB.
set -eu

: "${DIWAN_SECRETS_DIR:=/run/diwan-secrets}"
: "${POSTGRES_SEEDS:=postgres}"
: "${DB_PORT:=5432}"
: "${POSTGRES_USER:=temporal}"
SCHEMAS=/etc/temporal/schema/postgresql/v12

# temporal-sql-tool reads the password from SQL_PASSWORD; set in this process only.
SQL_PASSWORD=$(cat "$DIWAN_SECRETS_DIR/temporal-db-password")
export SQL_PASSWORD

sql() {
  temporal-sql-tool --plugin postgres12 --ep "$POSTGRES_SEEDS" -p "$DB_PORT" -u "$POSTGRES_USER" "$@"
}

echo "temporal-schema: waiting for Postgres at $POSTGRES_SEEDS:$DB_PORT" >&2
tries=0
until nc -z -w 5 "$POSTGRES_SEEDS" "$DB_PORT"; do
  tries=$((tries + 1))
  if [ "$tries" -ge 60 ]; then
    echo "temporal-schema: Postgres did not answer" >&2
    exit 1
  fi
  sleep 2
done

for database in temporal temporal_visibility; do
  case "$database" in
    temporal) dir="$SCHEMAS/temporal/versioned" ;;
    *) dir="$SCHEMAS/visibility/versioned" ;;
  esac
  # update-schema fails on a database that has no schema_version table yet; setup-schema then
  # creates it at 0.0. If setup-schema fails too, the first failure was something else (a
  # password, the network): show it instead of only the follow-on error.
  if ! first=$(sql --db "$database" update-schema -d "$dir" 2>&1); then
    echo "temporal-schema: setting up $database" >&2
    if ! sql --db "$database" setup-schema -v 0.0; then
      echo "temporal-schema: $database could not be updated or set up; update-schema said:" >&2
      printf '%s\n' "$first" | tail -n 20 >&2
      exit 1
    fi
  fi
  sql --db "$database" update-schema -d "$dir"
  echo "temporal-schema: $database is current" >&2
done
