import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";

function checkout(t) {
  const cwd = mkdtempSync(join(tmpdir(), "release-test-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Release Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "core.hooksPath=" + join(cwd, "empty-hooks"),
        ...args,
      ],
      { cwd, stdio: "ignore" },
    );
  git("init", "--quiet");
  mkdirSync(join(cwd, "apps/desktop"), { recursive: true });
  for (const path of ["package.json", "apps/desktop/package.json"]) {
    writeFileSync(join(cwd, path), JSON.stringify({ version: "1.0.0" }, null, 2) + "\n");
  }
  writeFileSync(join(cwd, "CHANGELOG.md"), "# Changelog\n\n## Unreleased\n\n- First feature\n");
  git("add", ".");
  git("commit", "-qm", "chore: initial version");
  git("tag", "v1.0.0");
  return { cwd, git };
}
function run(cwd, script, ...args) {
  return spawnSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url)), ...args], {
    cwd,
    encoding: "utf8",
  });
}

it("repeats beta materialization without changing the release target or changelog", (t) => {
  const { cwd, git } = checkout(t);
  git("commit", "--allow-empty", "-qm", "feat: add a workspace");
  const original = readFileSync(join(cwd, "CHANGELOG.md"), "utf8");
  const beta = run(cwd, "prepare.mjs", "--beta", "17");
  assert.equal(beta.status, 0, beta.stderr);
  assert.equal(beta.stdout.trim(), "version=1.1.0-beta.17");
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = run(cwd, "prepare.mjs", "--materialize-beta", "1.1.0-beta.17");
    assert.equal(result.status, 0, result.stderr);
  }
  for (const path of ["package.json", "apps/desktop/package.json"])
    assert.equal(JSON.parse(readFileSync(join(cwd, path), "utf8")).version, "1.1.0-beta.17");
  assert.equal(readFileSync(join(cwd, "CHANGELOG.md"), "utf8"), original);
  const invalid = run(cwd, "prepare.mjs", "--materialize-beta", "1.1.0");
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /invalid beta version/);
});

it("rejects a missing top-level desktop version before modifying the root manifest", (t) => {
  const { cwd } = checkout(t);
  const version = "1.1.0-beta.17";
  const root = join(cwd, "package.json");
  const original = readFileSync(root, "utf8");
  writeFileSync(join(cwd, "apps/desktop/package.json"), JSON.stringify({ nested: { version } }));
  const result = run(cwd, "prepare.mjs", "--materialize-beta", version);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no top-level "version"/);
  assert.equal(readFileSync(root, "utf8"), original);
});

it("writes release notes only for a complete, consistently versioned package set", (t) => {
  const { cwd, git } = checkout(t);
  git("commit", "--allow-empty", "-qm", "fix: correct the package");
  const stable = run(cwd, "prepare.mjs", "--date", "2026-11-27");
  assert.equal(stable.status, 0, stable.stderr);
  const version = "1.0.1";
  const dir = join(cwd, "assets");
  mkdirSync(dir);
  const notes = () => run(cwd, "notes.mjs", version, "example/repo", dir);
  assert.match(notes().stderr, /missing release packages/);
  const names = [`app-${version}-macos-arm64.dmg`];
  for (const arch of ["x64", "arm64"]) {
    names.push(
      `app-${version}-windows-${arch}-setup.exe`,
      `app-${version}-linux-${arch === "x64" ? "x86_64" : arch}.AppImage`,
      `app-${version}-linux-${arch === "x64" ? "amd64" : arch}.deb`,
    );
    const goArch = arch === "x64" ? "amd64" : arch;
    for (const os of ["darwin", "linux", "windows"])
      names.push(`appnode-${version}-${os}-${goArch}.${os === "windows" ? "zip" : "tar.gz"}`);
  }
  for (const name of names) writeFileSync(join(dir, name), "fixture");
  const complete = notes();
  assert.equal(complete.status, 0, complete.stderr);
  for (const name of names) assert.ok(complete.stdout.includes(name));
  renameSync(join(dir, names[0]), join(dir, names[0].replace(version, "0.9.0")));
  assert.match(notes().stderr, /unexpected package version/);
});
