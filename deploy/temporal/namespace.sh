#!/bin/sh
# Waits for the Temporal cluster to be healthy, then makes sure the namespace Diwan's workflows
# use exists, with the workflow-history retention of docs/03 §4 (30 days). Safe to run again.
# Both are fixed by the docs, not settings.
set -eu

: "${TEMPORAL_ADDRESS:=temporal:7233}"
DIWAN_TEMPORAL_NAMESPACE=default
DIWAN_TEMPORAL_RETENTION=30d

tries=0
until temporal operator cluster health --address "$TEMPORAL_ADDRESS" >/dev/null 2>&1; do
  tries=$((tries + 1))
  if [ "$tries" -ge 60 ]; then
    echo "temporal-namespace: Temporal did not become healthy at $TEMPORAL_ADDRESS" >&2
    exit 1
  fi
  sleep 2
done

if temporal operator namespace describe --address "$TEMPORAL_ADDRESS" \
  --namespace "$DIWAN_TEMPORAL_NAMESPACE" >/dev/null 2>&1; then
  # It may have been made by an earlier start or by Temporal itself: set the retention anyway.
  temporal operator namespace update --address "$TEMPORAL_ADDRESS" \
    --namespace "$DIWAN_TEMPORAL_NAMESPACE" --retention "$DIWAN_TEMPORAL_RETENTION" >/dev/null
  echo "temporal-namespace: $DIWAN_TEMPORAL_NAMESPACE exists, retention $DIWAN_TEMPORAL_RETENTION" >&2
  exit 0
fi
temporal operator namespace create --address "$TEMPORAL_ADDRESS" \
  --namespace "$DIWAN_TEMPORAL_NAMESPACE" --retention "$DIWAN_TEMPORAL_RETENTION"
echo "temporal-namespace: created $DIWAN_TEMPORAL_NAMESPACE" >&2
