// What differs between the guest OSes `pnpm e2e` runs in: where its base image comes from, how
// Node.js and pnpm are installed, and the environment the desktop app needs there. The flow that
// uses these is run.mjs. DIW-887 (macOS), DIW-891 (Linux and Windows).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { WINDOWS_GIT, installWindowsGit } from "./windows-git.mjs";

const GUEST_REPO = "~/workspace";
function pinnedGoVersion() {
  return readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".go-version"),
    "utf8",
  ).trim();
}
/** POSIX guests: the snapshot is unpacked by tar in the shell. */
const posixCopy = {
  raw: false,
  unpack: `rm -rf ${GUEST_REPO} && mkdir -p ${GUEST_REPO} && tar -x -f - -C ${GUEST_REPO}`,
  packScreenshots: `tar -c -f - -C ${GUEST_REPO}/apps/desktop/e2e screenshots`,
};

/** Node.js from nodejs.org, checked against its SHASUMS256, and pnpm, under ~/.e2e-node. */
function installTools({ node, pnpm }, archive, verify) {
  return String.raw`set -euo pipefail
cd /tmp
file=node-v${node}-${archive}.tar.xz
curl -fsSLO "https://nodejs.org/dist/v${node}/$file"
curl -fsSL "https://nodejs.org/dist/v${node}/SHASUMS256.txt" | grep " $file\$" | ${verify}
rm -rf ~/.e2e-node && mkdir -p ~/.e2e-node
tar -xJf "$file" -C ~/.e2e-node --strip-components 1 && rm "$file"
export PATH="$HOME/.e2e-node/bin:$PATH"
npm install --global --prefix ~/.e2e-node "pnpm@${pnpm}"
node --version && pnpm --version`;
}

// SHA-256 values published with the archives at go.dev/dl.
const goChecksums = {
  "go1.27.5.darwin-arm64.tar.gz":
    "fc3e42ad253316ca380b8c79650e5949a2070035240bcba14020400eef19d2b0",
  "go1.27.5.linux-amd64.tar.gz": "174b28eaedab04ef98bf14ee72d24122d14f66fcde618c76028b61d9f88fff91",
  "go1.27.5.linux-arm64.tar.gz": "6646f0fca41f88090aef3ebbfc2b93a80b33c329f16f8a140302809eea0ebbdb",
  "go1.27.5.windows-amd64.zip": "d32fac0b088b92c35df5c230fd5e8a71f3b68c5196c5c53dd349cbcb989e1847",
  "go1.27.5.windows-arm64.zip": "b7e41817ec8dac63a69df507c489b0ea4d958e7fd14fd16e2cf3656b14abf2ef",
};

function goChecksum(file) {
  if (!goChecksums[file]) throw new Error(`missing Go archive checksum for ${file}`);
  return goChecksums[file];
}

export function installGo(archive) {
  const file = `go${pinnedGoVersion()}.${archive}.tar.gz`;
  const verify = archive.startsWith("darwin") ? "shasum -a 256 -c -" : "sha256sum -c -";
  return `file="${file}"
curl -fsSLO "https://go.dev/dl/$file"
echo "${goChecksum(file)}  $file" | ${verify}
rm -rf ~/.e2e-go && mkdir -p ~/.e2e-go
tar -xzf "$file" -C ~/.e2e-go --strip-components 1 && rm "$file"
"$HOME/.e2e-go/bin/go" version`;
}

/** Fills the caches every run reuses: the pnpm store, the Go module cache, Electron. */
function warmCaches(archive) {
  return `set -euo pipefail
export PATH="$HOME/.e2e-node/bin:$HOME/.e2e-go/bin:$PATH"
cd /tmp
${installGo(archive)}
cd ${GUEST_REPO}
pnpm install --frozen-lockfile
pnpm turbo run build --filter=@diwan/desktop...
(cd node && go run ./_tools/preparetemporal && go mod download)
(cd apps/desktop && node -e 'require("electron")' >/dev/null)
cd ~ && rm -rf ${GUEST_REPO}`;
}

function runTests({ session, keychain = "" }) {
  return `set -euo pipefail
export PATH="$HOME/.e2e-node/bin:$HOME/.e2e-go/bin:$PATH"
${session}
cd ${GUEST_REPO}
pnpm install --frozen-lockfile --prefer-offline
pnpm turbo run build --filter=@diwan/desktop...
${keychain}pnpm --filter @diwan/desktop run test:e2e`;
}

/** The logged-in GNOME session (Wayland, with XWayland), for a test started over SSH. */
const GNOME_SESSION = `export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export WAYLAND_DISPLAY=wayland-0 DISPLAY=:0 XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=ubuntu:GNOME
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
# XWayland's key, so X11 clients (Electron's default) may open windows as in the real session.
XAUTHORITY="$(find "$XDG_RUNTIME_DIR" -maxdepth 1 -name '.mutter-Xwaylandauth.*' -print -quit)"
export XAUTHORITY`;

/**
 * PowerShell (Windows PowerShell 5.1, the one Windows ships): a native command's exit code does
 * not stop a script, so every step goes through `Run`, which does.
 */
const PS_PRELUDE = String.raw`function Run { $command = $args[0]; [object[]]$rest = @($args | Select-Object -Skip 1); & $command @rest; if ($LASTEXITCODE -ne 0) { throw "$command failed ($LASTEXITCODE)" } }
$ProgressPreference = 'SilentlyContinue'
$env:PATH = "$HOME\.e2e-go\bin;$HOME\.e2e-node;$env:PATH"`;

function windowsInstallTools({ node, pnpm }, archive) {
  return `${PS_PRELUDE}
$file = "node-v${node}-${archive}.zip"
$zip = Join-Path $env:TEMP $file
Invoke-WebRequest "https://nodejs.org/dist/v${node}/$file" -OutFile $zip
$sums = (Invoke-WebRequest "https://nodejs.org/dist/v${node}/SHASUMS256.txt" -UseBasicParsing).Content -split "\`n"
$expected = (($sums | Where-Object { $_ -match " $([regex]::Escape($file))$" }) -split ' ')[0]
if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne $expected) { throw "$file does not match SHASUMS256.txt" }
Remove-Item -Recurse -Force "$HOME\\.e2e-node", "$env:TEMP\\node-x" -ErrorAction SilentlyContinue
Expand-Archive $zip "$env:TEMP\\node-x"
Move-Item "$env:TEMP\\node-x\\node-v${node}-${archive}" "$HOME\\.e2e-node"
Remove-Item $zip
Run npm install --global --prefix "$HOME\\.e2e-node" "pnpm@${pnpm}"
Run node --version
Run pnpm --version`;
}

function windowsWarmCaches(goArchive) {
  const file = `go${pinnedGoVersion()}.${goArchive}.zip`;
  return String.raw`${PS_PRELUDE}
$file = "${file}"
$zip = Join-Path $env:TEMP $file
Invoke-WebRequest "https://go.dev/dl/$file" -OutFile $zip
if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne "${goChecksum(file)}") { throw "$file does not match its pinned SHA-256" }
Remove-Item -Recurse -Force "$HOME\.e2e-go", "$env:TEMP\go-x" -ErrorAction SilentlyContinue
Expand-Archive $zip "$env:TEMP\go-x"
Move-Item "$env:TEMP\go-x\go" "$HOME\.e2e-go"
Remove-Item $zip
Run go version
${installWindowsGit(WINDOWS_GIT[goArchive === "windows-arm64" ? "aarch64" : "x86_64"])}
Remove-Item $git
$env:PATH = "$env:ProgramFiles\Git\cmd;$env:PATH"
Run git --version
Set-Location "$HOME\workspace"
Run pnpm install --frozen-lockfile
Run pnpm turbo run build --filter=@diwan/desktop...
Push-Location node; Run go run ./_tools/preparetemporal; Run go mod download; Pop-Location
# Double quotes outside: Windows PowerShell drops embedded double quotes from native arguments.
Push-Location apps\desktop; Run node -e "require('electron')"; Pop-Location
Set-Location $HOME
Remove-Item -Recurse -Force "$HOME\workspace"`;
}

/**
 * Runs a PowerShell script in the logged-on desktop session instead of SSH's session 0, which
 * has no interactive desktop: Electron cannot open a window there. The scheduled task runs as
 * the signed-in guest administrator so the node installer can register its Windows service.
 */
export function inDesktopSession(script, name = "e2e-desktop") {
  return `$dir = Join-Path $env:TEMP '${name}'
Remove-Item -Recurse -Force $dir -ErrorAction SilentlyContinue
New-Item -ItemType Directory $dir | Out-Null
$log = Join-Path $dir 'output.log'
$done = Join-Path $dir 'exit-code'
$inner = @'
${script}
'@
$wrapper = @"
\`$code = 1
try {
  & { $inner } *>&1 | Out-File -Append -Encoding utf8 -Width 4096 '$log'
  \`$code = 0
} catch {
  \`$_ | Out-File -Append -Encoding utf8 -Width 4096 '$log'
}
Set-Content -Path '$done' -Value \`$code
"@
Set-Content -Path (Join-Path $dir 'run.ps1') -Value $wrapper -Encoding utf8
$command = "powershell -NoProfile -ExecutionPolicy Bypass -File $dir\\run.ps1"
schtasks /create /tn ${name} /tr $command /sc once /st 00:00 /it /rl highest /f | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Could not create the desktop task" }
schtasks /run /tn ${name} | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Could not start the desktop task" }
$shown = 0
while ($true) {
  $finished = Test-Path $done
  if (Test-Path $log) {
    $text = Get-Content $log -Raw
    if ($text -and $text.Length -gt $shown) { [Console]::Out.Write($text.Substring($shown)); $shown = $text.Length }
  }
  if ($finished) { break }
  Start-Sleep -Seconds 2
}
schtasks /delete /tn ${name} /f | Out-Null
exit [int](Get-Content $done)`;
}

const windowsRunTests = inDesktopSession(String.raw`${PS_PRELUDE}
Set-Location "$HOME\workspace"
Run pnpm install --frozen-lockfile --prefer-offline
Run pnpm turbo run build --filter=@diwan/desktop...
Run pnpm --filter @diwan/desktop run test:e2e`);

/** The recipe for `guest`; `system` is the QEMU guest CPU (Linux and Windows). */
export function recipe(guest, system) {
  if (guest === "macos") {
    return {
      guest,
      prefix: "e2e-macos-",
      ...posixCopy,
      installTools: (tools) => installTools(tools, "darwin-arm64", "shasum -a 256 -c -"),
      warmCaches: warmCaches("darwin-arm64"),
      runTests: runTests({ session: "", keychain: "bash scripts/e2e/macos-keychain.sh " }),
    };
  }
  if (guest === "linux") {
    const archive = system === "aarch64" ? "linux-arm64" : "linux-x64";
    const goArchive = system === "aarch64" ? "linux-arm64" : "linux-amd64";
    return {
      guest,
      prefix: `e2e-linux-${system}-`,
      ...posixCopy,
      installTools: (tools) => installTools(tools, archive, "sha256sum -c -"),
      warmCaches: warmCaches(goArchive),
      runTests: runTests({ session: GNOME_SESSION }),
    };
  }
  if (guest === "windows") {
    const archive = system === "aarch64" ? "win-arm64" : "win-x64";
    return {
      guest,
      prefix: `e2e-windows-${system}-`,
      // cmd.exe with Windows' own tar.exe: a PowerShell pipe would turn the binary stream into text.
      raw: true,
      unpack: String.raw`cmd /c "rmdir /s /q %USERPROFILE%\workspace 2>nul & mkdir %USERPROFILE%\workspace && tar -x -f - -C %USERPROFILE%\workspace"`,
      packScreenshots: String.raw`cmd /c "tar -c -f - -C %USERPROFILE%\workspace\apps\desktop\e2e screenshots"`,
      installTools: (tools) => windowsInstallTools(tools, archive),
      warmCaches: windowsWarmCaches(system === "aarch64" ? "windows-arm64" : "windows-amd64"),
      runTests: windowsRunTests,
    };
  }
  throw new Error(`no recipe for ${guest} guests`);
}
