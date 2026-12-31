import { brand } from "@diwan/contracts/brand";
import { isAbsolute, join } from "node:path";

/** Folder name of the data folder: the packaged app's, or a separate one for development runs. */
export const DATA_DIR_NAME = {
  packaged: brand.name.en,
  development: `${brand.name.en} Dev`,
} as const;

/**
 * The data folder: `~/Library/Application Support/Diwan` (docs/17 A2), `Diwan Dev` for runs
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
