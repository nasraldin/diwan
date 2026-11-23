// The release's version, changelog section and notes (DIW-927), from the squash titles merged
// since the last tag and CHANGELOG.md. Used by prepare.mjs and notes.mjs in the release workflow.
import { releaseType } from "../governance/pull-request.mjs";

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

/** The version after `current` for these squash titles, or null when none releases. */
export function nextVersion(current, titles) {
  const match = SEMVER.exec(current);
  if (match === null) throw new Error(`version ${current} is not x.y.z`);
  const [major, minor, patch] = match.slice(1).map(Number);
  const breaking = titles.some((title) => /^\w+(\([^)]*\))?!: /.test(title));
  const types = titles.map(releaseType);
  if (major >= 1 && breaking) return `${major + 1}.0.0`;
  // Below 1.0, a breaking change bumps the minor version (releaseType says "minor" for `!`).
  if (types.includes("minor")) return `${major}.${minor + 1}.0`;
  if (types.includes("patch")) return `${major}.${minor}.${patch + 1}`;
  return null;
}

/** Splits CHANGELOG.md around `## Unreleased`: before it, its body, and from the next `## ` on. */
function split(text) {
  const start = text.indexOf("\n## Unreleased\n");
  if (start === -1) throw new Error("CHANGELOG.md has no ## Unreleased section");
  const bodyStart = start + "\n## Unreleased\n".length;
  const next = text.indexOf("\n## ", bodyStart);
  const end = next === -1 ? text.length : next + 1;
  return {
    head: text.slice(0, bodyStart),
    body: text.slice(bodyStart, end),
    tail: text.slice(end),
  };
}

/** A section's text without headings that have no bullet under them. */
function dropEmptyHeadings(body) {
  const blocks = body.split(/\n(?=#{3,6} )/);
  const level = (block) => /^(#{3,6}) /.exec(block)?.[1].length ?? 0;
  const kept = blocks.filter((block, index) => {
    if (level(block) === 0) return block.trim() !== "";
    if (/^- /m.test(block)) return true;
    // A heading with no bullets of its own stays only if a deeper heading after it has some.
    for (const later of blocks.slice(index + 1)) {
      if (level(later) <= level(block)) break;
      if (/^- /m.test(later)) return true;
    }
    return false;
  });
  return kept.map((block) => block.trim()).join("\n\n");
}

/** CHANGELOG.md with Unreleased turned into `## [version] — date` and an empty Unreleased. */
export function cutChangelog(text, version, date) {
  const { head, body, tail } = split(text);
  const content = dropEmptyHeadings(body);
  if (!/^- /m.test(content)) throw new Error("nothing under Unreleased to release");
  return `${head}\n## [${version}] — ${date}\n\n${content}\n\n${tail}`;
}

/** The release notes: the version's changelog section, the download table, the checksums. */
export function releaseNotes(text, version, repo, assets) {
  const heading = `## [${version}] — `;
  const start = text.indexOf(heading);
  if (start === -1) throw new Error(`CHANGELOG.md has no section for ${version}`);
  const from = text.indexOf("\n", start) + 1;
  const next = text.indexOf("\n## ", from);
  const section = text.slice(from, next === -1 ? text.length : next).trim();
  const base = `https://github.com/${repo}/releases/download/v${version}`;
  const rows = assets.map(
    ({ name, platform, arch }) => `| ${platform} | ${arch} | [${name}](${base}/${name}) |`,
  );
  const lines = [
    section,
    "",
    "## Download",
    "",
    "| Platform | CPU | File |",
    "|---|---|---|",
    ...rows,
    "",
  ];
  if (assets.some(({ platform, arch }) => arch === "x64" && platform !== "macOS")) {
    lines.push("The x64 packages are built but not yet tested on x64 hardware.", "");
  }
  lines.push(`Checksums: [SHA256SUMS.txt](${base}/SHA256SUMS.txt)`);
  return `${lines.join("\n")}\n`;
}

/** What a release file is for, from its name; null for anything that is not a package. */
export function assetFor(name) {
  const patterns = [
    [/-macos-(arm64|x64)\.dmg$/, "macOS"],
    [/-windows-(arm64|x64)-setup\.exe$/, "Windows"],
    [/-linux-(arm64|x86_64)\.AppImage$/, "Linux (AppImage)"],
    [/-linux-(arm64|amd64)\.deb$/, "Linux (.deb)"],
    // The node, the headless service (DIW-970): one archive per system and CPU.
    [/^appnode-[^/]+-darwin-(arm64|amd64)\.tar\.gz$/, "Node (macOS)"],
    [/^appnode-[^/]+-linux-(arm64|amd64)\.tar\.gz$/, "Node (Linux)"],
    [/^appnode-[^/]+-windows-(arm64|amd64)\.zip$/, "Node (Windows)"],
  ];
  for (const [pattern, platform] of patterns) {
    const match = pattern.exec(name);
    // x86_64 (AppImage) and amd64 (.deb) are electron-builder's names for x64 in those formats.
    if (match !== null) {
      return { name, platform, arch: ["x86_64", "amd64"].includes(match[1]) ? "x64" : match[1] };
    }
  }
  return null;
}
