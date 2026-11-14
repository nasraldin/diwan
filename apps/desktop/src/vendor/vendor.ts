import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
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

/** A download or a program did not match its pinned checksum; it is not used. */
export class VendorChecksumError extends Error {
  constructor(what: string) {
    super(`checksum mismatch for ${what}; refusing to use it`);
    this.name = "VendorChecksumError";
  }
}

async function sha256Of(file: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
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
  const binary = target.startsWith("win32-") ? `${spec.binary}.exe` : spec.binary;
  return join(root, tool, spec.version, target, binary);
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

/**
 * Extracts one member with the system `tar`, which detects the format: gzip everywhere, and the
 * zip Node.js ships for Windows with bsdtar (macOS, and Windows' own `tar.exe`), where Windows
 * packages are built (docs/superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md).
 */
function extract(archive: string, into: string, member: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile("tar", ["-xf", archive, "-C", into, member], (error) => {
      if (error === null) resolve();
      else reject(new Error(`cannot extract ${member}`, { cause: error }));
    });
  });
}

/**
 * Makes sure `binary` exists and is exactly the pinned program: downloads `archive`, checks its
 * SHA-256 against the pinned one, and only then extracts the one member, checks the program's own
 * SHA-256 and marks it executable. Work happens in a scratch folder that is renamed into place, so
 * a half-finished fetch is never mistaken for a tool. A copy already there is checked against the
 * program's pin and refused (VendorChecksumError) if it differs: delete it to fetch it again.
 */
export async function ensureArchive(binary: string, archive: VendorArchive): Promise<string> {
  if (await isExecutable(binary)) {
    if ((await sha256Of(binary)) !== archive.programSha256) throw new VendorChecksumError(binary);
    return binary;
  }
  const folder = dirname(binary);
  await mkdir(dirname(folder), { recursive: true });
  const scratch = `${folder}.${randomBytes(6).toString("hex")}.partial`;
  await mkdir(scratch, { recursive: true });
  try {
    const archiveFile = join(scratch, "archive");
    const actual = await download(archive.url, archiveFile);
    if (actual !== archive.sha256) throw new VendorChecksumError(archive.url);
    await extract(archiveFile, scratch, archive.member);
    const extracted = join(scratch, archive.member);
    const target = join(scratch, binary.slice(folder.length + 1));
    if ((await sha256Of(extracted)) !== archive.programSha256) {
      throw new VendorChecksumError(`${archive.url} (${archive.member})`);
    }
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
