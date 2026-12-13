// Checks on a pull request, beyond the repository-wide ones in check.mjs: a user-facing change
// adds its CHANGELOG.md line (DIW-926), or says in the PR body why none is needed; a change to
// what a user guide page describes updates the page or its screenshots (DIW-928). check.mjs runs
// these when CI gives it the pull request (PR_TITLE, PR_BODY, PR_BASE).
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, matchesGlob } from "node:path";

/** Compare the checked-out change with its real Git base. */
export function checkRepositoryPullRequest({ root, gitPath, title, body, base }) {
  const options = { cwd: root, encoding: "utf8" };
  // Fail closed: without a base commit to compare with, every line would look new.
  const verified = spawnSync(
    gitPath,
    ["rev-parse", "--verify", "--quiet", "--end-of-options", `${base}^{commit}`],
    options,
  );
  if (verified.status !== 0) {
    return [
      `CHANGELOG.md: PR_BASE ("${base}") is not a commit here, so the pull request's changelog lines cannot be checked`,
    ];
  }

  const commit = verified.stdout.trim();
  let baseChangelog = "";
  try {
    baseChangelog = execFileSync(gitPath, ["show", `${commit}:CHANGELOG.md`], {
      ...options,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    // No CHANGELOG.md at the base: every line in this one is new.
  }
  const changelogPath = join(root, "CHANGELOG.md");
  const headChangelog = existsSync(changelogPath) ? readFileSync(changelogPath, "utf8") : "";
  const problems = checkChangelog({ title, body, baseChangelog, headChangelog });
  const sourcesPath = join(root, "docs/user-guide/sources.json");
  if (existsSync(sourcesPath)) {
    const changedFiles = execFileSync(
      gitPath,
      ["diff", "--name-only", "-z", commit, "HEAD"],
      options,
    )
      .split("\0")
      .filter((path) => path !== "");
    const sources = JSON.parse(readFileSync(sourcesPath, "utf8"));
    problems.push(...checkGuide({ body, changedFiles, sources }));
  }
  return problems;
}

/** The version bump a squash title releases: `feat` or `!` minor, `fix` or `perf` patch. */
export function releaseType(title) {
  const match = /^(\w+)(\([^)]*\))?(!)?: /.exec(title);
  if (match === null) return null;
  const [, type, , breaking] = match;
  if (breaking === "!" || type === "feat") return "minor";
  if (type === "fix" || type === "perf") return "patch";
  return null;
}

/** The bullet lines under `## Unreleased`, whatever heading they sit under. */
export function unreleasedLines(changelog) {
  const lines = changelog.split("\n");
  const start = lines.findIndex((line) => /^## Unreleased\s*$/.test(line));
  if (start === -1) return [];
  const found = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    if (line.startsWith("- ")) found.push(line);
  }
  return found;
}

/** The text outside fenced code blocks, then outside HTML comments. */
function prose(text) {
  let fenced = false;
  let result = text
    .split("\n")
    .filter((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        fenced = !fenced;
        return false;
      }
      return !fenced;
    })
    .join("\n");
  let previous;
  do {
    previous = result;
    result = result.replace(/<!--[\s\S]*?-->/g, "");
  } while (result !== previous);
  return result;
}

const WAIVERS = { Changelog: "not needed", "User guide": "not affected" };

/** The reason a PR body gives on its `<label>: <phrase> — <reason>` line, or null. */
export function waiver(body, label) {
  const pattern = new RegExp(`^${label}: ${WAIVERS[label]} — (.*)$`, "m");
  const reason = pattern.exec(prose(body))?.[1]?.trim() ?? "";
  return reason === "" || reason === "<reason>" ? null : reason;
}

/** A line ends with its pull request link(s): `… ([#12](…/pull/12)).` */
const PR_LINK = /\[#\d+\]\(https:\/\/github\.com\/[^/]+\/[^/]+\/pull\/\d+\)\)\.?$/;

/** The lines under Unreleased in `head` that are not in `base` (each counted once). */
function added(base, head) {
  const left = unreleasedLines(base);
  return unreleasedLines(head).filter((line) => {
    const at = left.indexOf(line);
    if (at === -1) return true;
    left.splice(at, 1);
    return false;
  });
}

/** Problems with a pull request's changelog lines; empty when there are none. */
export function checkChangelog({ title, body, baseChangelog, headChangelog }) {
  const errors = [];
  const fresh = added(baseChangelog, headChangelog);
  for (const line of fresh.filter((line) => !PR_LINK.test(line))) {
    errors.push(`CHANGELOG.md: a new line must end with its pull request's link: ${line}`);
  }
  if (releaseType(title) !== null && fresh.length === 0 && waiver(body, "Changelog") === null) {
    errors.push(
      `CHANGELOG.md: "${title}" changes what users get; add its line under ## Unreleased (docs/16 §2), or say why none is needed in the PR body: "Changelog: not needed — <reason>"`,
    );
  }
  return errors;
}

/**
 * Problems with a pull request's user guide pages (DIW-928): each page in `sources`
 * (docs/user-guide/sources.json) whose code changed while neither the page nor one of its
 * screenshots did. `User guide: not affected — <reason>` in the body clears them.
 */
export function checkGuide({ body, changedFiles, sources }) {
  if (waiver(body, "User guide") !== null) return [];
  const changed = new Set(changedFiles);
  const errors = [];
  for (const [page, { paths, images }] of Object.entries(sources)) {
    const pagePath = `docs/user-guide/${page}`;
    const imagePaths = images.map((image) => `docs/user-guide/${image}`);
    const touched = changedFiles.filter((file) => paths.some((glob) => matchesGlob(file, glob)));
    if (touched.length === 0) continue;
    if (changed.has(pagePath) || imagePaths.some((image) => changed.has(image))) continue;
    errors.push(
      `${pagePath} describes ${touched.join(", ")}, which changed: update the page or its screenshots (${imagePaths.join(", ")}), or say why not in the PR body: "User guide: not affected — <reason>"`,
    );
  }
  return errors;
}
