// Fast Windows install media for the e2e image, made once per ISO and cached. A Windows ISO on
// emulated USB storage takes about an hour to install from; the firmware boots an ISO on NVMe
// but Setup cannot read it there. So, as Microsoft's own USB media does: the Pro edition alone,
// split into install.swm parts under FAT32's 4 GB limit, on a FAT32 disk image (made with mtools:
// no root, no mounting) that the firmware boots and Setup reads over NVMe. DIW-891.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { STATE } from "./qemu.mjs";

/** Bump when the media recipe changes, so media made by the old one is rebuilt. */
const MEDIA_RECIPE = "1";
const EDITION = "Windows 11 Pro";
/** Under FAT32's 4 GiB file limit, with room. */
const SPLIT_MB = 3800;

function run(command, args, options = {}) {
  const done = spawnSync(command, args, { stdio: ["ignore", "ignore", "inherit"], ...options });
  if (done.error !== undefined)
    throw new Error(`${command} is not installed (${done.error.message})`);
  if (done.status !== 0)
    throw new Error(`${command} ${args[0] ?? ""} failed (exit ${String(done.status)})`);
  return done;
}

/**
 * Copies the ISO's files, except install.wim, into `into`, and returns where install.wim can be
 * read and how to release it. macOS mounts UDF itself; elsewhere 7-Zip reads it.
 */
function extractIso(iso, into) {
  if (process.platform !== "darwin") {
    run("7zz", ["x", "-y", `-o${into}`, iso]);
    const wim = join(into, "sources", "install.wim");
    return { wim, release: () => rmSync(wim, { force: true }) };
  }
  const attached = spawnSync(
    "/usr/bin/hdiutil",
    ["attach", "-readonly", "-nobrowse", "-plist", iso],
    {
      encoding: "utf8",
    },
  );
  if (attached.status !== 0) throw new Error(`hdiutil attach failed: ${attached.stderr}`);
  const mount = [...attached.stdout.matchAll(/<string>(\/[^<]+)<\/string>/g)]
    .map((match) => match[1])
    .find((path) => path.startsWith("/Volumes/"));
  if (mount === undefined) throw new Error("hdiutil did not mount the ISO");
  const release = () => spawnSync("/usr/bin/hdiutil", ["detach", mount, "-quiet"]);
  try {
    run("rsync", ["-a", "--exclude", "sources/install.wim", `${mount}/`, `${into}/`]);
    // The ISO's files are read-only; make the copies writable so the work folder can be removed.
    run("chmod", ["-R", "u+w", into]);
  } catch (error) {
    release();
    throw error;
  }
  return { wim: join(mount, "sources", "install.wim"), release };
}

/** mtools commands on drive `x:` of `image` (an MBR disk with one FAT32 partition). */
function mtools(image, command, args) {
  const config = `${image}.mtoolsrc`;
  writeFileSync(config, `drive x: file="${image}" partition=1\nmtools_skip_check=1\n`);
  return run(command, args, { env: { ...process.env, MTOOLSRC: config } });
}

function sizeOf(dir) {
  let total = 0;
  for (const name of readdirSync(dir, { recursive: true })) {
    const path = join(dir, String(name));
    const info = statSync(path);
    if (info.isFile()) total += info.size;
  }
  return total;
}

/**
 * The install media for `iso` (already checked against its pinned SHA-256): a raw FAT32 disk
 * image, built once and cached in ~/.desktop-e2e/downloads. Returns its path.
 */
export function windowsMedia(iso, isoSha256) {
  const dir = join(STATE, "downloads");
  mkdirSync(dir, { recursive: true });
  const image = join(dir, `windows-media-${isoSha256.slice(0, 12)}-m${MEDIA_RECIPE}.img`);
  if (existsSync(image)) return image;
  const work = join(STATE, "tmp", "windows-media");
  rmSync(work, { recursive: true, force: true });
  const files = join(work, "files");
  mkdirSync(files, { recursive: true });
  const partial = `${image}.partial`;
  console.log(`e2e: making fast install media from ${iso} (once per ISO)`);
  try {
    const { wim, release } = extractIso(iso, files);
    try {
      // Only the edition the image installs, as split parts Setup reads (install.swm, install2.swm…).
      const pro = join(work, "pro.wim");
      run("wimlib-imagex", ["export", wim, EDITION, pro]);
      run("wimlib-imagex", ["split", pro, join(files, "sources", "install.swm"), String(SPLIT_MB)]);
      rmSync(pro);
    } finally {
      release();
    }
    // An MBR disk with one FAT32 partition, sized to the files with room for FAT overhead.
    const bytes =
      Math.ceil((sizeOf(files) * 1.05 + 256 * 1024 * 1024) / (1024 * 1024)) * 1024 * 1024;
    rmSync(partial, { force: true });
    writeFileSync(partial, "");
    run("truncate", ["-s", String(bytes), partial]);
    mtools(partial, "mpartition", ["-I", "x:"]);
    mtools(partial, "mpartition", ["-c", "-T", "0x0c", "-b", "2048", "x:"]);
    mtools(partial, "mformat", ["-F", "-v", "WINSETUP", "x:"]);
    for (const name of readdirSync(files)) {
      mtools(partial, "mcopy", ["-s", "-Q", join(files, name), "x:/"]);
    }
    rmSync(`${partial}.mtoolsrc`, { force: true });
    renameSync(partial, image);
  } finally {
    rmSync(work, { recursive: true, force: true });
    rmSync(partial, { force: true });
    rmSync(`${partial}.mtoolsrc`, { force: true });
  }
  return image;
}
