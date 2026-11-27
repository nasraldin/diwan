// The Windows Actions runner uses SSH. Launch Electron in the guest's logged-on desktop,
// carrying over the checkout path and the tool directories set by the setup actions.
import { execFileSync } from "node:child_process";
import { win32 } from "node:path";
import { inDesktopSession } from "./guests.mjs";

const quote = (text) => "'" + text.replaceAll("'", "''") + "'";
const script = inDesktopSession(`$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath ${quote(process.cwd())}
$env:PATH = ${quote(process.env.PATH)}
$pnpm = Get-Command pnpm -CommandType Application | Select-Object -First 1
# Windows PowerShell 5.1 turns captured native stderr into non-terminating errors.
# Keep that output in the task log and let pnpm's exit code decide the result.
$ErrorActionPreference = 'Continue'
& $pnpm.Source --filter @diwan/desktop run test:e2e 2>&1 | ForEach-Object { $_.ToString() }
if ($LASTEXITCODE -ne 0) { throw "Desktop tests failed ($LASTEXITCODE)" }`);
const encoded = Buffer.from(script, "utf16le").toString("base64");
const systemRoot = process.env.SystemRoot;
if (!systemRoot || !win32.isAbsolute(systemRoot)) throw new Error("Windows system root is missing");
const powershell = win32.join(
  systemRoot,
  "System32",
  "WindowsPowerShell",
  "v1.0",
  "powershell.exe",
);
execFileSync(powershell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], {
  stdio: "inherit",
});
