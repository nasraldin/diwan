import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { emptyDataDir } from "../../test/helpers.js";
import { machoMinimumMacOS, minimumMacOS } from "./macho.js";

const onMac = process.platform === "darwin";

/** What Apple's otool says the slice needs (`minos` / `version`), highest across slices. */
function otoolMinimum(path: string): string {
  const text = execFileSync("otool", ["-l", path], { encoding: "utf8" });
  const found = [
    ...text.matchAll(/^\s+minos (\d+)\.(\d+)/gm),
    ...text.matchAll(/cmd LC_VERSION_MIN_MACOSX\n\s+cmdsize \d+\n\s+version (\d+)\.(\d+)/g),
  ].map((match) => [Number(match[1]), Number(match[2])] as const);
  found.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const [major, minor] = found[0] ?? [0, 0];
  return `${String(major)}.${String(minor)}`;
}

/** A thin arm64 Mach-O header with one LC_VERSION_MIN_MACOSX (the older load command). */
function thinWithVersionMin(major: number, minor: number): Buffer {
  const file = Buffer.alloc(32 + 16);
  file.writeUInt32LE(0xfeedfacf, 0);
  file.writeUInt32LE(1, 16); // ncmds
  file.writeUInt32LE(16, 20); // sizeofcmds
  file.writeUInt32LE(0x24, 32); // LC_VERSION_MIN_MACOSX
  file.writeUInt32LE(16, 36);
  file.writeUInt32LE((major << 16) | (minor << 8), 40);
  return file;
}

describe("machoMinimumMacOS", () => {
  it("reads the older LC_VERSION_MIN_MACOSX command", async () => {
    const path = join(await emptyDataDir(), "thin");
    await writeFile(path, thinWithVersionMin(11, 3));
    expect(await machoMinimumMacOS(path)).toEqual({ major: 11, minor: 3 });
  });

  it("refuses a file that is not a Mach-O program", async () => {
    const path = join(await emptyDataDir(), "script");
    await writeFile(path, "#!/bin/sh\n");
    await expect(machoMinimumMacOS(path)).rejects.toThrow();
  });

  it.skipIf(!onMac)("agrees with otool on a system Mach-O", async () => {
    const path = "/bin/ls";
    const { major, minor } = await machoMinimumMacOS(path);
    expect(`${String(major)}.${String(minor)}`).toBe(otoolMinimum(path));
    expect(await minimumMacOS([path])).toBe(otoolMinimum(path));
  });
});
