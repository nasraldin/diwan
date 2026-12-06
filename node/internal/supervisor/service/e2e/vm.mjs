#!/usr/bin/env node
// DIW-970's evidence: the node installed as each system's service, in a fresh virtual machine
// from the e2e images of `pnpm e2e` (scripts/e2e: Tart for macOS, QEMU for Ubuntu and Windows).
// For each guest it cross-compiles three builds (1.0.0, 2.0.0, and a 3.0.0 that does not start:
// ../testdata/brokennode), copies them in with the PostgreSQL archive (the offline bundle), and:
//
//   1. install 1.0.0: the service is registered and the node answers;
//   2. restart the machine (a power cycle) and, with no client run first, the node answers;
//   3. upgrade to 2.0.0: it answers 2.0.0 with the same data (the node's identity);
//   4. upgrade to the broken build: refused, and 2.0.0 answers again, same data;
//   5. uninstall: the service is gone, the data stays; install again: the same data;
//   6. uninstall --purge: the data is gone.
//
// Results go to results/<guest>.json and results/<guest>.txt; the machine is deleted.
//
//   node vm.mjs [macos] [linux] [windows]       E2E_KEEP=1 keeps the machine
import { spawnSync } from "node:child_process";
import { hostExecutable } from "../../../../../scripts/governance/host-executable.mjs";
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

import { poll } from "../../../../../scripts/e2e/poll.mjs";
import { qemuProvider } from "../../../../../scripts/e2e/qemu.mjs";
import { tartProvider } from "../../../../../scripts/e2e/tart.mjs";
import { USER as UBUNTU_USER, ensureUbuntu } from "../../../../../scripts/e2e/ubuntu.mjs";
import { WINDOWS_USER } from "../../../../../scripts/e2e/autounattend.mjs";
import { ensureWindows } from "../../../../../scripts/e2e/windows.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const nodeDir = resolve(here, "../../../..");
const work = join(here, ".build");
const results = join(here, "results");
const MACOS_BASE = process.env.E2E_MACOS_BASE ?? "macos-runner-base";
// The PostgreSQL archive each guest needs, as node/internal/supervisor/pgdist pins it.
const PG = {
  darwin: "embedded-postgres-binaries-darwin-arm64v8-18.7.0.jar",
  linux: "embedded-postgres-binaries-linux-arm64v8-18.7.0.jar",
  windows: "embedded-postgres-binaries-windows-amd64-18.7.0.jar",
};

function sh(command, args, options = {}) {
  const r = spawnSync(command, args, { stdio: "inherit", ...options });
  if (r.status !== 0) throw new Error(`${command} ${args.join(" ")} failed`);
}

/** The three builds for goos/arm64, and the PostgreSQL archive, staged in one folder. */
function stage(goos) {
  sh("go", ["run", "./_tools/preparetemporal"], { cwd: nodeDir });
  const dir = join(work, goos);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "bundle"), { recursive: true });
  const exe = goos === "windows" ? ".exe" : "";
  const env = { ...process.env, GOOS: goos, GOARCH: "arm64", CGO_ENABLED: "0" };
  for (const [out, pkg, v] of [
    [`appnode-1.0.0${exe}`, "./cmd/appnode", "1.0.0"],
    [`appnode-2.0.0${exe}`, "./cmd/appnode", "2.0.0"],
    [`appnode-3.0.0${exe}`, "./internal/supervisor/service/testdata/brokennode", "3.0.0-broken"],
  ]) {
    sh(
      "go",
      ["build", "-trimpath", `-ldflags=-s -w -X main.version=${v}`, "-o", join(dir, out), pkg],
      {
        cwd: nodeDir,
        env,
      },
    );
  }
  const cache = join(work, "cache");
  mkdirSync(cache, { recursive: true });
  const jar = join(cache, PG[goos]);
  if (!existsSync(jar)) {
    const name = PG[goos]
      .replace(/^embedded-postgres-binaries-/, "")
      .replace(/-18\.7\.0\.jar$/, "");
    sh("curl", [
      "-fsSL",
      "-o",
      jar,
      `https://repo1.maven.org/maven2/io/zonky/test/postgres/embedded-postgres-binaries-${name}/18.7.0/${PG[goos]}`,
    ]);
  }
  copyFileSync(jar, join(dir, "bundle", PG[goos]));
  const tar = spawnSync(hostExecutable("tar"), ["-c", "-f", "-", "--no-xattrs", "-C", dir, "."], {
    maxBuffer: 1 << 30,
    env: { ...process.env, COPYFILE_DISABLE: "1" },
  });
  if (tar.status !== 0) throw new Error("tar failed");
  return tar.stdout;
}

const posix = (installed) => ({
  unpack: "rm -rf ~/e2e && mkdir -p ~/e2e && tar -x -f - -C ~/e2e && chmod +x ~/e2e/appnode-*",
  // stderr too, so a failure's reason is in the results.
  run: (cmd) => `cd ~/e2e && ${cmd} 2>&1; echo "EXIT=$?"`,
  installed,
  dataExists: (data) => `test -f ${data}/node-id && echo yes || echo no`,
  // The node killed while its PostgreSQL runs, which outlives it by design, with no service
  // manager to start it again: the service stopped, the node run by hand, then killed.
  crash: [
    `P=${installed}`,
    `"$P" stop >/dev/null`,
    `nohup "$P" serve --config "$(dirname "$P")/node.json" >/dev/null 2>&1 &`,
    `node=$!`,
    `for i in $(seq 120); do "$P" status | grep -q '"answers": true' && break; sleep 1; done`,
    `kill -9 "$node"; sleep 2`,
    `pgrep -x postgres >/dev/null && echo postgres=yes || echo postgres=no`,
  ].join("\n"),
  postgresRuns: "pgrep -x postgres >/dev/null && echo yes || echo no",
  logs: (data) =>
    `for f in ${data}/logs/service.log ${data}/logs/node.log ${data}/logs/pg_ctl.log; do echo "== $f"; tail -n 40 "$f" 2>&1; done`,
});

const GUESTS = {
  macos: {
    goos: "darwin",
    provider: () => tartProvider(),
    base: async () => MACOS_BASE,
    ...posix('"$HOME/Library/Application Support/appnode/program/appnode"'),
    data: '"$HOME/Library/Application Support/appnode/data"',
    describe: "sw_vers; uname -m",
  },
  linux: {
    goos: "linux",
    provider: () =>
      qemuProvider({ host: { platform: process.platform, arch: process.arch }, user: UBUNTU_USER }),
    base: (p) => ensureUbuntu(p),
    ...posix("~/.local/share/appnode/program/appnode"),
    data: "~/.local/share/appnode/data",
    describe: "head -4 /etc/os-release; uname -rm; systemctl --version | head -1",
  },
  windows: {
    goos: "windows",
    provider: () =>
      qemuProvider({
        host: { platform: process.platform, arch: process.arch },
        user: WINDOWS_USER,
        windows: true,
      }),
    base: (p) => ensureWindows(p),
    raw: true,
    unpack: String.raw`cmd /c "rmdir /s /q %USERPROFILE%\e2e 2>nul & mkdir %USERPROFILE%\e2e && tar -x -f - -C %USERPROFILE%\e2e"`,
    // PowerShell: the command's own exit code is printed, as the POSIX guests do. Its stderr goes
    // to a file, then is printed: piped through PowerShell, a native program's stderr becomes
    // error records that cut the script short before its exit code is printed. The shared prelude
    // stops on any error; Windows PowerShell 5.1 counts a redirected native stderr line as one, so
    // this command continues instead.
    run: (cmd) =>
      String.raw`$ErrorActionPreference = "Continue"; Set-Location "$HOME\e2e"; $err = Join-Path $env:TEMP "e2e-stderr.txt"; ${cmd.replace(/^\.\//, ".\\")} 2> $err; $code = $LASTEXITCODE; if (Test-Path $err) { Get-Content $err }; "EXIT=$code"`,
    installed: String.raw`& "$env:ProgramFiles\appnode\appnode.exe"`,
    data: String.raw`"$env:ProgramData\appnode\data"`,
    dataExists: (data) => `if (Test-Path (Join-Path ${data} "node-id")) { "yes" } else { "no" }`,
    // The service's process killed while its PostgreSQL runs; disabled first, so its recovery
    // actions cannot start it again.
    crash: [
      "sc.exe config appnode start= disabled | Out-Null",
      `$node = (Get-CimInstance Win32_Service -Filter "Name='appnode'").ProcessId`,
      "Stop-Process -Id $node -Force",
      "Start-Sleep -Seconds 3",
      'if (Get-Process postgres -ErrorAction SilentlyContinue) { "postgres=yes" } else { "postgres=no" }',
    ].join("\n"),
    postgresRuns: 'if (Get-Process postgres -ErrorAction SilentlyContinue) { "yes" } else { "no" }',
    logs: (data) =>
      `foreach ($f in "service.log","node.log","pg_ctl.log") { "== $f"; Get-Content -Tail 40 (Join-Path (Join-Path ${data} "logs") $f) -ErrorAction SilentlyContinue }; "== service control manager"; Get-WinEvent -FilterHashtable @{LogName="System"; ProviderName="Service Control Manager"} -MaxEvents 12 -ErrorAction SilentlyContinue | Format-List TimeCreated,Id,Message; Get-WinEvent -FilterHashtable @{LogName="Application"; Level=2} -MaxEvents 6 -ErrorAction SilentlyContinue | Format-List TimeCreated,ProviderName,Id,Message`,
    describe:
      "Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,BuildNumber,OSArchitecture | Format-List",
  },
};

/** The JSON a command printed (the last {...} block) and its exit code. */
function parse(out) {
  const exit = Number(/EXIT=(-?\d+)/.exec(out)?.[1] ?? "-1");
  const start = out.indexOf("{");
  const end = out.lastIndexOf("}");
  let json = null;
  if (start >= 0 && end > start) {
    try {
      json = JSON.parse(out.slice(start, end + 1));
    } catch {
      json = null;
    }
  }
  return { exit, json, out };
}

async function inGuest(name) {
  const g = GUESTS[name];
  const bundle = stage(g.goos);
  const provider = g.provider();
  const base = await g.base(provider);
  const vm = `e2e-node-service-${name}-${Date.now().toString(36)}`;
  mkdirSync(results, { recursive: true });
  const log = [];
  const record = (line) => {
    log.push(line);
    console.log(`${name}: ${line}`);
  };
  const steps = [];
  const exe = (cmd) => provider.exec(vm, g.run(cmd), {});
  let ok = true;
  const check = (step, pass, detail) => {
    steps.push({ step, pass, ...detail });
    record(`${pass ? "PASS" : "FAIL"} ${step}`);
    ok &&= pass;
  };
  // The end of the node's own logs, recorded when a case fails, so the results say why.
  const logs = async () => {
    const r = await provider.exec(vm, g.logs(g.data), {});
    record(`logs:\n${r.stdout.trim()}`);
  };
  console.log(`vm: ${name}: cloning ${base} as ${vm}`);
  await provider.clone(base, vm);
  let { child } = await provider.boot(vm);
  try {
    await provider.waitReady(vm);
    const about = await provider.exec(vm, g.describe, {});
    record(`machine:\n${about.stdout.trim()}`);
    const copied = await provider.exec(vm, g.unpack, {
      input: Readable.from([bundle]),
      raw: g.raw,
    });
    if (copied.code !== 0) throw new Error("copying into the VM failed");
    const exeName = (v) => (g.goos === "windows" ? `./appnode-${v}.exe` : `./appnode-${v}`);
    const status = async () => parse((await exe(`${g.installed} status`)).stdout);

    // 1. install
    let r = parse((await exe(`${exeName("1.0.0")} install --bundle bundle`)).stdout);
    record(`install: exit ${String(r.exit)}\n${r.out.trim()}`);
    check(
      "install registers the service and the node answers",
      r.exit === 0 && r.json?.answers === true && r.json?.version === "1.0.0",
      { output: r.json },
    );
    const id = r.json?.nodeId;

    // 2. restart the machine; no client first, then ask
    await provider.stop(vm);
    child.kill("SIGTERM");
    ({ child } = await provider.boot(vm));
    await provider.waitReady(vm);
    const after = await poll(status, {
      accept: (result) => result.json?.answers,
      deadline: Date.now() + 5 * 60_000,
      intervalMs: 5_000,
    });
    record(`after the restart:\n${after?.out.trim()}`);
    check(
      "after a restart of the machine the API answers with no client open",
      after?.json?.answers === true && after.json.version === "1.0.0" && after.json.nodeId === id,
      { output: after?.json },
    );

    // 3. upgrade to 2.0.0
    r = parse((await exe(`${g.installed} upgrade ${exeName("2.0.0")}`)).stdout);
    record(`upgrade 2.0.0: exit ${String(r.exit)}\n${r.out.trim()}`);
    check(
      "upgrade to a second build keeps the data",
      r.exit === 0 && r.json?.version === "2.0.0" && r.json?.nodeId === id,
      { output: r.json },
    );
    if (!steps.at(-1).pass) await logs();

    // 4. upgrade to the broken build
    r = parse((await exe(`${g.installed} upgrade ${exeName("3.0.0")}`)).stdout);
    const back = await status();
    record(
      `upgrade 3.0.0 (broken): exit ${String(r.exit)}\n${r.out.trim()}\nstatus after:\n${back.out.trim()}`,
    );
    check(
      "an upgrade that fails to start returns to the previous build",
      // A real exit code (not -1, "none printed") and the reason, not only a non-zero number.
      r.exit > 0 &&
        r.out.includes("returned to the previous program") &&
        back.json?.answers === true &&
        back.json.version === "2.0.0" &&
        back.json.nodeId === id,
      { output: back.json },
    );
    if (!steps.at(-1).pass) await logs();

    // 5. uninstall keeps the data; install again finds it
    r = parse((await exe(`${g.installed} uninstall`)).stdout);
    const gone = parse((await exe(`${exeName("2.0.0")} status`)).stdout);
    const kept = (await provider.exec(vm, g.dataExists(g.data), {})).stdout.trim();
    record(`uninstall: exit ${String(r.exit)}; status: ${gone.out.trim()}; data kept: ${kept}`);
    check(
      "remove leaves the data",
      r.exit === 0 && gone.json?.service === "not_installed" && kept.endsWith("yes"),
      { output: gone.json },
    );
    r = parse((await exe(`${exeName("2.0.0")} install --bundle bundle`)).stdout);
    record(`install again: exit ${String(r.exit)}\n${r.out.trim()}`);
    check(
      "installing again finds the same data",
      r.exit === 0 && r.json?.answers === true && r.json?.nodeId === id,
      { output: r.json },
    );

    // 6. the node killed, its PostgreSQL left running; uninstall --purge stops it by its record
    // (never by a program found in the data folder) and removes the data
    const crashed = (await provider.exec(vm, g.crash, {})).stdout.trim();
    r = parse((await exe(`${g.installed} uninstall --purge`)).stdout);
    const purged = (await provider.exec(vm, g.dataExists(g.data), {})).stdout.trim();
    const left = (await provider.exec(vm, g.postgresRuns, {})).stdout.trim();
    record(
      `node killed: ${crashed}\nuninstall --purge: exit ${String(r.exit)}\n${r.out.trim()}\ndata left: ${purged}; postgres left: ${left}`,
    );
    check(
      "remove stops the PostgreSQL a killed node left",
      crashed.endsWith("postgres=yes") && left.endsWith("no"),
      {},
    );
    check("remove with purge removes the data", r.exit === 0 && purged.endsWith("no"), {});
  } catch (error) {
    check(`driver: ${error instanceof Error ? error.message : String(error)}`, false, {});
  } finally {
    writeFileSync(
      join(results, `${name}.json`),
      JSON.stringify({ guest: name, pass: ok, steps }, null, 2) + "\n",
    );
    writeFileSync(join(results, `${name}.txt`), log.join("\n\n") + "\n");
    await finishGuest(provider, vm, child);
  }
  return ok;
}

async function finishGuest(provider, vm, child) {
  if (process.env.E2E_KEEP === "1") {
    console.log("vm: kept " + vm);
    return;
  }
  await provider.stop(vm);
  child.kill("SIGTERM");
  await provider.delete(vm);
}

const chosen = process.argv.slice(2).length > 0 ? process.argv.slice(2) : Object.keys(GUESTS);
const all = await chosen.reduce(async (previous, name) => {
  const passed = await previous;
  if (!(name in GUESTS)) throw new Error(`unknown guest ${name}`);
  return (await inGuest(name)) && passed;
}, Promise.resolve(true));
process.exitCode = all ? 0 : 1;
