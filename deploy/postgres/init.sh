#!/bin/sh
# Runs once, when the postgres image initialises an empty data folder
# (/docker-entrypoint-initdb.d). Creates the two login roles and their databases:
#   diwan     owns `diwan`                              (the Diwan server)
#   temporal  owns `temporal` and `temporal_visibility` (Temporal persistence)
# Neither role can create databases or roles. Passwords are read from the secret files and
# passed to psql on stdin, so they never appear in argv or the logs.
set -eu

SECRETS=${DIWAN_SECRETS_DIR:-/run/diwan-secrets}
diwan_password=$(cat "$SECRETS/diwan-db-password")
temporal_password=$(cat "$SECRETS/temporal-db-password")

case "$diwan_password:$temporal_password" in
  :* | *: | *[!0-9a-f:]*)
    echo "diwan-postgres: the role passwords must be lowercase hex" >&2
    exit 1
    ;;
esac

{
  # printf is a shell builtin: the passwords reach psql on stdin, never in argv.
  printf "\\set diwan_password '%s'\n" "$diwan_password"
  printf "\\set temporal_password '%s'\n" "$temporal_password"
  cat <<'SQL'
CREATE ROLE diwan LOGIN PASSWORD :'diwan_password';
CREATE ROLE temporal LOGIN PASSWORD :'temporal_password';
CREATE DATABASE diwan OWNER diwan;
CREATE DATABASE temporal OWNER temporal;
CREATE DATABASE temporal_visibility OWNER temporal;
REVOKE ALL ON DATABASE diwan FROM PUBLIC;
REVOKE ALL ON DATABASE temporal FROM PUBLIC;
REVOKE ALL ON DATABASE temporal_visibility FROM PUBLIC;
SQL
} | psql --no-psqlrc --set ON_ERROR_STOP=1 --quiet --username "$POSTGRES_USER" --dbname postgres

echo "diwan-postgres: roles diwan and temporal and their databases are ready" >&2
