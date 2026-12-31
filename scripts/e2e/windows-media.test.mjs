import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { test } from "node:test";

test(
  "turns the Pro edition into a reusable FAT image and removes partial output on failure",
  {
    skip: process.platform !== "linux",
  },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), "diwan-windows-media-"));
    const bin = join(root, "bin");
    const env = { PATH: process.env.PATH, E2E_HOME: process.env.E2E_HOME };
    process.env.PATH = bin + ":/usr/bin:/bin";
    process.env.E2E_HOME = root;
    t.after(() => {
      for (const [key, value] of Object.entries(env)) {
        if (value === undefined) Reflect.deleteProperty(process.env, key);
        else process.env[key] = value;
      }
      rmSync(root, { recursive: true, force: true });
    });

    mkdirSync(bin);
    const command = (name, script) =>
      writeFileSync(join(bin, name), "#!/bin/sh\nset -eu\n" + script, { mode: 0o700 });
    command(
      "7zz",
      [
        'into="${3#-o}"',
        'mkdir -p "$into/sources" "$into/efi"',
        'printf wim > "$into/sources/install.wim"',
        'printf efi > "$into/efi/bootx64.efi"',
      ].join("\n"),
    );
    command(
      "wimlib-imagex",
      [
        'if [ "$1" = export ]; then',
        '  test "$3" = "Windows 11 Pro"',
        '  cp "$2" "$4"',
        "else",
        '  test "$4" = 3800',
        '  cp "$2" "$3"',
        "fi",
      ].join("\n"),
    );
    command("truncate", 'test "$1" = -s\nprintf image > "$3"\n');
    const notice = 'test -s "$MTOOLSRC"\nprintf "%s\\n" "$*" >> "$E2E_HOME/fat-commands"\n';
    command("mpartition", notice);
    command("mformat", notice);
    command("mcopy", notice);

    const { windowsMedia } = await import("./windows-media.mjs");
    const iso = join(root, "source.iso");
    writeFileSync(iso, "media fixture");
    const media = windowsMedia(iso, "a".repeat(64));
    assert.equal(readFileSync(media, "utf8"), "image");
    assert.equal(windowsMedia(iso, "a".repeat(64)), media);
    const use = readFileSync(join(root, "fat-commands"), "utf8");
    assert.match(use, /-I x:\n-c -T 0x0c -b 2048 x:\n-F -v WINSETUP x:\n/);
    assert.match(use, /windows-media\/files\/sources x:\//);
    assert.deepEqual(readdirSync(join(root, "tmp")), []);
    assert.deepEqual(readdirSync(join(root, "downloads")), [basename(media)]);

    command("mcopy", "exit 7\n");
    assert.throws(() => windowsMedia(iso, "b".repeat(64)), /mcopy .* failed \(exit 7\)/);
    assert.deepEqual(readdirSync(join(root, "downloads")), [basename(media)]);
    assert.deepEqual(readdirSync(join(root, "tmp")), []);
  },
);

test(
  "exports the Windows Pro image and preserves the EFI boot path on FAT32",
  { skip: process.platform !== "darwin" || process.env.E2E_TEST_NATIVE_MEDIA !== "1" },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), "diwan-native-windows-media-"));
    const previousHome = process.env.E2E_HOME;
    process.env.E2E_HOME = join(root, "state");
    t.after(() => {
      if (previousHome === undefined) delete process.env.E2E_HOME;
      else process.env.E2E_HOME = previousHome;
      rmSync(root, { recursive: true, force: true });
    });

    const run = (command, args) =>
      execFileSync(command, args, { encoding: "utf8", timeout: 20_000 });
    const tree = join(root, "iso");
    const edition = join(root, "edition");
    const contents = join(edition, "edition.txt");
    const wim = join(tree, "sources", "install.wim");
    const fixtureBoot = "EFI boot path fixture";
    mkdirSync(edition);
    mkdirSync(join(tree, "sources"), { recursive: true });
    mkdirSync(join(tree, "efi", "boot"), { recursive: true });
    writeFileSync(join(tree, "efi", "boot", "bootaa64.efi"), fixtureBoot);
    writeFileSync(contents, "Home");
    run("wimlib-imagex", ["capture", edition, wim, "Windows 11 Home", "--quiet"]);
    writeFileSync(contents, "Pro");
    run("wimlib-imagex", ["append", edition, wim, "Windows 11 Pro", "--quiet"]);
    const iso = join(root, "test.iso");
    run("hdiutil", [
      "makehybrid",
      "-iso",
      "-joliet",
      "-default-volume-name",
      "DIWANTESTMEDIA",
      "-o",
      iso,
      tree,
    ]);

    const { windowsMedia } = await import("./windows-media.mjs");
    const sha256 = createHash("sha256").update(readFileSync(iso)).digest("hex");
    const image = windowsMedia(iso, sha256);
    assert.equal(windowsMedia(iso, sha256), image);
    const fatPartition = `${image}@@${2048 * 512}`;
    const split = join(root, "install.swm");
    const boot = join(root, "bootaa64.efi");
    run("mcopy", ["-i", fatPartition, "::/sources/install.swm", split]);
    run("mcopy", ["-i", fatPartition, "::/efi/boot/bootaa64.efi", boot]);
    assert.equal(readFileSync(boot, "utf8"), fixtureBoot);
    const manifest = run("wimlib-imagex", ["info", split]);
    assert.match(manifest, /Image Count:\s+1/u);
    assert.match(manifest, /Name:\s+Windows 11 Pro/u);
    assert.doesNotMatch(manifest, /Windows 11 Home/u);
  },
);
