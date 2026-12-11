import { open, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";

import { emptyAppDataDir, emptyDataDir } from "./helpers.js";

afterEach(() => vi.unstubAllEnvs());

async function archiveInode(path: string): Promise<bigint> {
  const file = await open(path, "r");
  try {
    return (await file.stat({ bigint: true })).ino;
  } finally {
    await file.close();
  }
}

it("shares the PostgreSQL archive across fixtures and preserves it after fixture cleanup", async () => {
  const archiveName = "postgres.jar";
  const archive = join(await emptyDataDir(), archiveName);
  const contents = "PostgreSQL archive fixture";
  await writeFile(archive, contents);
  vi.stubEnv("APP_E2E_POSTGRES_ARCHIVE", archive);

  const [first, second] = await Promise.all([emptyAppDataDir(), emptyAppDataDir()]);
  const firstArchive = join(first, "node", "data", "cache", archiveName);
  const secondArchive = join(second, "node", "data", "cache", archiveName);
  const [source, firstSeed, secondSeed] = await Promise.all([
    archiveInode(archive),
    archiveInode(firstArchive),
    archiveInode(secondArchive),
  ]);

  expect(firstSeed).toBe(source);
  expect(secondSeed).toBe(source);
  await rm(first, { recursive: true });
  await expect(readFile(secondArchive, "utf8")).resolves.toBe(contents);
  await expect(readFile(archive, "utf8")).resolves.toBe(contents);
});
