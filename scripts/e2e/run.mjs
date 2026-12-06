#!/usr/bin/env node
// `pnpm e2e`: the desktop end-to-end tests in a fresh VM of the target OS, never on this machine
// unless asked (--host). A snapshot of the working tree goes in; the log and the screenshots
// come back to .e2e-results/; the VM is deleted. Plan: DIW-887 in
// docs/superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md.
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, win32 } from "node:path";
import { Readable } from "node:stream";
import { finished } from "node:stream/promises";

import { hostExecutable } from "../governance/host-executable.mjs";

import { recipe } from "./guests.mjs";
import { choose, imageKey, parseArgs, snapshotFiles } from "./plan.mjs";
import { qemuProvider } from "./qemu.mjs";
import { runCommand, tartProvider } from "./tart.mjs";
import { USER as UBUNTU_USER, ensureUbuntu } from "./ubuntu.mjs";
import { WINDOWS_USER } from "./autounattend.mjs";
import { ensureWindows } from "./windows.mjs";

/** The CI runner's base VM: macOS + Xcode (.github/runners/macos/prepare-base.sh). */
const MACOS_BASE = process.env.E2E_MACOS_BASE ?? "macos-runner-base";
/** Bump when the prepare recipe (guests.mjs) changes, so images built by the old one are replaced. */
const RECIPE = "1";
// Use the operating system copy for both the input snapshot and returned evidence.
export function systemTar(platform, systemRoot) {
  if (platform === "win32") {
    return win32.join(systemRoot ?? String.raw`C:\Windows`, "System32", "tar.exe");
  }
  return "/usr/bin/tar";
}

const tarPath = systemTar(process.platform, process.env.SystemRoot);

function git(root, args) {
  const result = spawnSync(hostExecutable("git"), ["-C", root, ...args], {
    encoding: "utf8",
    maxBuffer: 64 << 20,
  });
  if (result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr.trim()}`);
  return result.stdout;
}

/** The working tree as a tar stream (tracked and untracked, not ignored), made by the host's tar. */
function snapshotTar(root) {
  const files = snapshotFiles(
    git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]),
    git(root, ["ls-files", "-z", "--deleted"]),
  );
  // macOS's tar adds AppleDouble `._*` files for extended attributes, which Linux and Windows
  // guests would see as files: COPYFILE_DISABLE leaves them out.
  // --no-xattrs: macOS extended attributes would only make Linux tar warn on every file.
  const tar = spawn(tarPath, ["-c", "-f", "-", "--no-xattrs", "--null", "-T", "-"], {
    cwd: root,
    stdio: ["pipe", "pipe", "inherit"],
    env: { ...process.env, COPYFILE_DISABLE: "1" },
  });
  Readable.from([files.join("\0")]).pipe(tar.stdin);
  return { stream: tar.stdout, count: files.length };
}

function versions(root) {
  const nvmrc = readFileSync(join(root, ".nvmrc"), "utf8").trim().replace(/^v/, "");
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const pnpm = String(manifest.packageManager ?? "").replace(/^pnpm@/, "");
  // Both go into a guest script: accept exact versions only.
  if (!/^\d+\.\d+\.\d+$/.test(nvmrc)) throw new Error(`.nvmrc is not an exact version: ${nvmrc}`);
  if (!/^\d+\.\d+\.\d+$/.test(pnpm)) throw new Error(`packageManager is not pnpm@x.y.z: ${pnpm}`);
  return { node: nvmrc, pnpm, packageManager: manifest.packageManager };
}

/** Copies the working tree into the guest's checkout folder (the recipe's `unpack`). */
async function copyIn(provider, vm, root, guest) {
  const { stream, count } = snapshotTar(root);
  console.log(`e2e: copying ${String(count)} files into ${vm}`);
  const { code } = await provider.exec(vm, guest.unpack, { input: stream, raw: guest.raw });
  if (code !== 0) throw new Error("copying the working tree into the VM failed");
}

/**
 * Boots `vm`, waits for it, and returns a stop-and-delete function. While it waits, `onBoot`
 * holds one that kills the VM at once, so an interrupted boot leaves no VM running.
 */
async function start(provider, vm, onBoot = () => undefined) {
  const { child, isolated } = await provider.boot(vm);
  onBoot(async () => {
    child.kill("SIGKILL");
    await provider.delete(vm);
  });
  if (!isolated) {
    console.log(
      "e2e: the VM uses shared NAT and can reach this machine's network (Tart: set up Softnet, .github/runners/macos/README.md)",
    );
  }
  await provider.waitReady(vm);
  return async () => {
    await provider.stop(vm);
    child.kill("SIGTERM");
    await provider.delete(vm);
  };
}

/** The prepared image for this lockfile and toolchain, built from `base` when missing. */
export async function preparedImage(provider, guest, base, root, tools) {
  const read = (path) => readFileSync(join(root, path), "utf8");
  const installTools = guest.installTools(tools);
  const key = imageKey({
    base,
    nvmrc: read(".nvmrc"),
    packageManager: tools.packageManager,
    lockfile: read("pnpm-lock.yaml"),
    vendorManifest: read("apps/desktop/src/vendor/manifest.ts"),
    recipe: RECIPE,
    installTools,
    warmCaches: guest.warmCaches,
  });
  const image = `${guest.prefix}${key}`;
  const names = await provider.list();
  if (names.includes(image)) return image;
  console.log(
    `e2e: preparing ${image} (Node.js ${tools.node}, pnpm ${tools.pnpm}, caches); later runs reuse it`,
  );
  const building = `${image}-building`;
  if (names.includes(building)) await provider.delete(building);
  await provider.clone(base, building);
  const stop = await start(provider, building).catch(async (error) => {
    await provider.delete(building);
    throw error;
  });
  try {
    // Shown as they run: a failure here must say why.
    const show = { output: (chunk) => process.stdout.write(chunk) };
    if ((await provider.exec(building, installTools, show)).code !== 0)
      throw new Error("installing Node.js and pnpm failed");
    await copyIn(provider, building, root, guest);
    if ((await provider.exec(building, guest.warmCaches, show)).code !== 0)
      throw new Error("filling the caches failed");
    await provider.stop(building);
    await provider.save(building, image);
  } finally {
    await stop();
  }
  const stale = names.filter((name) => name.startsWith(guest.prefix) && name !== image);
  await stale.reduce(
    (previous, name) => previous.then(() => provider.delete(name)),
    Promise.resolve(),
  );
  return image;
}

/** The provider, the guest recipe and its base image for `choice` (from plan.mjs). */
async function machineFor(choice) {
  const host = { platform: process.platform, arch: process.arch };
  if (choice.provider === "tart") {
    const provider = tartProvider();
    if (!(await provider.list()).includes(MACOS_BASE)) {
      throw new Error(
        `no ${MACOS_BASE} VM: build it once with .github/runners/macos/prepare-base.sh`,
      );
    }
    return { provider, guest: recipe("macos"), base: MACOS_BASE };
  }
  if (choice.guest === "windows") {
    const provider = qemuProvider({ host, user: WINDOWS_USER, windows: true });
    const base = await ensureWindows(provider);
    return { provider, guest: recipe("windows", provider.acceleration.system), base };
  }
  const provider = qemuProvider({ host, user: UBUNTU_USER });
  const base = await ensureUbuntu(provider);
  return { provider, guest: recipe("linux", provider.acceleration.system), base };
}

export async function collectScreenshots(provider, vm, guest, results) {
  const shots = createWriteStream(join(results, "screenshots.tar"));
  const [, archived] = await Promise.all([
    finished(shots),
    provider
      .exec(vm, guest.packScreenshots, {
        raw: guest.raw,
        output: (chunk) => shots.write(chunk),
      })
      .finally(() => shots.end()),
  ]);
  if (archived.code !== 0) throw new Error(`guest screenshot collection failed; see ${results}`);
  const extracted = spawnSync(tarPath, ["-x", "-f", "screenshots.tar"], { cwd: results });
  if (extracted.status !== 0) throw new Error(`could not extract guest screenshots in ${results}`);
  rmSync(join(results, "screenshots.tar"), { force: true });
}

export async function inVm(root, { provider, guest, base }, options) {
  const tools = versions(root);
  const image = await preparedImage(provider, guest, base, root, tools);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const vm = `e2e-run-${stamp}`.toLowerCase();
  const results = join(root, ".e2e-results", `${stamp}-${guest.guest}`);
  mkdirSync(results, { recursive: true });
  await provider.clone(image, vm);
  const log = createWriteStream(join(results, "e2e.log"));
  let stop = async () => {
    await provider.delete(vm);
  };
  let interrupted = false;
  const onSignal = () => {
    interrupted = true;
    console.log(`\ne2e: stopping ${vm}`);
    void stop().finally(() => process.exit(130));
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  try {
    stop = await start(provider, vm, (early) => {
      stop = early;
    });
    await copyIn(provider, vm, root, guest);
    console.log(`e2e: running the desktop e2e in ${vm} (log: ${results}/e2e.log)`);
    const { code } = await provider.exec(vm, guest.runTests, {
      output: (chunk) => {
        process.stdout.write(chunk);
        log.write(chunk);
      },
    });
    await collectScreenshots(provider, vm, guest, results);
    console.log(`e2e: ${code === 0 ? "passed" : "FAILED"}; screenshots and log in ${results}`);
    return code;
  } finally {
    log.end();
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
    if (!interrupted) {
      if (options.keep) console.log(`e2e: kept ${vm} running; stop and delete it when done`);
      else await stop();
    }
    await finished(log);
  }
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if ("error" in parsed) {
    console.error(parsed.error);
    return 2;
  }
  const choice = choose({ platform: process.platform, arch: process.arch }, parsed.options);
  if ("error" in choice) {
    console.error(`e2e: ${choice.error}`);
    return 2;
  }
  const root = git(process.cwd(), ["rev-parse", "--show-toplevel"]).trim();
  if (choice.mode === "host") {
    console.log("e2e: running on this machine (--host): the app opens windows here");
    return (
      await runCommand("pnpm", ["--filter", "@diwan/desktop", "run", "test:e2e"], {
        output: (c) => process.stdout.write(c),
      })
    ).code;
  }
  return inVm(root, await machineFor(choice), parsed.options);
}

if (import.meta.main)
  process.exitCode = await main().catch((error) => {
    console.error(`e2e: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  });
