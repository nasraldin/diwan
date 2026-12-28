import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  assetFor,
  betaVersion,
  cutChangelog,
  missingReleaseAssets,
  nextVersion,
  releaseNotes,
} from "./version.mjs";

describe("nextVersion", () => {
  it("takes the largest bump over every title since the last release", () => {
    assert.equal(nextVersion("0.1.0", ["docs: a", "fix: b"]), "0.1.1");
    assert.equal(nextVersion("0.1.0", ["fix: a", "feat: b"]), "0.2.0");
    assert.equal(nextVersion("0.1.3", ["perf(x): a"]), "0.1.4");
    assert.equal(nextVersion("0.1.0", ["refactor!: a"]), "0.2.0");
    assert.equal(nextVersion("0.1.0", ["ci: a", "chore(release): 0.1.0"]), null);
    assert.equal(nextVersion("0.1.0", []), null);
  });

  it("from 1.0: a breaking change is major, a feature minor", () => {
    assert.equal(nextVersion("1.2.3", ["feat!: a"]), "2.0.0");
    assert.equal(nextVersion("1.2.3", ["feat: a"]), "1.3.0");
    assert.equal(nextVersion("1.2.3", ["fix: a"]), "1.2.4");
  });

  it("refuses a version that is not x.y.z", () => {
    assert.throws(() => nextVersion("v1.0", ["fix: a"]), /x\.y\.z/);
  });
});

describe("betaVersion", () => {
  it("uses the pending stable target and the run number for distinct prereleases", () => {
    assert.equal(betaVersion("0.1.0", ["feat: add workspace"], "42"), "0.2.0-beta.42");
    assert.equal(betaVersion("0.1.0", ["feat: add workspace"], "43"), "0.2.0-beta.43");
  });

  it("produces a beta after a documentation-only push", () => {
    assert.equal(betaVersion("1.2.3", ["docs: update setup"], "2"), "1.2.4-beta.2");
    assert.throws(() => betaVersion("1.2.3", [], "01"), /positive decimal/);
  });
});

const CHANGELOG = `# Changelog

Intro.

## Unreleased

### Added

#### Desktop app

- New thing ([#5](https://github.com/o/r/pull/5)).

### Changed

### Fixed

- A fix ([#6](https://github.com/o/r/pull/6)).

## [0.1.0] — 2026-11-20

### Added

- Old ([#1](https://github.com/o/r/pull/1)).
`;

describe("cutChangelog", () => {
  it("turns Unreleased into the version's section and leaves an empty Unreleased", () => {
    assert.equal(
      cutChangelog(CHANGELOG, "0.2.0", "2026-11-21"),
      `# Changelog

Intro.

## Unreleased

## [0.2.0] — 2026-11-21

### Added

#### Desktop app

- New thing ([#5](https://github.com/o/r/pull/5)).

### Fixed

- A fix ([#6](https://github.com/o/r/pull/6)).

## [0.1.0] — 2026-11-20

### Added

- Old ([#1](https://github.com/o/r/pull/1)).
`,
    );
  });

  it("refuses to release nothing", () => {
    const empty = CHANGELOG.replace(
      /## Unreleased[\s\S]*?(?=## \[0\.1\.0\])/,
      "## Unreleased\n\n### Added\n\n",
    );
    assert.throws(() => cutChangelog(empty, "0.2.0", "2026-11-21"), /nothing under Unreleased/);
  });
});

describe("releaseNotes", () => {
  const cut = cutChangelog(CHANGELOG, "0.2.0", "2026-11-21");
  const assets = [
    { name: "app-0.2.0-macos-arm64.dmg", platform: "macOS", arch: "arm64" },
    { name: "app-0.2.0-windows-x64-setup.exe", platform: "Windows", arch: "x64" },
  ];
  it("is the version's changelog, a download table and the checksum file", () => {
    const notes = releaseNotes(cut, "0.2.0", "o/r", assets);
    assert.ok(notes.startsWith("### Added\n"));
    assert.ok(notes.includes("- A fix ([#6]"));
    assert.ok(!notes.includes("Old ("));
    assert.ok(
      notes.includes(
        "| macOS | arm64 | [app-0.2.0-macos-arm64.dmg](https://github.com/o/r/releases/download/v0.2.0/app-0.2.0-macos-arm64.dmg) |",
      ),
    );
    assert.match(notes, /not yet tested on x64 hardware/);
    assert.match(notes, /SHA256SUMS\.txt/);
  });

  it("says nothing about x64 when there is no x64 package", () => {
    assert.doesNotMatch(releaseNotes(cut, "0.2.0", "o/r", assets.slice(0, 1)), /x64 hardware/);
  });

  it("uses Unreleased notes and the beta download URLs for a prerelease", () => {
    const notes = releaseNotes(CHANGELOG, "0.2.0-beta.42", "o/r", assets);
    assert.match(notes, /New thing/);
    assert.doesNotMatch(notes, /Old \(/);
    assert.match(notes, /releases\/download\/v0\.2\.0-beta\.42\//);
  });
});

describe("assetFor", () => {
  it("requires each desktop package and standalone node architecture", () => {
    const assets = [
      { platform: "macOS", arch: "arm64" },
      ...[
        "Windows",
        "Linux (AppImage)",
        "Linux (.deb)",
        "Node (macOS)",
        "Node (Linux)",
        "Node (Windows)",
      ].flatMap((platform) => ["x64", "arm64"].map((arch) => ({ platform, arch }))),
    ];
    assert.deepEqual(missingReleaseAssets(assets), []);
    assert.deepEqual(missingReleaseAssets(assets.slice(0, -1)), ["Node (Windows) arm64"]);
  });
  it("names each package's platform and CPU, and nothing else", () => {
    assert.deepEqual(assetFor("app-0.1.0-macos-arm64.dmg"), {
      name: "app-0.1.0-macos-arm64.dmg",
      platform: "macOS",
      arch: "arm64",
    });
    assert.equal(assetFor("app-0.1.0-windows-x64-setup.exe")?.platform, "Windows");
    assert.equal(assetFor("app-0.1.0-linux-arm64.AppImage")?.platform, "Linux (AppImage)");
    // electron-builder names x64 by each format's convention: x86_64 (AppImage), amd64 (.deb).
    assert.equal(assetFor("app-0.1.0-linux-x86_64.AppImage")?.arch, "x64");
    assert.equal(assetFor("app-0.1.0-linux-amd64.deb")?.arch, "x64");
    assert.equal(assetFor("app-0.1.0-linux-arm64.deb")?.arch, "arm64");
    assert.equal(assetFor("app-0.1.0-windows-x64-setup.exe.blockmap"), null);
    assert.equal(assetFor("latest-linux.yml"), null);
  });

  it("names the node's archives (DIW-970), x64 as amd64 in Go's names", () => {
    assert.equal(assetFor("appnode-0.2.0-linux-amd64.tar.gz"), null);
    assert.equal(assetFor("other-0.2.0-linux-amd64.tar.gz"), null);
    assert.deepEqual(assetFor("diwan-0.2.0-darwin-arm64.tar.gz"), {
      name: "diwan-0.2.0-darwin-arm64.tar.gz",
      platform: "Node (macOS)",
      arch: "arm64",
    });
    assert.equal(assetFor("diwan-0.2.0-linux-amd64.tar.gz")?.arch, "x64");
    assert.equal(assetFor("diwan-0.2.0-windows-arm64.zip")?.platform, "Node (Windows)");
    assert.equal(assetFor("diwan-0.2.0-windows-arm64.zip.cdx.json"), null);
    assert.equal(assetFor("diwan-0.2.0-darwin-arm64.zip"), null);
  });
});
