// The Windows Actions runner uses SSH. Launch Electron in the guest's logged-on desktop,
// carrying over the checkout path and the tool directories set by the setup actions.
import { execFileSync } from "node:child_process";
import { inDesktopSession } from "./guests.mjs";

const quote = (text) => "'" + text.replaceAll("'", "''") + "'";
const script = inDesktopSession(`$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath ${quote(process.cwd())}
$env:PATH = ${quote(process.env.PATH)}
$pnpm = Get-Command pnpm -CommandType Application | Select-Object -First 1
& $pnpm.Source --filter @diwan/desktop run test:e2e
if ($LASTEXITCODE -ne 0) { throw "Desktop tests failed ($LASTEXITCODE)" }`);
const encoded = Buffer.from(script, "utf16le").toString("base64");
execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], {
  stdio: "inherit",
});
