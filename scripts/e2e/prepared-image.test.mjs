import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buffer } from "node:stream/consumers";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { collectScreenshots, preparedImage, systemTar } from "./run.mjs";

it("reuses a warm guest and rebuilds it when the installation recipe changes", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "image-recipe-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync("git", ["init", "--quiet", root]);
  mkdirSync(join(root, "apps/desktop/src/vendor"), { recursive: true });
  mkdirSync(join(root, "apps/desktop/e2e/screenshots"), { recursive: true });
  for (const file of [
    ".nvmrc",
    "pnpm-lock.yaml",
    "apps/desktop/src/vendor/manifest.ts",
    "apps/desktop/e2e/screenshots/stale.jpg",
  ])
    writeFileSync(join(root, file), "fixture");
  const names = new Set(["base"]);
  const installed = [];
  const provider = {
    list: async () => [...names],
    clone: async (_base, name) => names.add(name),
    boot: async () => ({ isolated: true, child: { kill() {} } }),
    waitReady: async () => {},
    exec: async (_vm, script, options) => {
      if (options.input) {
        const tar = await buffer(options.input);
        const listing = execFileSync("tar", ["-tf", "-"], { input: tar, encoding: "utf8" });
        assert.match(listing, /pnpm-lock.yaml/);
        assert.doesNotMatch(listing, /stale.jpg/);
      } else installed.push(script);
      return { code: 0 };
    },
    stop: async () => {},
    save: async (_building, name) => names.add(name),
    delete: async (name) => names.delete(name),
  };
  const tools = { node: "26.13.0", pnpm: "12.0.0", packageManager: "pnpm@12.0.0" };
  const guest = {
    prefix: "fixture-",
    installTools: () => "install A",
    warmCaches: "warm",
    unpack: "unpack",
  };
  const prepare = () => preparedImage(provider, guest, "base", root, tools);
  const first = await prepare();
  assert.deepEqual(installed, ["install A", "warm"]);
  assert.equal(await prepare(), first);
  assert.deepEqual(installed, ["install A", "warm"]);
  guest.installTools = () => "install B";
  const second = await prepare();
  assert.notEqual(second, first);
  assert.deepEqual(installed, ["install A", "warm", "install B", "warm"]);
  assert.deepEqual([...names].sort(), ["base", second].sort());
});

it("extracts complete guest screenshots and reports both guest and archive failures", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "guest-shots-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const source = join(dir, "source");
  mkdirSync(source);
  writeFileSync(join(source, "screenshot.jpg"), "fixture");
  const tar = execFileSync("tar", ["-c", "-f", "-", "-C", source, "screenshot.jpg"]);
  const collect = (code, bytes) =>
    collectScreenshots(
      {
        exec: async (_vm, _cmd, { output }) => {
          output(bytes);
          return { code };
        },
      },
      "fixture",
      { raw: true, packScreenshots: "archive" },
      dir,
    );
  await assert.rejects(collect(1, tar), /guest screenshot collection failed/);
  await assert.rejects(collect(0, Buffer.from("incomplete")), /could not extract/);
  await collect(0, tar);
  assert.equal(readFileSync(join(dir, "screenshot.jpg"), "utf8"), "fixture");
});

it("reports a missing checkout before trying to prepare a guest", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "no-guest-checkout-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const script = fileURLToPath(new URL("./run.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script, "--os", "linux"], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, GIT_CEILING_DIRECTORIES: cwd },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /e2e: git rev-parse failed/);
});

it("locates system tar for Unix and for default and relocated Windows installations", () => {
  assert.equal(systemTar("linux"), "/usr/bin/tar");
  assert.equal(systemTar("darwin"), "/usr/bin/tar");
  assert.equal(systemTar("win32"), String.raw`C:\Windows\System32\tar.exe`);
  assert.equal(systemTar("win32", String.raw`D:\Windows`), String.raw`D:\Windows\System32\tar.exe`);
});
