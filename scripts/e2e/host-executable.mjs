import { accessSync, constants, realpathSync, statSync } from "node:fs";
import { basename, delimiter, isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const checkout = realpathSync(fileURLToPath(new URL("../..", import.meta.url)));

function outsideCheckout(file) {
  const fromCheckout = relative(checkout, file);
  return isAbsolute(fromCheckout) || fromCheckout.startsWith(".." + sep);
}

function executableFile(candidate) {
  try {
    const file = realpathSync(candidate);
    if (!outsideCheckout(file)) return null;
    accessSync(file, constants.X_OK);
    if (statSync(file).isFile()) return file;
  } catch (error) {
    if (!["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(error.code)) throw error;
  }
  return null;
}

// Checkout files and relative PATH entries must never choose a host subprocess.
export function findHostExecutable(command, searchPath = process.env.PATH ?? "") {
  if (command === "" || basename(command) !== command) throw new Error("expected a command name");
  const filename = process.platform === "win32" ? command + ".exe" : command;
  for (const directory of searchPath.split(delimiter)) {
    if (!isAbsolute(directory)) continue;
    const candidate = join(directory, filename);
    if (!outsideCheckout(candidate)) continue;
    const file = executableFile(candidate);
    if (file !== null) return file;
  }
  return null;
}

export function hostExecutable(command) {
  const executable = findHostExecutable(command);
  if (executable === null) throw new Error(`${command} must be installed outside the checkout`);
  return executable;
}
