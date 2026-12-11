#!/usr/bin/env bash
# Normalize an Electron report from either platform to repository-relative source paths.
set -euo pipefail
report=${1:?path to the Electron LCOV report is required}
test -s "$report"

awk -F, '
  { sub(/\r$/, "") }
  /^SF:/ {
    gsub(/\\/, "/")
    renderer = index($0, "SF:src/renderer/") == 1
    ui = index($0, "SF:../../packages/ui/src/") == 1
    wizard = $0 == "SF:src/renderer/screens/new-project-steps.tsx"
    if (ui) sub(/^SF:\.\.\/\.\.\//, "SF:")
    else sub(/^SF:/, "SF:apps/desktop/")
  }
  /^DA:/ && $2 > 0 {
    if (renderer) renderer_covered = 1
    if (ui) ui_covered = 1
    if (wizard) wizard_covered = 1
  }
  { print }
  END {
    if (!renderer_covered || !ui_covered || !wizard_covered) {
      print "Electron report is missing executed renderer, shared UI, or project wizard lines" > "/dev/stderr"
      exit 1
    }
  }
' "$report"
