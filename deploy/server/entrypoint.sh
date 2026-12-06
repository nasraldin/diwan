#!/bin/sh
# Starts the Go node (`appnode serve --external`) in Compose.
# The database password comes from a file (APP_DATABASE_PASSWORD_FILE), so it is never in the
# Compose file, `docker inspect` or the logs: DATABASE_URL is put together here, in this
# process's environment only. Postgres is on the internal network, which has no TLS.
set -eu

if [ "$#" -gt 0 ] && [ "$1" != "serve" ]; then
  echo "diwan-server: only serve can run in this image" >&2
  exit 1
fi

if [ -z "${DATABASE_URL:-}" ]; then
  : "${APP_DATABASE_PASSWORD_FILE:?set APP_DATABASE_PASSWORD_FILE or DATABASE_URL}"
  : "${APP_DATABASE_HOST:=postgres}"
  : "${APP_DATABASE_PORT:=5432}"
  : "${APP_DATABASE_USER:=diwan}"
  : "${APP_DATABASE_NAME:=diwan}"
  if [ ! -r "$APP_DATABASE_PASSWORD_FILE" ]; then
    echo "diwan-server: APP_DATABASE_PASSWORD_FILE cannot be read" >&2
    exit 1
  fi
  password=$(cat "$APP_DATABASE_PASSWORD_FILE")
  # The generated passwords are hex (deploy/secrets/secrets.sh); anything else would need
  # percent-encoding in the URL, so refuse it rather than build a wrong URL.
  case "$password" in
    "" | *[!0-9a-f]*)
      echo "diwan-server: APP_DATABASE_PASSWORD_FILE must hold a lowercase hex password" >&2
      exit 1
      ;;
  esac
  DATABASE_URL="postgres://${APP_DATABASE_USER}:${password}@${APP_DATABASE_HOST}:${APP_DATABASE_PORT}/${APP_DATABASE_NAME}?sslmode=disable"
  export DATABASE_URL
  unset password
fi

exec /usr/local/bin/appnode serve --external
