#!/usr/bin/env node
// Runs the DIW-949 probe in a fresh virtual machine of each system, with the e2e machinery of
// `pnpm e2e` (scripts/e2e): Tart for macOS, QEMU for Ubuntu and Windows 11. For each guest it
// cross-compiles the programs, copies them in with the PostgreSQL archive, runs the probe in
// both modes (Temporal embedded, then Temporal as a separate program), saves the reports to
// results/, and deletes the machine.
//
//   node vm.mjs [macos] [linux] [windows]      (default: all three)
//   E2E_KEEP=1 keeps each machine running for inspection.
import { spawnSync } from "node:child_process";
import { hostExecutable } from "../../scripts/governance/host-executable.mjs";
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

import { goExecutable } from "../../scripts/go/toolchain.mjs";

import { qemuProvider } from "../../scripts/e2e/qemu.mjs";
import { tartProvider } from "../../scripts/e2e/tart.mjs";
import { USER as UBUNTU_USER, ensureUbuntu } from "../../scripts/e2e/ubuntu.mjs";
import { WINDOWS_USER } from "../../scripts/e2e/autounattend.mjs";
import { ensureWindows } from "../../scripts/e2e/windows.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const MACOS_BASE = process.env.E2E_MACOS_BASE ?? "macos-runner-base";
const PROGRAMS = ["node", "nodeworker", "temporald", "probe"];
// Each guest's archive name, as internal/pg/install.go expects it in the cache folder.
const PG_ARCHIVE = {
  darwin: "embedded-postgres-binaries-darwin-arm64v8-18.7.0.jar",
  linux: "embedded-postgres-binaries-linux-arm64v8-18.7.0.jar",
  windows: "embedded-postgres-binaries-windows-amd64-18.7.0.jar",
};
const PROBE_ARGS = process.env.PROBE_ARGS ?? "--timer 30s --load 200";

/** Release builds: no symbol table or DWARF, no local paths; as a release would ship. */
function build(goos) {
  const prepared = spawnSync(goExecutable(), ["run", "./_tools/preparetemporal"], {
    cwd: join(here, "../../node"),
    stdio: "inherit",
  });
  if (prepared.status !== 0) throw new Error("preparing Temporal failed");
  const out = join(here, ".build", `${goos}-arm64`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const result = spawnSync(
    goExecutable(),
    ["build", "-trimpath", "-ldflags=-s -w", "-o", out + "/", ...PROGRAMS.map((p) => `./cmd/${p}`)],
    {
      cwd: here,
      stdio: "inherit",
      env: { ...process.env, GOOS: goos, GOARCH: "arm64", CGO_ENABLED: "0" },
    },
  );
  if (result.status !== 0) throw new Error(`go build for ${goos} failed`);
  return out;
}

/** The PostgreSQL archive, downloaded once on the host (the guest checks its SHA-256 again). */
function archive(goos, cache) {
  const file = PG_ARCHIVE[goos];
  const path = join(cache, file);
  if (!existsSync(path)) {
    const name = file.replace(/^embedded-postgres-binaries-/, "").replace(/-18\.7\.0\.jar$/, "");
    const url = `https://repo1.maven.org/maven2/io/zonky/test/postgres/embedded-postgres-binaries-${name}/18.7.0/${file}`;
    mkdirSync(cache, { recursive: true });
    const result = spawnSync(hostExecutable("curl"), ["-fsSL", "-o", path, url], {
      stdio: "inherit",
    });
    if (result.status !== 0) throw new Error(`download of ${file} failed`);
  }
  return path;
}

/** A tar stream of the programs and the archive, made by the host's tar. */
function bundle(bin, jar) {
  const stage = join(here, ".build", "stage");
  rmSync(stage, { recursive: true, force: true });
  mkdirSync(join(stage, "cache"), { recursive: true });
  spawnSync(hostExecutable("cp"), ["-R", bin + "/.", stage]);
  copyFileSync(jar, join(stage, "cache", jar.split("/").pop()));
  const tar = spawnSync(hostExecutable("tar"), ["-c", "-f", "-", "--no-xattrs", "-C", stage, "."], {
    maxBuffer: 1 << 30,
    env: { ...process.env, COPYFILE_DISABLE: "1" },
  });
  if (tar.status !== 0) throw new Error("tar failed");
  return tar.stdout;
}

const GUESTS = {
  macos: {
    goos: "darwin",
    provider: () => tartProvider(),
    base: async () => MACOS_BASE,
    unpack: "rm -rf ~/spike && mkdir -p ~/spike && tar -x -f - -C ~/spike",
    describe: "sw_vers; uname -m; sysctl -n hw.ncpu hw.memsize",
    probe: (mode) =>
      `cd ~/spike && rm -rf ~/work-${mode} && ./probe --bin . --mode ${mode} --work ~/work-${mode} --cache ~/spike/cache ${PROBE_ARGS}`,
  },
  linux: {
    goos: "linux",
    provider: () =>
      qemuProvider({ host: { platform: process.platform, arch: process.arch }, user: UBUNTU_USER }),
    base: (provider) => ensureUbuntu(provider),
    unpack: "rm -rf ~/spike && mkdir -p ~/spike && tar -x -f - -C ~/spike",
    describe: "cat /etc/os-release | head -4; uname -rm; nproc; free -b | head -2",
    probe: (mode) =>
      `cd ~/spike && rm -rf ~/work-${mode} && ./probe --bin . --mode ${mode} --work ~/work-${mode} --cache ~/spike/cache ${PROBE_ARGS}`,
  },
  windows: {
    goos: "windows",
    provider: () =>
      qemuProvider({
        host: { platform: process.platform, arch: process.arch },
        user: WINDOWS_USER,
        windows: true,
      }),
    base: (provider) => ensureWindows(provider),
    raw: true,
    unpack: String.raw`cmd /c "rmdir /s /q %USERPROFILE%\spike 2>nul & mkdir %USERPROFILE%\spike && tar -x -f - -C %USERPROFILE%\spike"`,
    describe:
      "Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,BuildNumber,OSArchitecture | Format-List; (Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory; $env:NUMBER_OF_PROCESSORS",
    probe: (mode) =>
      String.raw`Set-Location "$HOME\spike"; Remove-Item -Recurse -Force "$HOME\work-${mode}" -ErrorAction SilentlyContinue; & .\probe.exe --bin . --mode ${mode} --work "$HOME\work-${mode}" --cache "$HOME\spike\cache" ${PROBE_ARGS}; exit $LASTEXITCODE`,
  },
};

async function inGuest(name) {
  const guest = GUESTS[name];
  const bin = build(guest.goos);
  const jar = archive(guest.goos, join(here, ".build", "cache"));
  const provider = guest.provider();
  const base = await guest.base(provider);
  const vm = `spike-node-temporal-${name}-${Date.now().toString(36)}`;
  const results = join(here, "results");
  mkdirSync(results, { recursive: true });
  console.log(`vm: ${name}: cloning ${base} as ${vm}`);
  await provider.clone(base, vm);
  const { child } = await provider.boot(vm);
  try {
    await provider.waitReady(vm);
    const show = (chunk) => process.stdout.write(chunk);
    const about = await provider.exec(vm, guest.describe, {});
    writeFileSync(join(results, `${name}-machine.txt`), about.stdout);
    const copied = await provider.exec(vm, guest.unpack, {
      input: Readable.from([bundle(bin, jar)]),
      raw: guest.raw,
    });
    if (copied.code !== 0) throw new Error("copying into the VM failed");
    const modes = (process.env.PROBE_MODES ?? "embedded,external").split(",");
    // Compare one mode at a time: simultaneous servers would affect the memory measurements.
    return await modes.reduce(async (previous, mode) => {
      const passed = await previous;
      console.log(`vm: ${name}: probe --mode ${mode}`);
      const { code, stdout } = await provider.exec(vm, guest.probe(mode), {});
      const json = stdout.slice(stdout.indexOf("{"));
      writeFileSync(join(results, `${name}-${mode}.json`), json);
      show(
        `vm: ${name}: ${mode} ${code === 0 ? "passed" : "FAILED"} (results/${name}-${mode}.json)\n`,
      );
      return code === 0 && passed;
    }, Promise.resolve(true));
  } finally {
    if (process.env.E2E_KEEP === "1") {
      console.log(`vm: kept ${vm} running`);
    } else {
      await provider.stop(vm);
      child.kill("SIGTERM");
      await provider.delete(vm);
    }
  }
}

const chosen = process.argv.slice(2).length > 0 ? process.argv.slice(2) : Object.keys(GUESTS);
const ok = await chosen.reduce(async (previous, name) => {
  const passed = await previous;
  if (!(name in GUESTS)) throw new Error(`unknown guest ${name}`);
  const succeeded = await inGuest(name).catch((error) => {
    console.error(`vm: ${name}: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  });
  return succeeded && passed;
}, Promise.resolve(true));
process.exitCode = ok ? 0 : 1;
