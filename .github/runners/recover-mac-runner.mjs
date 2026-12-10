// Recovery commands for the persistent CI guests and containers on a Mac.
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

function run(program, args) {
  return execFileSync(program, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 20_000,
  }).trim();
}

function windowsRunner(check) {
  const service = `gui/${process.getuid()}/local.ci-runner.windows-arm64`;
  const parent = run("launchctl", ["print", service]).match(/^\s*pid = (\d+)$/m)?.[1];
  if (!parent) throw new Error("Windows VM launcher is unavailable");
  const child = run("pgrep", ["-P", parent, "-f", "^.*qemu-system-aarch64 "]);
  if (!/^\d+$/.test(child)) throw new Error("Expected one Windows QEMU process");
  const port = run("lsof", ["-nP", "-a", "-p", child, "-iTCP", "-sTCP:LISTEN", "-Fn"]).match(
    /^n127\.0\.0\.1:(\d+)$/m,
  )?.[1];
  if (!port) throw new Error("Windows VM SSH port is unavailable");

  const image = join(homedir(), ".desktop-e2e", "images", "ci-windows-arm64");
  const action = check
    ? 'Write-Output ("Windows guest reachable, clock drift: {0:N0} seconds" -f (Get-ClockDrift))'
    : String.raw`
$task = Get-ScheduledTask -TaskName 'CI GitHub Actions Runner'
if ($task.State -eq 'Disabled') { exit 2 }
if (Get-Process | Where-Object ProcessName -eq Runner.Worker) { exit 2 }
if ((Get-ClockDrift) -gt 30) {
  w32tm /resync /rediscover | Out-Null
  if ($LASTEXITCODE -ne 0 -or (Get-ClockDrift) -gt 30) { exit 3 }
}
$processes = Get-Process
$listener = @($processes | Where-Object ProcessName -eq Runner.Listener)
if ($processes | Where-Object ProcessName -eq Runner.Worker) { exit 2 }
if ($listener.Count -eq 1 -and $task.State -eq 'Running') {
  if ($listener[0].Path -ne 'C:\actions-runner\bin\Runner.Listener.exe') { exit 2 }
  $listener[0] | Stop-Process
} elseif ($listener.Count -eq 0 -and $task.State -eq 'Ready') {
  Start-ScheduledTask -InputObject $task
} else { exit 2 }`;
  const clock = `$hostTime = [DateTimeOffset]::FromUnixTimeMilliseconds(${Date.now()})
function Get-ClockDrift {
  [Math]::Abs(([DateTimeOffset]::UtcNow - $hostTime).TotalSeconds)
}`;
  const script = Buffer.from(
    `$ErrorActionPreference = 'Stop'\n${clock}\n${action}`,
    "utf16le",
  ).toString("base64");
  return run("ssh", [
    "-o",
    "BatchMode=yes",
    "-o",
    "ConnectTimeout=5",
    "-o",
    "IdentitiesOnly=yes",
    "-o",
    "HostKeyAlias=e2e-guest",
    "-o",
    "StrictHostKeyChecking=yes",
    "-o",
    `UserKnownHostsFile=${join(image, "known_hosts")}`,
    "-i",
    join(image, "id_ed25519"),
    "-p",
    port,
    "tester@127.0.0.1",
    "powershell.exe",
    "-NoProfile",
    "-EncodedCommand",
    script,
  ]);
}

const stopIdleListener = `
set -eu
listener=$(pgrep -x Runner.Listener)
case "$listener" in ''|*[!0-9]*) exit 2 ;; esac
if pgrep -x Runner.Worker >/dev/null; then
  exit 2
else
  [ "$?" -eq 1 ] || exit 2
fi
kill -TERM "$listener"
`;

const [, , runner, flag] = process.argv;
if (flag !== undefined && flag !== "--check") throw new Error("Unknown recovery option");
const check = flag === "--check";
if (runner === "ci-windows-arm64") {
  console.log(windowsRunner(check));
} else if (runner === "ci-macos") {
  console.log(
    run("tart", [
      "exec",
      runner,
      "bash",
      "-c",
      check ? "pgrep -x Runner.Listener" : stopIdleListener,
    ]),
  );
} else if (/^diwan-linux-arm64-runner(?:-[23])?$/.test(runner ?? "")) {
  console.log(
    run("docker", [
      "exec",
      runner,
      "sh",
      "-c",
      check ? "pgrep -x Runner.Listener" : stopIdleListener,
    ]),
  );
} else {
  throw new Error("No local recovery command for this runner");
}
