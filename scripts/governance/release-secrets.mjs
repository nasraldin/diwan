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

/**
 * One problem per workflow other than the release one that can reach a signing secret: by name
 * (GitHub secret names ignore case), all secrets at once (`toJSON(secrets)`), a computed name
 * (`secrets[...]` with no literal), or `secrets: inherit` into a reusable workflow. Advisory: a
 * branch can change any workflow, which the design accepts while only the owner pushes.
 */
export function secretsOutsideRelease(files) {
  const problems = [];
  const wholesale = [
    [/toJSON\s*\(\s*secrets\s*\)/i, "all secrets (toJSON(secrets))"],
    [/^[^\S\r\n]*secrets\s*:\s*inherit\b/im, "every secret (secrets: inherit)"],
  ];
  for (const { path, text } of files) {
    if (path === RELEASE_WORKFLOW) continue;
    for (const name of RELEASE_SECRETS) {
      const named = new RegExp(
        String.raw`secrets\s*(\.\s*${name}\b|\[\s*['"]${name}['"]\s*\])`,
        "i",
      );
      if (named.test(text)) {
        problems.push(
          `${path}: names the signing secret ${name}; only ${RELEASE_WORKFLOW} may (DIW-927)`,
        );
      }
    }
    const computed = text.matchAll(/secrets\s*\[/gi).some((reference) => {
      const accessor = text.slice(reference.index + reference[0].length).trimStart();
      return !accessor.startsWith("'") && !accessor.startsWith('"');
    });
    if (computed) {
      problems.push(
        `${path}: reaches a secret by a computed name (secrets[...]); only ${RELEASE_WORKFLOW} may (DIW-927)`,
      );
    }
    for (const [pattern, what] of wholesale) {
      if (pattern.test(text)) {
        problems.push(`${path}: reaches ${what}; only ${RELEASE_WORKFLOW} may (DIW-927)`);
      }
    }
  }
  return problems;
}
