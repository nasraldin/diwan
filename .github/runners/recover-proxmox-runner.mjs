import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export function posixListenerAction(check) {
  return `
set -eu
listener=$(pgrep -x Runner.Listener)
case "$listener" in ''|*[!0-9]*) exit 2 ;; esac
if pgrep -x Runner.Worker >/dev/null; then
  exit 2
else
  [ "$?" -eq 1 ] || exit 2
fi
${check ? 'printf "idle listener %s\\n" "$listener"' : 'kill -TERM "$listener"'}
`;
}

export function windowsListenerAction(check, now = Date.now()) {
  return `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if ($env:COMPUTERNAME -ne 'ci-windows-x64') { exit 3 }
$task = Get-ScheduledTask -TaskName 'CI GitHub Actions Runner'
if ($task.State -eq 'Disabled') { exit 3 }
if (Get-Process | Where-Object ProcessName -eq Runner.Worker) { exit 2 }
${
  check
    ? ""
    : `
$hostTime = [DateTimeOffset]::FromUnixTimeMilliseconds(${now})
function Get-ClockDrift {
  [Math]::Abs(([DateTimeOffset]::UtcNow - $hostTime).TotalSeconds)
}
if ((Get-ClockDrift) -gt 30) {
  w32tm /resync /rediscover | Out-Null
  if ($LASTEXITCODE -ne 0 -or (Get-ClockDrift) -gt 30) { exit 3 }
}
`
}
$processes = Get-Process
$listener = @($processes | Where-Object ProcessName -eq Runner.Listener)
if ($processes | Where-Object ProcessName -eq Runner.Worker) { exit 2 }
if ($listener.Count -eq 1 -and $task.State -eq 'Running') {
  if ($listener[0].Path -ne 'C:\\ci-runner\\bin\\Runner.Listener.exe') { exit 3 }
  ${check ? 'Write-Output "idle listener $($listener[0].Id)"' : "$listener[0] | Stop-Process"}
} elseif ($listener.Count -eq 0 -and $task.State -eq 'Ready') {
  ${check ? "Write-Output 'interactive runner task ready'" : "Start-ScheduledTask -InputObject $task"}
} else { exit 3 }
`;
}

function ssh(target, command, { input, identity = [] } = {}) {
  return execFileSync(
    "/usr/bin/ssh",
    [
      "-o",
      "BatchMode=yes",
      "-o",
      "UseKeychain=yes",
      "-o",
      "IdentityAgent=none",
      "-o",
      "StrictHostKeyChecking=yes",
      "-o",
      "ConnectTimeout=5",
      ...identity,
      target,
      command,
    ],
    {
      input,
      encoding: "utf8",
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
      timeout: 25_000,
    },
  );
}

function guest(command, input) {
  const result = JSON.parse(ssh("pve01-admin", `sudo -n qm guest exec ${command}`, { input }));
  if (result.exited !== 1 || !Number.isInteger(result.exitcode)) {
    throw new Error("Guest action did not finish within its timeout");
  }
  if (result.exitcode !== 0) {
    process.exitCode = result.exitcode;
    console.error(`Guest recovery refused or failed (status ${result.exitcode})`);
  } else if (result["out-data"]) {
    console.log(result["out-data"].trim());
  }
}

function main([name, mode]) {
  if (mode !== undefined && mode !== "--check") throw new Error("Unknown recovery option");
  const check = mode === "--check";
  if (name === "ci-windows-x64") {
    const encoded = Buffer.from(windowsListenerAction(check), "utf16le").toString("base64");
    guest(`321 --timeout 18 -- powershell.exe -NoProfile -EncodedCommand ${encoded}`);
    return;
  }
  if (/^ci-linux-0[1-4]$/.test(name ?? "")) {
    guest(
      `320 --timeout 18 --pass-stdin 1 -- /usr/bin/docker exec -i ${name} /bin/sh -s`,
      `[ "$(hostname -s)" = '${name}' ] || exit 3\n${posixListenerAction(check)}`,
    );
    return;
  }
  if (name !== "ci-ubuntu" && name !== "ci-fedora") {
    throw new Error("Unknown Proxmox runner");
  }
  const address = name === "ci-ubuntu" ? "192.168.68.55" : "192.168.68.56";
  const prefix = `[ "$(hostname -s)" = '${name}' ] || exit 3\n`;
  const output = ssh(`ci-admin@${address}`, "sudo -n -u ci /bin/sh -s", {
    input: prefix + posixListenerAction(check),
    identity: ["-o", "IdentitiesOnly=yes", "-i", join(homedir(), ".ssh", "pve01")],
  });
  if (output.trim()) console.log(output.trim());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    const status = error.status ?? error.code ?? "invalid response";
    console.error(`Proxmox runner recovery unavailable (${status})`);
    process.exitCode = 1;
  }
}
