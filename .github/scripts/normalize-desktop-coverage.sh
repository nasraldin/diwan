#!/usr/bin/env bash
# Normalize an Electron report from a native platform to repository-relative source paths.
set -euo pipefail
report=${1:?path to the Electron LCOV report is required}
test -s "$report"

awk -F, '
  FILENAME == ARGV[1] {
    if (/page = <AgentsScreen[[:space:]]/) agents_line = FNR
    if (/page = <SystemScreen[[:space:]]/) system_line = FNR
    next
  }
  FILENAME == ARGV[2] {
    if (/pendingWorkspace.current = null;/) deferred_workspace_line = FNR
    next
  }
  { sub(/\r$/, "") }
  /^SF:/ {
    gsub(/\\/, "/")
    renderer = index($0, "SF:src/renderer/") == 1
    ui = index($0, "SF:../../packages/ui/src/") == 1
    wizard = $0 == "SF:src/renderer/screens/new-project-steps.tsx"
    app = $0 == "SF:src/renderer/app.tsx"
    first_run = $0 == "SF:src/renderer/first-run/use-first-run.ts"
    if (ui) sub(/^SF:\.\.\/\.\.\//, "SF:")
    else sub(/^SF:/, "SF:apps/desktop/")
  }
  /^DA:/ && $2 > 0 {
    if (renderer) renderer_covered = 1
    if (ui) ui_covered = 1
    if (wizard) wizard_covered = 1
    if (app && $1 == "DA:" agents_line) agents_covered = 1
    if (app && $1 == "DA:" system_line) system_covered = 1
    if (first_run && $1 == "DA:" deferred_workspace_line) deferred_workspace_covered = 1
  }
  { print }
  END {
    if (!renderer_covered || !ui_covered || !wizard_covered) {
      print "Electron report is missing executed renderer, shared UI, or project wizard lines" > "/dev/stderr"
      exit 1
    }
    if (!agents_covered || !system_covered) {
      print "Electron report is missing executed Agents or System route lines" > "/dev/stderr"
      exit 1
    }
    if (!deferred_workspace_covered) {
      print "Electron report is missing the executed deferred workspace submission" > "/dev/stderr"
      exit 1
    }
  }
' apps/desktop/src/renderer/app.tsx apps/desktop/src/renderer/first-run/use-first-run.ts "$report"
