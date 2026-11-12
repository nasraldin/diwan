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
#   COSIGN_YES=1 — required for keyless (OIDC) signing in CI
#   COSIGN_PRIVATE_KEY — optional; when set, signs with that key instead of keyless
#
# Writes:
#   <out-dir>/<artifact-basename>.cdx.json
#   <out-dir>/<artifact-basename>.cdx.json.sig  (and .pem / .bundle per Cosign mode)
#   <out-dir>/<artifact-basename>.sig
set -euo pipefail

artifact=${1:?usage: sbom-and-sign.sh <artifact-path> [out-dir]}
if [ ! -f "$artifact" ]; then
  echo "artifact not found: $artifact" >&2
  exit 1
fi

out=${2:-$(dirname "$artifact")}
mkdir -p "$out"

root=$(cd "$(dirname "$0")/../.." && pwd)
# shellcheck source=/dev/null
bin=$(bash "$root/.github/scripts/install-release-tools.sh")
export PATH="$bin:$PATH"

base=$(basename "$artifact")
sbom="$out/${base}.cdx.json"

syft version
cosign version

# SBOM of the artifact itself (not the whole repository tree).
syft scan "file:${artifact}" -o "cyclonedx-json=${sbom}"

sign() {
  local target=$1
  if [ -n "${COSIGN_PRIVATE_KEY:-}" ]; then
    cosign sign-blob --yes --key "$COSIGN_PRIVATE_KEY" \
      --output-signature "${target}.sig" \
      --output-certificate "${target}.pem" \
      "$target"
  else
    # Keyless (Sigstore). Needs an OIDC identity in GitHub Actions (id-token: write).
    COSIGN_YES=1 cosign sign-blob --yes \
      --output-signature "${target}.sig" \
      --output-certificate "${target}.pem" \
      --bundle "${target}.bundle" \
      "$target"
  fi
}

sign "$artifact"
sign "$sbom"

echo "SBOM: $sbom"
echo "Signed: $artifact and $sbom"
