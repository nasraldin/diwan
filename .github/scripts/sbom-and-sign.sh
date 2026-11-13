#!/usr/bin/env bash
# Generate a CycloneDX SBOM for one release artifact and sign both with Cosign.
# Scaffold for the first distributed build (secure-development §4). Wire this into
# the packaging workflow when a release artifact path exists; do not run it on
# every pull request.
#
# Usage:
#   .github/scripts/sbom-and-sign.sh <artifact-path> [out-dir]
#
# Environment:
#   SYFT_VERSION / COSIGN_VERSION — optional pin overrides (defaults in install-release-tools.sh)
#   COSIGN_PRIVATE_KEY — optional; when set, signs with that key instead of keyless OIDC
#
# Writes (Cosign v3 bundle format — see sigstore/cosign v3.1 docs):
#   <out-dir>/<artifact-basename>.cdx.json
#   <out-dir>/<artifact-basename>.sigstore.json
#   <out-dir>/<artifact-basename>.cdx.json.sigstore.json
set -euo pipefail

artifact=${1:?usage: sbom-and-sign.sh <artifact-path> [out-dir]}
if [ ! -f "$artifact" ]; then
  echo "artifact not found: $artifact" >&2
  exit 1
fi

out=${2:-$(dirname "$artifact")}
mkdir -p "$out"

root=$(cd "$(dirname "$0")/../.." && pwd)
bin=$(bash "$root/.github/scripts/install-release-tools.sh")
export PATH="$bin:$PATH"

base=$(basename "$artifact")
sbom="$out/${base}.cdx.json"

syft version
cosign version

# SBOM of the artifact itself (not the whole repository tree).
# Syft 1.57: syft scan file:<path> -o cyclonedx-json=<file>
syft scan "file:${artifact}" -o "cyclonedx-json=${sbom}"

sign() {
  local target=$1
  local bundle="${target}.sigstore.json"
  # Cosign v3: --bundle is the supported output; detached --output-signature /
  # --output-certificate are deprecated and removed from the v3.1 CLI surface.
  if [ -n "${COSIGN_PRIVATE_KEY:-}" ]; then
    cosign sign-blob --yes --key "$COSIGN_PRIVATE_KEY" --bundle "$bundle" "$target"
  else
    # Keyless (Sigstore). Needs an OIDC identity in GitHub Actions (id-token: write).
    cosign sign-blob --yes --bundle "$bundle" "$target"
  fi
}

sign "$artifact"
sign "$sbom"

echo "SBOM: $sbom"
echo "Signed bundles: ${artifact}.sigstore.json and ${sbom}.sigstore.json"
