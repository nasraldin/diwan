import { open } from "node:fs/promises";

/**
 * The lowest macOS a Mach-O program runs on: its `LC_BUILD_VERSION` (or older
 * `LC_VERSION_MIN_MACOSX`) `minos`, the highest across the slices of a universal file. The
 * packaged app's `LSMinimumSystemVersion` is the highest of its programs', so an older macOS shows
 * Apple's "not supported" message instead of a control plane that cannot start (docs/03 §2.7b).
 */

const MH_MAGIC_64 = 0xfeedfacf;
const FAT_MAGIC = 0xcafebabe;
const FAT_MAGIC_64 = 0xcafebabf;
const LC_BUILD_VERSION = 0x32;
const LC_VERSION_MIN_MACOSX = 0x24;
const PLATFORM_MACOS = 1;

export interface MacOSVersion {
  major: number;
  minor: number;
}

export const formatVersion = (version: MacOSVersion): string =>
  `${String(version.major)}.${String(version.minor)}`;

export const compareVersions = (a: MacOSVersion, b: MacOSVersion): number =>
  a.major - b.major || a.minor - b.minor;

/** `xxxx.yy.zz` packed as in `<mach-o/loader.h>`; the patch level is dropped. */
const unpack = (packed: number): MacOSVersion => ({
  major: packed >>> 16,
  minor: (packed >>> 8) & 0xff,
});

/** The macOS minimum of one thin 64-bit slice that starts at `offset`, or null if it names none. */
async function sliceMinimum(
  file: Awaited<ReturnType<typeof open>>,
  offset: number,
): Promise<MacOSVersion | null> {
  const header = Buffer.alloc(32);
  await file.read(header, 0, 32, offset);
  if (header.readUInt32LE(0) !== MH_MAGIC_64) throw new Error("not a 64-bit Mach-O slice");
  const commands = header.readUInt32LE(16);
  const size = header.readUInt32LE(20);
  const table = Buffer.alloc(size);
  await file.read(table, 0, size, offset + 32);
  let at = 0;
  for (let index = 0; index < commands && at + 8 <= size; index++) {
    const command = table.readUInt32LE(at);
    if (command === LC_BUILD_VERSION && table.readUInt32LE(at + 8) === PLATFORM_MACOS) {
      return unpack(table.readUInt32LE(at + 12));
    }
    if (command === LC_VERSION_MIN_MACOSX) return unpack(table.readUInt32LE(at + 8));
    at += table.readUInt32LE(at + 4);
  }
  return null;
}

/** The lowest macOS `path` runs on; throws if it is not a macOS Mach-O program. */
export async function machoMinimumMacOS(path: string): Promise<MacOSVersion> {
  const file = await open(path, "r");
  try {
    const head = Buffer.alloc(8);
    await file.read(head, 0, 8, 0);
    const magic = head.readUInt32BE(0);
    const offsets: number[] = [];
    if (magic === FAT_MAGIC || magic === FAT_MAGIC_64) {
      const wide = magic === FAT_MAGIC_64;
      const entry = wide ? 32 : 20;
      const count = head.readUInt32BE(4);
      const table = Buffer.alloc(count * entry);
      await file.read(table, 0, table.length, 8);
      for (let index = 0; index < count; index++) {
        const at = index * entry + 8;
        offsets.push(wide ? Number(table.readBigUInt64BE(at)) : table.readUInt32BE(at));
      }
    } else {
      offsets.push(0);
    }
    const found = await Promise.all(offsets.map((offset) => sliceMinimum(file, offset)));
    let highest: MacOSVersion | null = null;
    for (const each of found) {
      if (each !== null && (highest === null || compareVersions(each, highest) > 0)) {
        highest = each;
      }
    }
    if (highest === null) throw new Error(`${path} names no minimum macOS version`);
    return highest;
  } finally {
    await file.close();
  }
}

/** The highest minimum among `paths`: what the app as a whole needs. */
export async function minimumMacOS(paths: readonly string[]): Promise<string> {
  const found = await Promise.all(paths.map((path) => machoMinimumMacOS(path)));
  let highest: MacOSVersion | null = null;
  for (const each of found) {
    if (highest === null || compareVersions(each, highest) > 0) highest = each;
  }
  if (highest === null) throw new Error("no programs given");
  return formatVersion(highest);
}
