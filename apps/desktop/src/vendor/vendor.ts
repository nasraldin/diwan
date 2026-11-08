import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { access, chmod, constants, mkdir, rename, rm } from "node:fs/promises";
import { arch, platform } from "node:os";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import {
  VENDOR,
  VENDOR_PLATFORMS,
  type VendorArchive,
  type VendorPlatform,
  type VendorToolName,
} from "./manifest.js";

/** Largest archive accepted; the real ones are well under it. */
const MAX_ARCHIVE_BYTES = 300 * 1024 * 1024;

/** A download did not match its pinned checksum; nothing was extracted or run. */
export class VendorChecksumError extends Error {
  constructor(url: string) {
    super(`checksum mismatch for ${url}; refusing to extract it`);
    this.name = "VendorChecksumError";
  }
}

export function currentPlatform(): VendorPlatform {
  const key = `${platform()}-${arch()}`;
  const found = VENDOR_PLATFORMS.find((each) => each === key);
  if (found === undefined) throw new Error(`No vendored binaries for ${key}`);
  return found;
}

/** Where a tool lives under `root`: `<root>/<tool>/<version>/<platform>/<binary>`. */
export function vendoredPath(
  root: string,
  tool: VendorToolName,
  target: VendorPlatform = currentPlatform(),
): string {
  const spec = VENDOR[tool];
  return join(root, tool, spec.version, target, spec.binary);
}

const isExecutable = (path: string): Promise<boolean> =>
  access(path, constants.X_OK).then(
    () => true,
    () => false,
  );

/** Streams the archive to `file` and returns its SHA-256, refusing anything over the size cap. */
async function download(url: string, file: string): Promise<string> {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok || response.body === null) {
    throw new Error(`download failed: ${String(response.status)} ${url}`);
  }
  const hash = createHash("sha256");
  let bytes = 0;
  const counted = Readable.fromWeb(response.body).map((chunk: Buffer) => {
    bytes += chunk.length;
    if (bytes > MAX_ARCHIVE_BYTES) throw new Error(`download too large: ${url}`);
    hash.update(chunk);
    return chunk;
  });
  await pipeline(counted, createWriteStream(file, { mode: 0o600 }));
  return hash.digest("hex");
}

function extract(archive: string, into: string, member: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile("tar", ["-xzf", archive, "-C", into, member], (error) => {
      if (error === null) resolve();
      else reject(new Error(`cannot extract ${member}`, { cause: error }));
    });
  });
}

/**
 * Makes sure `binary` exists: downloads `archive`, checks its SHA-256 against the pinned one,
 * and only then extracts the one member and marks it executable. Work happens in a scratch
 * folder that is renamed into place, so a half-finished fetch is never mistaken for a tool.
 */
export async function ensureArchive(binary: string, archive: VendorArchive): Promise<string> {
  if (await isExecutable(binary)) return binary;
  const folder = dirname(binary);
  await mkdir(dirname(folder), { recursive: true });
  const scratch = `${folder}.${randomBytes(6).toString("hex")}.partial`;
  await mkdir(scratch, { recursive: true });
  try {
    const archiveFile = join(scratch, "archive.tar.gz");
    const actual = await download(archive.url, archiveFile);
    if (actual !== archive.sha256) throw new VendorChecksumError(archive.url);
    await extract(archiveFile, scratch, archive.member);
    const extracted = join(scratch, archive.member);
    const target = join(scratch, binary.slice(folder.length + 1));
    if (extracted !== target) await rename(extracted, target);
    // Only the program stays: drop the folders the member came in (`node-v…/bin/`).
    const [top] = archive.member.split("/");
    if (top !== undefined && top !== archive.member) {
      await rm(join(scratch, top), { recursive: true, force: true });
    }
    await chmod(target, 0o755);
    await rm(archiveFile);
    try {
      await rename(scratch, folder);
    } catch (error) {
      // Another process finished first; its copy is the same verified file.
      if (!(await isExecutable(binary))) throw error;
    }
    return binary;
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

/** {@link ensureArchive} for a tool in the manifest. */
export function ensureVendored(
  root: string,
  tool: VendorToolName,
  target: VendorPlatform = currentPlatform(),
): Promise<string> {
  return ensureArchive(vendoredPath(root, tool, target), VENDOR[tool].archives[target]);
}
