#!/bin/sh
# Runs once, when the postgres image initialises an empty data folder
# (/docker-entrypoint-initdb.d). Creates the two login roles and their databases:
#   moca     owns `moca`                              (the Moca Studio server)
#   temporal  owns `temporal` and `temporal_visibility` (Temporal persistence)
# Neither role can create databases or roles. Passwords are read from the secret files and
# passed to psql on stdin, so they never appear in argv or the logs.
set -eu

SECRETS=${APP_SECRETS_DIR:-/run/moca-secrets}
app_password=$(cat "$SECRETS/moca-db-password")
temporal_password=$(cat "$SECRETS/temporal-db-password")

case "$app_password:$temporal_password" in
  :* | *: | *[!0-9a-f:]*)
    echo "moca-postgres: the role passwords must be lowercase hex" >&2
    exit 1
    ;;
esac

{
  # printf is a shell builtin: the passwords reach psql on stdin, never in argv.
  printf "\\set app_password '%s'\n" "$app_password"
  printf "\\set temporal_password '%s'\n" "$temporal_password"
  cat <<'SQL'
CREATE ROLE moca LOGIN PASSWORD :'app_password';
CREATE ROLE temporal LOGIN PASSWORD :'temporal_password';
CREATE DATABASE moca OWNER moca;
CREATE DATABASE temporal OWNER temporal;
CREATE DATABASE temporal_visibility OWNER temporal;
REVOKE ALL ON DATABASE moca FROM PUBLIC;
REVOKE ALL ON DATABASE temporal FROM PUBLIC;
REVOKE ALL ON DATABASE temporal_visibility FROM PUBLIC;
SQL
} | psql --no-psqlrc --set ON_ERROR_STOP=1 --quiet --username "$POSTGRES_USER" --dbname postgres

echo "moca-postgres: roles moca and temporal and their databases are ready" >&2
