#!/bin/sh
# Runs once, when the postgres image initialises an empty data folder
# (/docker-entrypoint-initdb.d). The application owns only its own database.
# Pass its password to psql on stdin so it stays out of argv and logs.
set -eu

SECRETS=${APP_SECRETS_DIR:-/run/diwan-secrets}
app_password=$(cat "$SECRETS/diwan-db-password")

case "$app_password" in
  "" | *[!0-9a-f]*)
    echo "diwan-postgres: the role password must be lowercase hex" >&2
    exit 1
    ;;
esac

{
  # printf is a shell builtin: the password reaches psql on stdin, never in argv.
  printf "\\set app_password '%s'\n" "$app_password"
  cat <<'SQL'
CREATE ROLE diwan LOGIN PASSWORD :'app_password';
CREATE DATABASE diwan OWNER diwan;
REVOKE ALL ON DATABASE diwan FROM PUBLIC;
SQL
} | psql --no-psqlrc --set ON_ERROR_STOP=1 --quiet --username "$POSTGRES_USER" --dbname postgres

echo "diwan-postgres: role and database ready" >&2
