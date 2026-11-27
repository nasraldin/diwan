import { brand } from "@repo/contracts/brand";
import { isAbsolute, join, sep } from "node:path";

/** Folder name of the data folder: the packaged app's, or a separate one for development runs. */
export const DATA_DIR_NAME = {
  packaged: brand.name.en,
  development: `${brand.name.en} Dev`,
} as const;

/**
 * The data folder: `~/Library/Application Support/Moca Studio` (docs/17 A2), `Moca Studio Dev` for runs
 * from source so they never touch the real one, or `APP_DATA_DIR` (absolute) to point the app
 * at another folder, such as an empty one in a test.
 */
export function resolveDataDir(
  env: Readonly<Record<string, string | undefined>>,
  where: { appData: string; packaged: boolean },
): string {
  const override = env["APP_DATA_DIR"];
  if (override !== undefined && override !== "") {
    if (!isAbsolute(override)) throw new Error("APP_DATA_DIR must be an absolute path");
    return override;
  }
  return join(where.appData, where.packaged ? DATA_DIR_NAME.packaged : DATA_DIR_NAME.development);
}

/** Where the vendored programs are: the app's resources when packaged, `apps/desktop/vendor` from source. */
export function vendorRoot(where: {
  packaged: boolean;
  resourcesPath: string;
  appPath: string;
}): string {
  return join(where.packaged ? where.resourcesPath : where.appPath, "vendor");
}

/**
 * The real file behind a path inside the packaged app's `app.asar`. Electron reads an asar like a
 * folder, but another program cannot: the vendored Node.js and spawn(2) need the copy that
 * packaging unpacked next to it, in `app.asar.unpacked` (see electron-builder.config.mjs
 * `asarUnpack`). Paths outside an asar (runs from source) are returned unchanged.
 */
export function unpackedPath(path: string): string {
  return path.replace(`${sep}app.asar${sep}`, `${sep}app.asar.unpacked${sep}`);
}
