// Runs on each unpacked app before electron-builder signs it and creates the installers.
import { brand } from "@diwan/contracts/brand";
import { lstatSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, posix, relative } from "node:path";
import type { AfterPackContext } from "electron-builder";

const builderRequire = createRequire(createRequire(import.meta.url).resolve("electron-builder"));
const asar = createRequire(builderRequire.resolve("app-builder-lib"))("@electron/asar") as {
  listPackage(path: string): string[];
  statFile(path: string, entry: string, followLinks: boolean): { files?: unknown };
};

function checkEntry(path: string, directory: boolean, allowedHelper?: string): void {
  const normalized = path.replaceAll("\\", "/");
  const name = posix.basename(normalized);
  if (
    (!directory && /^(?:node|postgres|initdb|pg_ctl|temporal|appnode)(?:\.exe)?$/i.test(name)) ||
    (!directory &&
      normalized !== allowedHelper &&
      name.toLowerCase().replace(/\.exe$/, "") === brand.slug) ||
    /(?:^|\/)node_modules\/(?:@diwan\/(?:server|runner|adapters|engine|policy)|@embedded-postgres|embedded-postgres|pg)(?:\/|$)/.test(
      normalized,
    )
  ) {
    throw new Error(`unexpected embedded control-plane payload: ${path}`);
  }
}

export function checkPackagedApp(
  context: Pick<AfterPackContext, "electronPlatformName" | "appOutDir"> & {
    packager: Pick<AfterPackContext["packager"], "getResourcesDir">;
  },
): void {
  const resources = context.packager.getResourcesDir(context.appOutDir);
  const binary = context.electronPlatformName === "win32" ? `${brand.slug}.exe` : brand.slug;
  if (!lstatSync(join(resources, binary)).isFile()) throw new Error(`missing ${binary}`);
  const archive = join(resources, "app.asar");
  for (const entry of asar.listPackage(archive)) {
    const info = asar.statFile(archive, entry.slice(1), false);
    checkEntry(entry, Boolean(info.files));
  }
  for (const entry of readdirSync(resources, { recursive: true, withFileTypes: true })) {
    checkEntry(
      relative(resources, join(entry.parentPath, entry.name)),
      entry.isDirectory(),
      binary,
    );
  }
  console.info(`Verified packaged ${binary} and absence of embedded runtimes`);
}
