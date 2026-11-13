#!/usr/bin/env bash
# Scan one container image with Trivy (vuln + misconfig). Scaffold for when
# Compose/desktop images are published as release artifacts — do not run this
# against the working tree for lockfile vulns (osv-scanner + pnpm audit cover
# those). Optional: pass a path as the second argument for `trivy config`
# (IaC / Dockerfile misconfig only).
#
# Usage:
#   .github/scripts/trivy-scan-image.sh <image-ref> [config-dir]
#
# Environment:
#   TRIVY_VERSION — optional pin override (default in install-trivy.sh)
#   TRIVY_SEVERITY — default HIGH,CRITICAL
#   TRIVY_EXIT_CODE — default 1 (fail the job on findings at that severity)
set -euo pipefail

image=${1:?usage: trivy-scan-image.sh <image-ref> [config-dir]}
config_dir=${2:-}

root=$(cd "$(dirname "$0")/../.." && pwd)
bin=$(bash "$root/.github/scripts/install-trivy.sh")
export PATH="$bin:$PATH"

severity=${TRIVY_SEVERITY:-HIGH,CRITICAL}
exit_code=${TRIVY_EXIT_CODE:-1}

trivy version

# Image: OS + app vulns and image/Dockerfile misconfig inside the image.
# Secrets scanner off: gitleaks already covers the repository history.
trivy image \
  --scanners vuln,misconfig \
  --severity "$severity" \
  --exit-code "$exit_code" \
  --ignore-unfixed \
  "$image"

if [ -n "$config_dir" ]; then
  # IaC / Dockerfile / Compose misconfig without re-scanning lockfile vulns.
  trivy config \
    --severity "$severity" \
    --exit-code "$exit_code" \
    "$config_dir"
fi
