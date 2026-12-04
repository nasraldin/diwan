import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { choose, hostOs, imageKey, parseArgs, snapshotFiles } from "./plan.mjs";

const mac = { platform: "darwin", arch: "arm64" };
const defaults = { os: null, keep: false, host: false };

describe("parseArgs", () => {
  it("defaults to this machine's OS in a VM", () => {
    assert.deepEqual(parseArgs([]), { options: defaults });
  });

  it("reads --os in both forms, --keep and --host", () => {
    assert.deepEqual(parseArgs(["--os", "linux", "--keep"]).options, {
      ...defaults,
      os: "linux",
      keep: true,
    });
    assert.deepEqual(parseArgs(["--os=windows"]).options, { ...defaults, os: "windows" });
    assert.deepEqual(parseArgs(["--host"]).options, { ...defaults, host: true });
  });

  it("refuses unknown OSes and arguments, a missing --os value, and --keep with --host", () => {
    assert.match(parseArgs(["--os", "freebsd"]).error, /unknown --os freebsd/);
    assert.match(parseArgs(["--os"]).error, /unknown --os undefined/);
    assert.match(parseArgs(["--fast"]).error, /unknown argument --fast/);
    assert.match(parseArgs(["--host", "--keep"]).error, /--keep needs a VM/);
    assert.match(parseArgs(["--help"]).error, /^usage: pnpm e2e/);
  });
});

describe("choose", () => {
  it("maps Node's platform names to guest names", () => {
    assert.equal(hostOs("darwin"), "macos");
    assert.equal(hostOs("win32"), "windows");
    assert.equal(hostOs("linux"), "linux");
    assert.equal(hostOs("aix"), null);
  });

  it("runs macOS in a Tart VM on an Apple silicon Mac, by default", () => {
    assert.deepEqual(choose(mac, defaults), { mode: "vm", guest: "macos", provider: "tart" });
  });

  it("refuses a macOS VM anywhere but an Apple silicon Mac", () => {
    for (const host of [
      { platform: "darwin", arch: "x64" },
      { platform: "linux", arch: "x64" },
      { platform: "win32", arch: "x64" },
    ]) {
      assert.match(choose(host, { ...defaults, os: "macos" }).error, /Apple silicon Mac/);
    }
  });

  it("runs Linux in a QEMU VM from any host", () => {
    for (const host of [
      mac,
      { platform: "linux", arch: "x64" },
      { platform: "win32", arch: "x64" },
    ]) {
      assert.deepEqual(choose(host, { ...defaults, os: "linux" }), {
        mode: "vm",
        guest: "linux",
        provider: "qemu",
      });
    }
  });

  it("runs Windows in a QEMU VM from any host", () => {
    for (const host of [
      mac,
      { platform: "linux", arch: "x64" },
      { platform: "win32", arch: "arm64" },
    ]) {
      assert.deepEqual(choose(host, { ...defaults, os: "windows" }), {
        mode: "vm",
        guest: "windows",
        provider: "qemu",
      });
    }
  });

  it("runs on the host only when asked, and only for the host's own OS", () => {
    assert.deepEqual(choose(mac, { ...defaults, host: true }), { mode: "host", guest: "macos" });
    assert.match(
      choose(mac, { ...defaults, host: true, os: "linux" }).error,
      /--host runs on this macos machine/,
    );
  });

  it("refuses an unknown host OS", () => {
    assert.match(
      choose({ platform: "aix", arch: "ppc64" }, defaults).error,
      /unsupported host OS aix/,
    );
  });
});

await describe("imageKey", () => {
  const parts = {
    base: "macos-runner-base",
    nvmrc: "26.13.0\n",
    packageManager: "pnpm@12.18.0",
    lockfile: "lock",
    vendorManifest: "manifest",
    recipe: "1",
    installTools: "install Node",
    warmCaches: "prepare dependencies",
  };

  it("is stable, and ignores the .nvmrc's trailing newline", () => {
    assert.equal(imageKey(parts), imageKey({ ...parts, nvmrc: "26.13.0" }));
    assert.match(imageKey(parts), /^[0-9a-f]{12}$/);
  });

  it("changes with anything the image caches", () => {
    for (const field of Object.keys(parts)) {
      assert.notEqual(imageKey({ ...parts, [field]: `${parts[field]}x` }), imageKey(parts), field);
    }
  });

  it("does not run parts together", () => {
    assert.notEqual(
      imageKey({ ...parts, lockfile: "ab", vendorManifest: "c" }),
      imageKey({ ...parts, lockfile: "a", vendorManifest: "bc" }),
    );
  });
});

describe("snapshotFiles", () => {
  it("keeps listed files once and drops tracked files deleted in the working tree", () => {
    assert.deepEqual(snapshotFiles("a\0b\0c\0b\0", "b\0"), ["a", "c"]);
  });

  it("leaves screenshot output for the guest to produce", () => {
    const outputs = "apps/desktop/e2e/screenshots/";
    const fixture = "docs/user-guide/images/home.jpg";
    const test = "apps/desktop/e2e/shell.e2e.test.ts";
    const listed = [fixture, outputs + "home.jpg", outputs + "nested/run.jpg", test, ""];
    assert.deepEqual(snapshotFiles(listed.join("\0"), ""), [fixture, test]);
  });

  it("keeps names with spaces and newlines exactly", () => {
    assert.deepEqual(snapshotFiles("a b\0c\nd\0", ""), ["a b", "c\nd"]);
  });
});
