// CI jobs in QEMU guests on the owner's Mac, one fresh VM per job, as the macOS runner does with
// Tart (.github/runners/macos): Windows (`desktop build (windows)`, DIW-888) and Ubuntu with GNOME
// (for the Linux desktop e2e, DIW-889). Setup and operation: .github/runners/qemu/README.md.
//
//   node scripts/e2e/ci-runner.mjs prepare <windows|linux>   build the runner base image (once)
//   node scripts/e2e/ci-runner.mjs serve <windows|linux>     serve jobs until stopped (launchd)
//
// DIW-891.
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

import { WINDOWS_USER } from "./autounattend.mjs";
import { STATE, qemuProvider } from "./qemu.mjs";
import { USER as UBUNTU_USER, ensureUbuntu } from "./ubuntu.mjs";
import { ensureWindows } from "./windows.mjs";

const RUNNER_VERSION = "2.338.2";

/**
 * What each guest's runner needs: the base image name, the labels jobs ask for, and the pinned
 * downloads (SHA-256 from the GitHub Actions runner and Git for Windows release notes).
 */
export const CI_GUESTS = {
  windows: {
    base: "windows-runner-base",
    prefix: "ci-windows-job-",
    labels: {
      aarch64: ["self-hosted", "Windows", "ARM64"],
      x86_64: ["self-hosted", "Windows", "X64"],
    },
    runner: {
      aarch64: {
        url: `https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/actions-runner-win-arm64-${RUNNER_VERSION}.zip`,
        sha256: "0790e3f586c2c5388ed8e293e7cef01bd0e8a2c5c68dd0a628f848b61da4b3a7",
      },
      x86_64: {
        url: `https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/actions-runner-win-x64-${RUNNER_VERSION}.zip`,
        sha256: "a1f17aa987fc8158bc7521d284912267a0d01b7c2c4684b33c86783b5e8221cc",
      },
    },
    // Git for Windows: actions/checkout needs git, and `shell: bash` steps need its Bash.
    git: {
      aarch64: {
        url: "https://github.com/git-for-windows/git/releases/download/v2.56.1.windows.1/Git-2.56.1-arm64.exe",
        sha256: "6fe770b534a459d1158011e6ec0cd8390a3bcf44e542bee9e9a650310e111234",
      },
      x86_64: {
        url: "https://github.com/git-for-windows/git/releases/download/v2.56.1.windows.1/Git-2.56.1-64-bit.exe",
        sha256: "c330c72e10b408cc39994bfefdb63542b0d93d21699325c3e0bd874af8a5a559",
      },
    },
  },
  linux: {
    base: "linux-runner-base",
    prefix: "ci-linux-job-",
    // Not `Linux`: the repository's container runners answer [self-hosted, linux]; only jobs
    // that need a desktop session ask for this one.
    labels: {
      aarch64: ["self-hosted", "ARM64", "linux-desktop"],
      x86_64: ["self-hosted", "X64", "linux-desktop"],
    },
    runner: {
      aarch64: {
        url: `https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/actions-runner-linux-arm64-${RUNNER_VERSION}.tar.gz`,
        sha256: "670adb2f268fe21dcbb58b3db0e0aa9d5b3bddfe2c651481336e561ff86de945",
      },
      x86_64: {
        url: `https://github.com/actions/runner/releases/download/v${RUNNER_VERSION}/actions-runner-linux-x64-${RUNNER_VERSION}.tar.gz`,
        sha256: "baebf204307bac6193480852732f0aba2ae97b6c5597c244f4d5558390147c40",
      },
    },
  },
};

/** The script that installs the runner (and, on Windows, Git) into a clone of the e2e image. */
export function prepareScript(guest, system) {
  const { runner, git } = CI_GUESTS[guest];
  const pin = runner[system];
  if (guest === "windows") {
    const gitPin = git[system];
    return `function Fetch($url, $sha) {
  $file = Join-Path $env:TEMP ([IO.Path]::GetFileName($url))
  Invoke-WebRequest $url -OutFile $file -UseBasicParsing
  if ((Get-FileHash $file -Algorithm SHA256).Hash.ToLower() -ne $sha) { throw "$url does not match its pinned SHA-256" }
  return $file
}
$git = Fetch "${gitPin.url}" "${gitPin.sha256}"
# CmdTools: git and the Unix tools (bash among them) on PATH for every process.
$p = Start-Process $git -Wait -PassThru -ArgumentList '/VERYSILENT', '/NORESTART', '/SUPPRESSMSGBOXES', '/o:PathOption=CmdTools'
if ($p.ExitCode -ne 0) { throw "Git setup failed ($($p.ExitCode))" }
$zip = Fetch "${pin.url}" "${pin.sha256}"
Remove-Item -Recurse -Force C:\\actions-runner -ErrorAction SilentlyContinue
Expand-Archive $zip C:\\actions-runner
Remove-Item $zip, $git
$env:PATH = [Environment]::GetEnvironmentVariable('PATH', 'Machine')
git --version
bash --version | Select-Object -First 1
Get-Item C:\\actions-runner\\run.cmd | Select-Object -ExpandProperty Name`;
  }
  return `set -euo pipefail
cd /tmp
curl -fsSL -o runner.tar.gz "${pin.url}"
echo "${pin.sha256}  runner.tar.gz" | sha256sum -c -
rm -rf ~/actions-runner && mkdir ~/actions-runner
tar -xzf runner.tar.gz -C ~/actions-runner && rm runner.tar.gz
sudo ~/actions-runner/bin/installdependencies.sh >/dev/null
ls ~/actions-runner/run.sh`;
}

/**
 * The guest command that runs one JIT runner. The config arrives on stdin, so it never appears
 * in a process list on the host or in the guest's command line history.
 */
export function startScript(guest) {
  if (guest === "windows") {
    return `$jit = [Console]::In.ReadLine()
$env:PATH = [Environment]::GetEnvironmentVariable('PATH', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('PATH', 'User')
Set-Location C:\\actions-runner
& .\\run.cmd --jitconfig $jit
exit $LASTEXITCODE`;
  }
  // The logged-in GNOME session, so desktop e2e can open windows (as guests.mjs does).
  return `read -r jit
export XDG_RUNTIME_DIR="/run/user/$(id -u)" WAYLAND_DISPLAY=wayland-0 DISPLAY=:0
export XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=ubuntu:GNOME
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
XAUTHORITY="$(find "$XDG_RUNTIME_DIR" -maxdepth 1 -name '.mutter-Xwaylandauth.*' -print -quit)"
export XAUTHORITY
cd ~/actions-runner && exec ./run.sh --jitconfig "$jit"`;
}

function providerFor(guest) {
  const host = { platform: process.platform, arch: process.arch };
  return guest === "windows"
    ? qemuProvider({ host, user: WINDOWS_USER, windows: true })
    : qemuProvider({ host, user: UBUNTU_USER });
}

const log = (message) => console.log(`${new Date().toISOString()} ${message}`);

async function prepare(guest) {
  const provider = providerFor(guest);
  const { system } = provider.acceleration;
  const { base } = CI_GUESTS[guest];
  const image = guest === "windows" ? await ensureWindows(provider) : await ensureUbuntu(provider);
  const vm = `${base}-prep`;
  await provider.delete(vm);
  await provider.delete(base);
  await provider.clone(image, vm);
  log(`installing the Actions runner ${RUNNER_VERSION} into ${base} (from ${image})`);
  await provider.boot(vm);
  try {
    await provider.waitReady(vm);
    const done = await provider.exec(vm, prepareScript(guest, system), {
      output: (chunk) => process.stdout.write(chunk),
    });
    if (done.code !== 0) throw new Error(`preparing ${base} failed (exit ${String(done.code)})`);
  } finally {
    await provider.stop(vm);
  }
  await provider.save(vm, base);
  await provider.delete(vm);
  log(`${base} is ready`);
}

/** Asks GitHub for a one-job runner; resolves its config, or null if GitHub refused. */
function register(repo, name, labels) {
  const done = spawnSync(
    "gh",
    [
      "api",
      "-X",
      "POST",
      `repos/${repo}/actions/runners/generate-jitconfig`,
      "-f",
      `name=${name}`,
      "-F",
      "runner_group_id=1",
      "-f",
      "work_folder=_work",
      ...labels.flatMap((label) => ["-f", `labels[]=${label}`]),
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  if (done.status !== 0) return null;
  const { runner, encoded_jit_config: jit } = JSON.parse(done.stdout);
  return { id: runner.id, jit };
}

/** Offline runners of this guest a crash left registered (a runner that ran its job is gone). */
function leftoverRunners(repo, prefix) {
  const done = spawnSync(
    "gh",
    [
      "api",
      "--paginate",
      `repos/${repo}/actions/runners`,
      "--jq",
      '.runners[] | select(.status == "offline") | "\\(.id) \\(.name)"',
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  if (done.status !== 0) return [];
  return done.stdout
    .split("\n")
    .map((line) => line.split(" "))
    .filter(([id, name]) => id && name?.startsWith(prefix))
    .map(([id, name]) => ({ id: Number(id), name }));
}

const unregister = (repo, id) =>
  spawnSync("gh", ["api", "-X", "DELETE", `repos/${repo}/actions/runners/${String(id)}`], {
    stdio: "ignore",
  });

async function serve(guest) {
  const repo = process.env.RUNNER_REPO ?? "";
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo))
    throw new Error("set RUNNER_REPO to the repository, owner/name");
  const provider = providerFor(guest);
  const { system } = provider.acceleration;
  const { base, prefix, labels } = CI_GUESTS[guest];
  if (!(await provider.list()).includes(base)) {
    throw new Error(`no ${base}: build it with node scripts/e2e/ci-runner.mjs prepare ${guest}`);
  }
  // Clones a crash or a restart left behind (their QEMU died with the previous service).
  const runs = join(STATE, "runs");
  for (const old of existsSync(runs) ? readdirSync(runs) : []) {
    if (old.startsWith(prefix)) {
      log(`removing leftover ${old}`);
      await provider.delete(old);
    }
  }

  for (const old of leftoverRunners(repo, prefix)) {
    log(`unregistering leftover runner ${old.name}`);
    unregister(repo, old.id);
  }

  let current = null;
  const finish = async () => {
    const job = current;
    current = null;
    if (job === null) return;
    job.child?.kill("SIGKILL");
    await provider.delete(job.vm);
    if (job.runnerId !== null) unregister(repo, job.runnerId);
  };
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      void finish().then(() => process.exit(0));
    });
  }

  for (;;) {
    const vm = `${prefix}${String(Math.floor(Date.now() / 1000))}-${randomBytes(2).toString("hex")}`;
    const registered = register(repo, vm, labels[system]);
    if (registered === null) {
      log("could not register a runner; retrying in 60 s");
      await new Promise((resolve) => setTimeout(resolve, 60_000));
      continue;
    }
    log(`starting ${vm} (runner ${String(registered.id)})`);
    current = { vm, runnerId: registered.id, child: null };
    try {
      // Inside the try: a failed clone or boot (a full disk) still unregisters the runner.
      await provider.clone(base, vm);
      const { child } = await provider.boot(vm);
      current.child = child;
      await provider.waitReady(vm);
      const done = await provider.exec(vm, startScript(guest), {
        input: Readable.from([`${registered.jit}\n`]),
        output: (chunk) => process.stdout.write(chunk),
      });
      if (done.code === 0) {
        log(`${vm} finished its job`);
        current.runnerId = null; // A JIT runner removes itself once its job is done.
      } else {
        log(`${vm}'s runner exited with code ${String(done.code)}`);
      }
    } catch (error) {
      log(`${vm}: ${error instanceof Error ? error.message : String(error)}`);
    }
    await finish();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, guest] = process.argv.slice(2);
  if (!["prepare", "serve"].includes(command ?? "") || !(guest in CI_GUESTS)) {
    console.error("usage: node scripts/e2e/ci-runner.mjs <prepare|serve> <windows|linux>");
    process.exit(2);
  }
  try {
    await (command === "prepare" ? prepare(guest) : serve(guest));
  } catch (error) {
    console.error(`ci-runner: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
