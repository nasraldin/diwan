// The per-machine installer puts the helper in Program Files. Only that protected executable
// receives the UAC prompt. The Electron process and the agent runner stay in the user's session.
import { brand } from "@diwan/contracts/brand";
import { join, win32 } from "node:path";

const packagedHelper = win32.join(brand.name.en, "resources", `${brand.slug}.exe`);

const manageService = String.raw`
$ErrorActionPreference = 'Stop'
$helper = $null
foreach ($folder in 'ProgramFiles', 'ProgramFilesX86') {
  $root = [Environment]::GetFolderPath($folder)
  if (!$root) { continue }
  $candidate = Join-Path $root '${packagedHelper.replaceAll("'", "''")}'
  if ($candidate -ieq $env:DIWAN_NODE_DESKTOP_BINARY) { $helper = $candidate; break }
}
if (!$helper -or !(Test-Path -LiteralPath $helper -PathType Leaf)) { throw 'The machine-wide desktop installation is required.' }
$arguments = ConvertFrom-Json -InputObject $env:DIWAN_NODE_DESKTOP_ARGUMENTS
if ($arguments[0] -eq 'install') {
  $arguments += '--desktop-user-sid'
  $arguments += [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
}
$process = Start-Process -FilePath $helper -WorkingDirectory (Split-Path $helper) -ArgumentList (@('desktop-machine') + $arguments) -Verb RunAs -Wait -PassThru
exit $process.ExitCode
`;

export function windowsServiceCommand(
  args: string[],
  binary: string,
): {
  binary: string;
  args: string[];
  env: NodeJS.ProcessEnv;
} {
  // Start-Process joins ArgumentList into a single Windows command line. These arguments are
  // generated from the validated build metadata and contain no whitespace or quoting syntax.
  if (!args.every((arg) => /^[a-zA-Z0-9.:/-]+$/.test(arg))) {
    throw new Error("invalid desktop service argument");
  }
  const windows = process.env["SystemRoot"];
  if (!windows) throw new Error("Windows system directory is unavailable");
  return {
    binary: join(windows, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
    args: [
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
      Buffer.from(manageService, "utf16le").toString("base64"),
    ],
    env: { DIWAN_NODE_DESKTOP_ARGUMENTS: JSON.stringify(args), DIWAN_NODE_DESKTOP_BINARY: binary },
  };
}
