// The signing secrets (DIW-927) are repository secrets while the repository is private, so any
// workflow could read them: only the release workflow, whose signing job runs on main, may name
// them. check.mjs runs this over .github/workflows.

export const RELEASE_SECRETS = [
  "CSC_LINK",
  "CSC_KEY_PASSWORD",
  "APPLE_API_KEY",
  "APPLE_API_KEY_ID",
  "APPLE_API_ISSUER",
  "MACOS_PROVISIONING_PROFILE",
];
const RELEASE_WORKFLOW = ".github/workflows/release.yml";

/** One problem per workflow other than the release one that names a signing secret. */
export function secretsOutsideRelease(files) {
  const problems = [];
  for (const { path, text } of files) {
    if (path === RELEASE_WORKFLOW) continue;
    for (const name of RELEASE_SECRETS) {
      if (new RegExp(`secrets\\s*(\\.\\s*${name}\\b|\\[\\s*['"]${name}['"]\\s*\\])`).test(text)) {
        problems.push(
          `${path}: names the signing secret ${name}; only ${RELEASE_WORKFLOW} may (DIW-927)`,
        );
      }
    }
  }
  return problems;
}
