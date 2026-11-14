#!/usr/bin/env node
// `pnpm e2e`: the desktop end-to-end tests in a fresh VM of the target OS, never on this machine
// unless asked (--host). A snapshot of the working tree goes in; the log and the screenshots
// come back to .e2e-results/; the VM is deleted. Plan: DIW-887 in
// docs/superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md.
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";

import { choose, imageKey, parseArgs, snapshotFiles } from "./plan.mjs";
import { runCommand, tartProvider } from "./tart.mjs";

/** The CI runner's base VM: macOS + Xcode (.github/runners/macos/prepare-base.sh). */
const BASE = process.env.DIWAN_E2E_BASE ?? "diwan-macos-runner-base";
const IMAGE_PREFIX = "diwan-e2e-macos-";
/** Bump when the prepare recipe below changes, so images built by the old one are replaced. */
const RECIPE = "1";
const GUEST_REPO = "~/diwan";

function git(root, args) {
  const result = spawnSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: 64 << 20 });
  if (result.status !== 0) throw new Error(`git ${args[0]} failed: ${result.stderr.trim()}`);
  return result.stdout;
}

/** The working tree as a tar stream (tracked and untracked, not ignored), made by the host's tar. */
function snapshotTar(root) {
  const files = snapshotFiles(
    git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]),
    git(root, ["ls-files", "-z", "--deleted"]),
  );
  const tar = spawn("tar", ["-c", "-f", "-", "--null", "-T", "-"], {
    cwd: root,
    stdio: ["pipe", "pipe", "inherit"],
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

/** Node.js (checked against nodejs.org's SHASUMS256) and pnpm, under ~/.diwan-node. */
const installTools = ({ node, pnpm }) => `set -euo pipefail
cd /tmp
file=node-v${node}-darwin-arm64.tar.xz
curl -fsSLO "https://nodejs.org/dist/v${node}/$file"
curl -fsSL "https://nodejs.org/dist/v${node}/SHASUMS256.txt" | grep " $file\\$" | shasum -a 256 -c -
rm -rf ~/.diwan-node && mkdir -p ~/.diwan-node
tar -xJf "$file" -C ~/.diwan-node --strip-components 1 && rm "$file"
export PATH="$HOME/.diwan-node/bin:$PATH"
npm install --global --prefix ~/.diwan-node "pnpm@${pnpm}"
node --version && pnpm --version`;

/** Fills the caches every run reuses: the pnpm store, the vendored programs, Electron. */
const warmCaches = `set -euo pipefail
export PATH="$HOME/.diwan-node/bin:$PATH"
cd ${GUEST_REPO}
pnpm install --frozen-lockfile
pnpm turbo run build --filter=@diwan/desktop...
pnpm --filter @diwan/desktop run vendor
(cd apps/desktop && node -e 'require("electron")' >/dev/null)
rm -rf ~/vendor-cache && mv apps/desktop/vendor ~/vendor-cache
cd ~ && rm -rf ${GUEST_REPO}`;

const runTests = `set -euo pipefail
export PATH="$HOME/.diwan-node/bin:$PATH"
cd ${GUEST_REPO}
pnpm install --frozen-lockfile --prefer-offline
cp -Rc ~/vendor-cache apps/desktop/vendor
pnpm turbo run build --filter=@diwan/desktop...
pnpm --filter @diwan/desktop run test:e2e`;

/** Copies the working tree into the guest's ~/diwan. */
async function copyIn(provider, vm, root) {
  const { stream, count } = snapshotTar(root);
  console.log(`e2e: copying ${String(count)} files into ${vm}`);
  const { code } = await provider.exec(
    vm,
    `rm -rf ${GUEST_REPO} && mkdir -p ${GUEST_REPO} && tar -x -f - -C ${GUEST_REPO}`,
    {
      input: stream,
    },
  );
  if (code !== 0) throw new Error("copying the working tree into the VM failed");
}

/** Boots `vm`, waits for it, and returns a stop-and-delete function. */
async function start(provider, vm) {
  const { child, isolated } = provider.boot(vm);
  if (!isolated) {
    console.log(
      "e2e: Softnet is not set up, so the VM uses shared NAT and can reach this Mac's network (.github/runners/macos/README.md)",
    );
  }
  await provider.waitReady(vm);
  return async () => {
    await provider.stop(vm);
    child.kill("SIGTERM");
    await provider.delete(vm);
  };
}

/** The prepared image for this lockfile and toolchain, built (from BASE) when missing. */
async function preparedImage(provider, root, tools) {
  const read = (path) => readFileSync(join(root, path), "utf8");
  const key = imageKey({
    base: BASE,
    nvmrc: read(".nvmrc"),
    packageManager: tools.packageManager,
    lockfile: read("pnpm-lock.yaml"),
    vendorManifest: read("apps/desktop/src/vendor/manifest.ts"),
    recipe: RECIPE,
  });
  const image = `${IMAGE_PREFIX}${key}`;
  const names = await provider.list();
  if (names.includes(image)) return image;
  if (!names.includes(BASE)) {
    throw new Error(`no ${BASE} VM: build it once with .github/runners/macos/prepare-base.sh`);
  }
  console.log(
    `e2e: preparing ${image} (Node.js ${tools.node}, pnpm ${tools.pnpm}, caches); later runs reuse it`,
  );
  const building = `${image}-building`;
  if (names.includes(building)) await provider.delete(building);
  await provider.clone(BASE, building);
  const stop = await start(provider, building).catch(async (error) => {
    await provider.delete(building);
    throw error;
  });
  try {
    if ((await provider.exec(building, installTools(tools))).code !== 0)
      throw new Error("installing Node.js and pnpm failed");
    await copyIn(provider, building, root);
    if ((await provider.exec(building, warmCaches)).code !== 0)
      throw new Error("filling the caches failed");
    await provider.stop(building);
    await provider.clone(building, image);
  } finally {
    await stop();
  }
  for (const old of names.filter((name) => name.startsWith(IMAGE_PREFIX) && name !== image)) {
    await provider.delete(old);
  }
  return image;
}

async function inVm(root, options) {
  const provider = tartProvider();
  const tools = versions(root);
  const image = await preparedImage(provider, root, tools);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const vm = `diwan-e2e-run-${stamp}`.toLowerCase();
  const results = join(root, ".e2e-results", `${stamp}-macos`);
  mkdirSync(results, { recursive: true });
  const log = createWriteStream(join(results, "e2e.log"));

  await provider.clone(image, vm);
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
    stop = await start(provider, vm);
    await copyIn(provider, vm, root);
    console.log(`e2e: running the desktop e2e in ${vm} (log: ${results}/e2e.log)`);
    const { code } = await provider.exec(vm, runTests, {
      output: (chunk) => {
        process.stdout.write(chunk);
        log.write(chunk);
      },
    });
    const shots = createWriteStream(join(results, "screenshots.tar"));
    await provider.exec(vm, `tar -c -f - -C ${GUEST_REPO}/apps/desktop/e2e screenshots`, {
      output: (chunk) => shots.write(chunk),
    });
    shots.end();
    spawnSync("tar", ["-x", "-f", "screenshots.tar"], { cwd: results });
    rmSync(join(results, "screenshots.tar"), { force: true });
    console.log(`e2e: ${code === 0 ? "passed" : "FAILED"}; screenshots and log in ${results}`);
    return code;
  } finally {
    log.end();
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
    if (!interrupted) {
      if (options.keep)
        console.log(
          `e2e: kept ${vm} running (tart exec ${vm} bash; tart stop ${vm} && tart delete ${vm})`,
        );
      else await stop();
    }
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
  return inVm(root, parsed.options);
}

process.exitCode = await main().catch((error) => {
  console.error(`e2e: ${error instanceof Error ? error.message : String(error)}`);
  return 1;
});
