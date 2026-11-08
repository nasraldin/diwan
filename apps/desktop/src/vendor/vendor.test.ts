import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { type Server, createServer } from "node:http";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { emptyDataDir } from "../../test/helpers.js";
import { VENDOR, VENDOR_PLATFORMS } from "./manifest.js";
import { VendorChecksumError, ensureArchive } from "./vendor.js";

let server: Server;
let base = "";
let archive: Buffer;
let sha256 = "";

beforeAll(async () => {
  // A real tar.gz holding a small program, served over HTTP like a release asset.
  const source = await emptyDataDir();
  await mkdir(join(source, "pkg", "bin"), { recursive: true });
  await writeFile(join(source, "pkg", "bin", "tool"), "#!/bin/sh\necho tool 1.0\n");
  const file = join(source, "tool.tar.gz");
  await new Promise<void>((resolve, reject) => {
    execFile("tar", ["-czf", file, "-C", source, "pkg"], (error) => {
      if (error === null) resolve();
      else reject(new Error("tar", { cause: error }));
    });
  });
  archive = await readFile(file);
  sha256 = createHash("sha256").update(archive).digest("hex");
  server = createServer((_request, response) => {
    response.end(archive);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  base = `http://127.0.0.1:${String(typeof address === "object" && address !== null ? address.port : 0)}`;
});

afterAll(() => {
  server.close();
});

describe("ensureArchive", () => {
  it("downloads, verifies, extracts the one member and marks it executable", async () => {
    const binary = join(await emptyDataDir(), "tool", "1.0", "darwin-arm64", "tool");
    await ensureArchive(binary, { url: `${base}/tool.tar.gz`, sha256, member: "pkg/bin/tool" });
    const output = await new Promise<string>((resolve) => {
      execFile(binary, (_error, stdout) => {
        resolve(stdout);
      });
    });
    expect(output).toBe("tool 1.0\n");
    expect(await readdir(join(binary, ".."))).toEqual(["tool"]);
  });

  it("refuses an archive whose checksum differs, and leaves nothing behind", async () => {
    const root = await emptyDataDir();
    const binary = join(root, "tool", "1.0", "darwin-arm64", "tool");
    await expect(
      ensureArchive(binary, {
        url: `${base}/tool.tar.gz`,
        sha256: "0".repeat(64),
        member: "pkg/bin/tool",
      }),
    ).rejects.toBeInstanceOf(VendorChecksumError);
    expect(existsSync(binary)).toBe(false);
    expect(await readdir(join(root, "tool", "1.0"))).toEqual([]);
  });

  it("does nothing when the tool is already there", async () => {
    const binary = join(await emptyDataDir(), "tool");
    await writeFile(binary, "#!/bin/sh\n", { mode: 0o755 });
    await ensureArchive(binary, { url: "http://127.0.0.1:1/never", sha256, member: "x" });
  });
});

describe("manifest", () => {
  it("pins every tool for every platform with a SHA-256", () => {
    for (const tool of Object.values(VENDOR)) {
      for (const platform of VENDOR_PLATFORMS) {
        const entry = tool.archives[platform];
        expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/);
        expect(entry.url).toMatch(/^https:\/\//);
        expect(entry.url).toContain(tool.version);
      }
    }
  });

  it("ships the Node.js version of .nvmrc", async () => {
    const nvmrc = (await readFile(new URL("../../../../.nvmrc", import.meta.url), "utf8")).trim();
    expect(`v${VENDOR.node.version}`).toBe(nvmrc.startsWith("v") ? nvmrc : `v${nvmrc}`);
  });
});
