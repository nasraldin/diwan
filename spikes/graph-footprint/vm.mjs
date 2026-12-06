#!/usr/bin/env node
// Runs the DIW-951 measurements in a fresh Ubuntu 24.04 virtual machine with 16 GB of memory
// and 8 processors (a laptop-sized machine), with the e2e machinery of `pnpm e2e`
// (scripts/e2e, QEMU). It cross-compiles the program, copies it in with the Neo4j and Java
// archives, runs it, saves the report to results/, and deletes the machine.
//
//   node vm.mjs                 FOOTPRINT_ARGS="--sizes 100000" node vm.mjs
//   E2E_KEEP=1 keeps the machine running for inspection.
import { spawnSync } from "node:child_process";
import { hostExecutable } from "../../scripts/governance/host-executable.mjs";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

import { qemuProvider } from "../../scripts/e2e/qemu.mjs";
import { USER, ensureUbuntu } from "../../scripts/e2e/ubuntu.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const MEMORY_MB = 16384;
const CPUS = 8;
// The archives internal/neo/install.go expects in its cache; it checks their SHA-256 again.
const ARCHIVES = [
  "https://dist.neo4j.org/neo4j-community-2026.10.2-unix.tar.gz",
  "https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.11%2B10/OpenJDK21U-jre_aarch64_linux_hotspot_21.0.11_10.tar.gz",
];
const ARGS = process.env.FOOTPRINT_ARGS ?? "";
// The report's name: results/<name>.json.
const REPORT = process.env.FOOTPRINT_REPORT ?? "linux-16gb";

function sh(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: "inherit", ...options });
  if (result.status !== 0) throw new Error(`${command} ${args[0] ?? ""} failed`);
  return result;
}

const stage = join(here, ".build", "stage");
rmSync(stage, { recursive: true, force: true });
mkdirSync(join(stage, "cache"), { recursive: true });
sh("go", ["build", "-trimpath", "-ldflags=-s -w", "-o", stage + "/", "./cmd/footprint"], {
  cwd: here,
  env: { ...process.env, GOOS: "linux", GOARCH: "arm64", CGO_ENABLED: "0" },
});
const cache = join(here, ".build", "cache");
mkdirSync(cache, { recursive: true });
for (const url of ARCHIVES) {
  const file = decodeURIComponent(url.split("/").pop());
  if (!existsSync(join(cache, file))) sh("curl", ["-fsSL", "-o", join(cache, file), url]);
  sh("cp", [join(cache, file), join(stage, "cache", file)]);
}
const tar = spawnSync(hostExecutable("tar"), ["-c", "-f", "-", "--no-xattrs", "-C", stage, "."], {
  maxBuffer: 1 << 30,
  env: { ...process.env, COPYFILE_DISABLE: "1" },
});
if (tar.status !== 0) throw new Error("tar failed");

const provider = qemuProvider({
  host: { platform: process.platform, arch: process.arch },
  user: USER,
  cpus: CPUS,
  memoryMb: MEMORY_MB,
});
const base = await ensureUbuntu(provider);
const vm = `spike-graph-footprint-${Date.now().toString(36)}`;
const results = join(here, "results");
mkdirSync(results, { recursive: true });
await provider.clone(base, vm);
const { child } = await provider.boot(vm);
let code = 1;
try {
  await provider.waitReady(vm);
  const about = await provider.exec(
    vm,
    "cat /etc/os-release | head -4; uname -rm; nproc; free -b | head -2; df -h ~ | tail -1",
    {},
  );
  writeFileSync(join(results, "linux-machine.txt"), about.stdout);
  const copied = await provider.exec(
    vm,
    "rm -rf ~/spike && mkdir -p ~/spike && tar -x -f - -C ~/spike",
    {
      input: Readable.from([tar.stdout]),
    },
  );
  if (copied.code !== 0) throw new Error("copying into the VM failed");
  console.log(
    `vm: running footprint in ${vm} (${String(CPUS)} CPUs, ${String(MEMORY_MB / 1024)} GB)`,
  );
  const run = await provider.exec(
    vm,
    `cd ~/spike && ./footprint --work ~/work --cache ~/spike/cache ${ARGS}`,
    {},
  );
  code = run.code;
  writeFileSync(join(results, `${REPORT}.json`), run.stdout.slice(run.stdout.indexOf("{")));
  console.log(`vm: footprint ${code === 0 ? "finished" : "FAILED"} (results/${REPORT}.json)`);
} finally {
  if (process.env.E2E_KEEP === "1") console.log(`vm: kept ${vm} running`);
  else {
    await provider.stop(vm);
    child.kill("SIGTERM");
    await provider.delete(vm);
  }
}
process.exitCode = code;
