// What differs between the guest OSes `pnpm e2e` runs in: where its base image comes from, how
// Node.js and pnpm are installed, and the environment the desktop app needs there. The flow that
// uses these is run.mjs. DIW-887 (macOS), DIW-891 (Linux and Windows).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const GUEST_REPO = "~/workspace";
const GO_VERSION = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "..", "..", ".go-version"),
  "utf8",
).trim();
/** POSIX guests: the snapshot is unpacked by tar in the shell. */
const posixCopy = {
  raw: false,
  unpack: `rm -rf ${GUEST_REPO} && mkdir -p ${GUEST_REPO} && tar -x -f - -C ${GUEST_REPO}`,
  packScreenshots: `tar -c -f - -C ${GUEST_REPO}/apps/desktop/e2e screenshots`,
};

/** Node.js from nodejs.org, checked against its SHASUMS256, and pnpm, under ~/.e2e-node. */
function installTools({ node, pnpm }, archive, verify) {
  return `set -euo pipefail
cd /tmp
file=node-v${node}-${archive}.tar.xz
curl -fsSLO "https://nodejs.org/dist/v${node}/$file"
curl -fsSL "https://nodejs.org/dist/v${node}/SHASUMS256.txt" | grep " $file\\$" | ${verify}
rm -rf ~/.e2e-node && mkdir -p ~/.e2e-node
tar -xJf "$file" -C ~/.e2e-node --strip-components 1 && rm "$file"
export PATH="$HOME/.e2e-node/bin:$PATH"
npm install --global --prefix ~/.e2e-node "pnpm@${pnpm}"
node --version && pnpm --version`;
}

/**
 * Go from go.dev for the guest, under ~/.e2e-go. The tarball is not checked against a pinned
 * checksum here (CI's setup-go verifies the same version). `archive` is go.dev's name
 * (`darwin-arm64`, `linux-amd64`, …).
 */
function installGo(archive) {
  const file = `go${GO_VERSION}.${archive}.tar.gz`;
  return `file="${file}"
curl -fsSLO "https://go.dev/dl/$file"
rm -rf ~/.e2e-go && mkdir -p ~/.e2e-go
tar -xzf "$file" -C ~/.e2e-go --strip-components 1 && rm "$file"
go version`;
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

function runTests({ session }) {
  return `set -euo pipefail
export PATH="$HOME/.e2e-node/bin:$HOME/.e2e-go/bin:$PATH"
${session}
cd ${GUEST_REPO}
pnpm install --frozen-lockfile --prefer-offline
pnpm turbo run build --filter=@diwan/desktop...
pnpm --filter @diwan/desktop run test:e2e`;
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
const PS_PRELUDE = `function Run { $command = $args[0]; [object[]]$rest = @($args | Select-Object -Skip 1); & $command @rest; if ($LASTEXITCODE -ne 0) { throw "$command failed ($LASTEXITCODE)" } }
$ProgressPreference = 'SilentlyContinue'
$env:PATH = "$HOME\\.e2e-go\\bin;$HOME\\.e2e-node;$env:PATH"`;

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
  const file = `go${GO_VERSION}.${goArchive}.zip`;
  return `${PS_PRELUDE}
$file = "${file}"
$zip = Join-Path $env:TEMP $file
Invoke-WebRequest "https://go.dev/dl/$file" -OutFile $zip
Remove-Item -Recurse -Force "$HOME\\.e2e-go", "$env:TEMP\\go-x" -ErrorAction SilentlyContinue
Expand-Archive $zip "$env:TEMP\\go-x"
Move-Item "$env:TEMP\\go-x\\go" "$HOME\\.e2e-go"
Remove-Item $zip
Run go version
Set-Location "$HOME\\workspace"
Run pnpm install --frozen-lockfile
Run pnpm turbo run build --filter=@diwan/desktop...
Push-Location node; Run go run ./_tools/preparetemporal; Run go mod download; Pop-Location
# Double quotes outside: Windows PowerShell drops embedded double quotes from native arguments.
Push-Location apps\\desktop; Run node -e "require('electron')"; Pop-Location
Set-Location $HOME
Remove-Item -Recurse -Force "$HOME\\workspace"`;
}

/**
 * Runs a PowerShell script in the logged-on desktop session instead of SSH's session 0, which
 * has no interactive desktop: Electron cannot open a window there. A scheduled task with /it
 * runs it as the account that logged on; its output is streamed back and its exit code returned.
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
schtasks /create /tn ${name} /tr $command /sc once /st 00:00 /it /f | Out-Null
schtasks /run /tn ${name} | Out-Null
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

const windowsRunTests = inDesktopSession(`${PS_PRELUDE}
Set-Location "$HOME\\workspace"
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
      runTests: runTests({ session: "" }),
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
      unpack: `cmd /c "rmdir /s /q %USERPROFILE%\\workspace 2>nul & mkdir %USERPROFILE%\\workspace && tar -x -f - -C %USERPROFILE%\\workspace"`,
      packScreenshots: `cmd /c "tar -c -f - -C %USERPROFILE%\\workspace\\apps\\desktop\\e2e screenshots"`,
      installTools: (tools) => windowsInstallTools(tools, archive),
      warmCaches: windowsWarmCaches(system === "aarch64" ? "windows-arm64" : "windows-amd64"),
      runTests: windowsRunTests,
    };
  }
  throw new Error(`no recipe for ${guest} guests`);
}
