// What `pnpm e2e` will do, decided from the host and the arguments alone (no side effects), so it
// can be tested on any OS. docs/superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md.
import { createHash } from "node:crypto";

export const GUESTS = ["macos", "linux", "windows"];

const USAGE = `usage: pnpm e2e [--os macos|linux|windows] [--keep] [--host]

  Runs the desktop end-to-end tests in a fresh VM of the target OS (default: this machine's OS),
  so nothing opens or changes on this machine except the copied-back results.

  --os     the OS to test on
  --keep   leave the VM running afterwards, for a look inside
  --host   run on this machine instead of a VM (opens windows here)`;

function guestArgument(flag, args) {
  if (flag === "--os") return args.next().value;
  if (flag.startsWith("--os=")) return flag.slice("--os=".length);
  return null;
}

/** The parsed arguments, or `{ error }` with the usage text. */
export function parseArgs(argv) {
  const options = { os: null, keep: false, host: false };
  const args = argv.values();
  for (const arg of args) {
    switch (arg) {
      case "--keep":
        options.keep = true;
        break;
      case "--host":
        options.host = true;
        break;
      case "--help":
      case "-h":
        return { error: USAGE };
      default: {
        const value = guestArgument(arg, args);
        if (value === null) return { error: `unknown argument ${arg}\n\n${USAGE}` };
        if (!GUESTS.includes(value)) return { error: `unknown --os ${String(value)}\n\n${USAGE}` };
        options.os = value;
      }
    }
  }
  if (options.host && options.keep) return { error: `--keep needs a VM, not --host\n\n${USAGE}` };
  return { options };
}

/** This machine's OS as a guest name: `darwin` is macOS, `win32` is Windows. */
export function hostOs(platform) {
  if (platform === "darwin") return "macos";
  if (platform === "win32") return "windows";
  if (platform === "linux") return "linux";
  return null;
}

/**
 * How to run the tests for `requested` (or the host's own OS) on this host: `{ mode: "host" }`,
 * `{ mode: "vm", guest, provider }`, or `{ error }` saying why this host cannot.
 */
export function choose({ platform, arch }, options) {
  const host = hostOs(platform);
  if (host === null) return { error: `unsupported host OS ${platform}` };
  const guest = options.os ?? host;
  if (options.host) {
    if (guest !== host) return { error: `--host runs on this ${host} machine; drop --os ${guest}` };
    return { mode: "host", guest };
  }
  if (guest === "macos") {
    // Apple's licence allows macOS guests on Apple hardware only; Tart needs Apple silicon.
    if (platform !== "darwin" || arch !== "arm64") {
      return { error: "macOS VMs run only on an Apple silicon Mac; CI runs the macOS e2e" };
    }
    return { mode: "vm", guest, provider: "tart" };
  }
  // Linux and Windows: QEMU, accelerated by this host (qemu.mjs refuses a host without HVF, KVM
  // or WHPX). Windows needs the owner's Windows ISO (windows.mjs).
  return { mode: "vm", guest, provider: "qemu" };
}

/**
 * The prepared VM image's key: it changes when what the image caches would change (Node.js,
 * pnpm, the lockfile, the vendored programs) or the base VM does.
 */
export function imageKey({
  base,
  nvmrc,
  packageManager,
  lockfile,
  vendorManifest,
  recipe,
  installTools,
  warmCaches,
}) {
  const hash = createHash("sha256");
  for (const part of [
    base,
    nvmrc.trim(),
    packageManager,
    lockfile,
    vendorManifest,
    recipe,
    installTools,
    warmCaches,
  ]) {
    hash.update(part).update("\0");
  }
  return hash.digest("hex").slice(0, 12);
}

/**
 * The working-tree snapshot: tracked and untracked files that are not ignored, minus tracked
 * files deleted in the working tree and the screenshots the guest must produce. Inputs are `git ls-files -z` outputs.
 */
export function snapshotFiles(listed, deleted) {
  const gone = new Set(deleted.split("\0").filter(Boolean));
  return [...new Set(listed.split("\0").filter(Boolean))].filter(
    (path) => !gone.has(path) && !path.startsWith("apps/desktop/e2e/screenshots/"),
  );
}
