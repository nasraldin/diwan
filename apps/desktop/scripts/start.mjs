// Starts the app from source. On macOS the menu bar, the Dock and the About panel take their
// name and icon from the bundle that runs, so this runs a copy of Electron.app named after the
// development app ("Diwan Dev") with the brand icon, kept in node_modules/.cache and rebuilt when
// Electron changes. Elsewhere it runs Electron as it is.
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { brand } from "@diwan/contracts/brand";

const desktop = join(dirname(fileURLToPath(import.meta.url)), "..");
const electron = createRequire(import.meta.url)("electron");

function developmentBundle() {
  const source = join(dirname(electron), "..", "..");
  const name = `${brand.name.en} Dev`;
  const bundle = join(desktop, "node_modules", ".cache", "diwan-dev", `${name}.app`);
  const stamp = join(bundle, "..", "electron-version");
  const version = readFileSync(join(source, "..", "version"), "utf8");
  if (!existsSync(bundle) || !existsSync(stamp) || readFileSync(stamp, "utf8") !== version) {
    rmSync(bundle, { recursive: true, force: true });
    execFileSync("/usr/bin/ditto", [source, bundle]);
    const plist = join(bundle, "Contents", "Info.plist");
    for (const [key, value] of [
      ["CFBundleName", name],
      ["CFBundleDisplayName", name],
      ["CFBundleIdentifier", `${brand.appId}.dev`],
    ]) {
      execFileSync("/usr/bin/plutil", ["-replace", key, "-string", value, plist]);
    }
    copyFileSync(
      join(desktop, "..", "..", "brand", "desktop", "macos", "icon.icns"),
      join(bundle, "Contents", "Resources", "electron.icns"),
    );
    // Editing Info.plist breaks Electron's signature; Apple silicon runs only signed code.
    execFileSync("/usr/bin/codesign", ["--force", "--deep", "--sign", "-", bundle]);
    writeFileSync(stamp, version);
  }
  return join(bundle, "Contents", "MacOS", "Electron");
}

const executable = process.platform === "darwin" ? developmentBundle() : electron;
const child = spawn(executable, [desktop, ...process.argv.slice(2)], { stdio: "inherit" });
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal === null ? 0 : 1);
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    child.kill(signal);
  });
}
