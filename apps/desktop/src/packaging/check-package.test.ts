import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, inject, it } from "vitest";
import { checkPackagedApp } from "./check-package.js";

const builderRequire = createRequire(createRequire(import.meta.url).resolve("electron-builder"));
const asar = createRequire(builderRequire.resolve("app-builder-lib"))("@electron/asar") as {
  createPackageFromFiles(source: string, archive: string, files: string[]): Promise<void>;
};

it.each([
  { platform: "linux", binary: "diwan", entry: "main.js", loose: "helper", valid: true },
  { platform: "win32", binary: "diwan.exe", entry: "main.js", loose: "helper.exe", valid: true },
  {
    platform: "linux",
    binary: "diwan",
    entry: "dist/appnode-x64/appnode",
    loose: "helper",
    valid: false,
  },
  {
    platform: "linux",
    binary: "diwan",
    entry: "dist/node-x64/diwan",
    loose: "helper",
    valid: false,
  },
  { platform: "win32", binary: "diwan.exe", entry: "main.js", loose: "appnode.exe", valid: false },
  { platform: "win32", binary: "diwan", entry: "main.js", loose: "helper", valid: false },
  { platform: "darwin", binary: "diwan", entry: "bin/postgres", loose: "helper", valid: false },
  {
    platform: "linux",
    binary: "diwan",
    entry: "node_modules/@diwan/server/index.js",
    loose: "helper",
    valid: false,
  },
  {
    platform: "linux",
    binary: "diwan",
    entry: "node_modules/@diwan/runner/index.js",
    loose: "helper",
    valid: false,
  },
  {
    platform: "linux",
    binary: "diwan",
    entry: "node_modules/pg/index.js",
    loose: "helper",
    valid: false,
  },
  {
    platform: "linux",
    binary: "diwan",
    entry: "node_modules/@diwan/policy/index.js",
    loose: "helper",
    valid: false,
  },
  {
    platform: "win32",
    binary: "diwan.exe",
    entry: "main.js",
    loose: "temporal.exe",
    valid: false,
  },
] as const)(
  "inspects $platform package containing $entry and $loose",
  async ({ platform, binary, entry, loose, valid }) => {
    const root = await mkdtemp(join(inject("testRoot"), "package-"));
    const resources = join(root, "resources");
    const source = join(root, "source");
    await mkdir(resources);
    await mkdir(dirname(join(source, entry)), { recursive: true });
    await writeFile(join(source, entry), "");
    await writeFile(join(resources, binary), "");
    await writeFile(join(resources, loose), "");
    const parts = entry.split("/");
    const files = parts.map((_, i) => join(source, ...parts.slice(0, i + 1)));
    await asar.createPackageFromFiles(source, join(resources, "app.asar"), files);
    const inspect = () => {
      checkPackagedApp({
        electronPlatformName: platform,
        appOutDir: root,
        packager: { getResourcesDir: (dir: string) => join(dir, "resources") },
      });
    };
    if (valid) expect(inspect).not.toThrow();
    else expect(inspect).toThrow(/unexpected embedded control-plane payload|ENOENT/);
  },
);

it("rejects a directory in place of the packaged node executable", async () => {
  const resources = await mkdtemp(join(inject("testRoot"), "package-no-binary-"));
  await mkdir(join(resources, "diwan"));
  expect(() => {
    checkPackagedApp({
      electronPlatformName: "linux",
      appOutDir: resources,
      packager: { getResourcesDir: (dir: string) => dir },
    });
  }).toThrow("missing diwan");
});
