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
const PROGRAM = "#!/bin/sh\necho tool 1.0\n";
const programSha256 = createHash("sha256").update(PROGRAM).digest("hex");

beforeAll(async () => {
  // A real tar.gz holding a small program, served over HTTP like a release asset.
  const source = await emptyDataDir();
  await mkdir(join(source, "pkg", "bin"), { recursive: true });
  await writeFile(join(source, "pkg", "bin", "tool"), PROGRAM);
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
    await ensureArchive(binary, {
      url: `${base}/tool.tar.gz`,
      sha256,
      member: "pkg/bin/tool",
      programSha256,
    });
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
        programSha256,
      }),
    ).rejects.toBeInstanceOf(VendorChecksumError);
    expect(existsSync(binary)).toBe(false);
    expect(await readdir(join(root, "tool", "1.0"))).toEqual([]);
  });

  it("refuses a program whose own checksum differs from its pin, and leaves nothing behind", async () => {
    const root = await emptyDataDir();
    const binary = join(root, "tool", "1.0", "darwin-arm64", "tool");
    const archiveOnly = { url: `${base}/tool.tar.gz`, sha256, member: "pkg/bin/tool" };
    await expect(
      ensureArchive(binary, { ...archiveOnly, programSha256: "0".repeat(64) }),
    ).rejects.toBeInstanceOf(VendorChecksumError);
    expect(existsSync(binary)).toBe(false);
  });

  it("uses a copy already there only if it is exactly the pinned program", async () => {
    const binary = join(await emptyDataDir(), "tool");
    const never = { url: "http://127.0.0.1:1/never", sha256, member: "x", programSha256 };
    await writeFile(binary, PROGRAM, { mode: 0o755 });
    await expect(ensureArchive(binary, never)).resolves.toBe(binary);
    // A stale or altered copy (another version, a local edit) fails, so packaging stops.
    await writeFile(binary, "#!/bin/sh\necho altered\n", { mode: 0o755 });
    await expect(ensureArchive(binary, never)).rejects.toBeInstanceOf(VendorChecksumError);
  });
});

describe("manifest", () => {
  it("pins every tool for every platform with a SHA-256", () => {
    for (const tool of Object.values(VENDOR)) {
      for (const platform of VENDOR_PLATFORMS) {
        const entry = tool.archives[platform];
        expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/);
        expect(entry.programSha256).toMatch(/^[0-9a-f]{64}$/);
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
