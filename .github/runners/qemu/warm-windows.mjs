// Keep a dedicated Windows ARM64 QEMU guest and its interactive CI runner warm on the Mac.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { once } from "node:events";

import { WINDOWS_USER } from "../../../scripts/e2e/autounattend.mjs";
import { qemuProvider } from "../../../scripts/e2e/qemu.mjs";

const vm = "ci-windows-arm64";
const provider = qemuProvider({
  host: { platform: process.platform, arch: process.arch },
  user: WINDOWS_USER,
  windows: true,
});
const mode = process.argv[2];
if (!["prepare", "serve"].includes(mode)) throw new Error("use prepare or serve");
const images = await provider.list();
if (mode === "prepare" && !images.includes(vm)) {
  const staged = "ci-windows-arm64-seed";
  if (!images.includes("windows-runner-base")) throw new Error("prepare windows-runner-base first");
  await provider.clone("windows-runner-base", staged);
  await provider.save(staged, vm);
  await provider.delete(staged);
}
if (mode === "serve" && !images.includes(vm))
  throw new Error("prepare the warm Windows guest first");

async function guest(source, options = {}) {
  const result = await provider.exec(vm, source, {
    output: (chunk) => process.stdout.write(chunk),
    ...options,
  });
  if (result.code !== 0) throw new Error(`Windows guest command failed (exit ${result.code})`);
}

const { child } = await provider.boot(vm);
const ended = once(child, "exit");
process.on("SIGTERM", () => void provider.stop(vm));
process.on("SIGINT", () => void provider.stop(vm));
try {
  await provider.waitReady(vm);
  await guest(`Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion' |
  Select-Object DisplayVersion, CurrentBuild, UBR | ConvertTo-Json -Compress`);
  if (mode === "prepare") {
    const repo = process.env["RUNNER_REPO"];
    if (!repo || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
      throw new Error("set RUNNER_REPO to owner/repository");
    }
    await guest(readFileSync(new URL("prepare-warm-windows.ps1", import.meta.url), "utf8"));
    const registration = spawn(
      "gh",
      ["api", "-X", "POST", `repos/${repo}/actions/runners/registration-token`, "--jq", ".token"],
      { stdio: ["ignore", "pipe", "inherit"] },
    );
    const registrationDone = once(registration, "exit");
    await guest(
      String.raw`
Set-Location C:\actions-runner
$token = [Console]::In.ReadLine()
if (!(Test-Path .runner)) {
  if (!$token) { throw 'No registration token arrived' }
  & .\config.cmd --unattended --url https://github.com/${repo} --name ${vm} --labels ci-windows-arm64 --token $token
  if ($LASTEXITCODE) { throw 'Runner registration failed' }
}
$task = 'CI GitHub Actions Runner'
$action = New-ScheduledTaskAction -Execute C:\actions-runner\start-warm.cmd
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Highest
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $task -Action $action -Principal $principal -Trigger $trigger -Settings $settings -Force | Out-Null
`,
      { input: registration.stdout },
    );
    const [registrationCode] = await registrationDone;
    if (registrationCode !== 0) throw new Error("could not obtain a registration token");
    await provider.stop(vm);
  }
  const [code] = await ended;
  if (code !== 0 && mode === "serve") process.exitCode = 1;
} catch (error) {
  await provider.stop(vm);
  throw error;
}
