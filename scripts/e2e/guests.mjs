// What differs between the guest OSes `pnpm e2e` runs in: where its base image comes from, how
// Node.js and pnpm are installed, and the environment the desktop app needs there. The flow that
// uses these is run.mjs. DIW-887 (macOS), DIW-891 (Linux and Windows).
const GUEST_REPO = "~/diwan";
/** POSIX guests: the snapshot is unpacked by tar in the shell. */
const posixCopy = {
  raw: false,
  unpack: `rm -rf ${GUEST_REPO} && mkdir -p ${GUEST_REPO} && tar -x -f - -C ${GUEST_REPO}`,
  packScreenshots: `tar -c -f - -C ${GUEST_REPO}/apps/desktop/e2e screenshots`,
};

/** Node.js from nodejs.org, checked against its SHASUMS256, and pnpm, under ~/.diwan-node. */
function installTools({ node, pnpm }, archive, verify) {
  return `set -euo pipefail
cd /tmp
file=node-v${node}-${archive}.tar.xz
curl -fsSLO "https://nodejs.org/dist/v${node}/$file"
curl -fsSL "https://nodejs.org/dist/v${node}/SHASUMS256.txt" | grep " $file\\$" | ${verify}
rm -rf ~/.diwan-node && mkdir -p ~/.diwan-node
tar -xJf "$file" -C ~/.diwan-node --strip-components 1 && rm "$file"
export PATH="$HOME/.diwan-node/bin:$PATH"
npm install --global --prefix ~/.diwan-node "pnpm@${pnpm}"
node --version && pnpm --version`;
}

/** Fills the caches every run reuses: the pnpm store, the vendored programs, Electron. */
const warmCaches = `set -euo pipefail
export PATH="$HOME/.diwan-node/bin:$PATH"
cd ${GUEST_REPO}
pnpm install --frozen-lockfile
pnpm turbo run build --filter=@diwan/desktop...
pnpm --filter @diwan/desktop run vendor
(cd apps/desktop && node -e 'require("electron")' >/dev/null)
rm -rf ~/vendor-cache && mv apps/desktop/vendor ~/vendor-cache
cd ~ && rm -rf ${GUEST_REPO}`;

function runTests({ copy, session }) {
  return `set -euo pipefail
export PATH="$HOME/.diwan-node/bin:$PATH"
${session}
cd ${GUEST_REPO}
pnpm install --frozen-lockfile --prefer-offline
${copy} ~/vendor-cache apps/desktop/vendor
pnpm turbo run build --filter=@diwan/desktop...
pnpm --filter @diwan/desktop run test:e2e`;
}

/** The logged-in GNOME session (Wayland, with XWayland), for a test started over SSH. */
const GNOME_SESSION = `export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export WAYLAND_DISPLAY=wayland-0 DISPLAY=:0
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"`;

/**
 * PowerShell (Windows PowerShell 5.1, the one Windows ships): a native command's exit code does
 * not stop a script, so every step goes through `Run`, which does.
 */
const PS_PRELUDE = `function Run { $command = $args[0]; [object[]]$rest = @($args | Select-Object -Skip 1); & $command @rest; if ($LASTEXITCODE -ne 0) { throw "$command failed ($LASTEXITCODE)" } }
$ProgressPreference = 'SilentlyContinue'
$env:PATH = "$HOME\\.diwan-node;$env:PATH"`;

function windowsInstallTools({ node, pnpm }, archive) {
  return `${PS_PRELUDE}
$file = "node-v${node}-${archive}.zip"
$zip = Join-Path $env:TEMP $file
Invoke-WebRequest "https://nodejs.org/dist/v${node}/$file" -OutFile $zip
$sums = (Invoke-WebRequest "https://nodejs.org/dist/v${node}/SHASUMS256.txt" -UseBasicParsing).Content -split "\`n"
$expected = (($sums | Where-Object { $_ -match " $([regex]::Escape($file))$" }) -split ' ')[0]
if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne $expected) { throw "$file does not match SHASUMS256.txt" }
Remove-Item -Recurse -Force "$HOME\\.diwan-node", "$env:TEMP\\node-x" -ErrorAction SilentlyContinue
Expand-Archive $zip "$env:TEMP\\node-x"
Move-Item "$env:TEMP\\node-x\\node-v${node}-${archive}" "$HOME\\.diwan-node"
Remove-Item $zip
Run npm install --global --prefix "$HOME\\.diwan-node" "pnpm@${pnpm}"
Run node --version
Run pnpm --version`;
}

const windowsWarmCaches = `${PS_PRELUDE}
Set-Location "$HOME\\diwan"
Run pnpm install --frozen-lockfile
Run pnpm turbo run build --filter=@diwan/desktop...
Run pnpm --filter @diwan/desktop run vendor
# Double quotes outside: Windows PowerShell drops embedded double quotes from native arguments.
Push-Location apps\\desktop; Run node -e "require('electron')"; Pop-Location
Remove-Item -Recurse -Force "$HOME\\vendor-cache" -ErrorAction SilentlyContinue
Move-Item apps\\desktop\\vendor "$HOME\\vendor-cache"
Set-Location $HOME
Remove-Item -Recurse -Force "$HOME\\diwan"`;

const windowsRunTests = `${PS_PRELUDE}
Set-Location "$HOME\\diwan"
Run pnpm install --frozen-lockfile --prefer-offline
Copy-Item -Recurse "$HOME\\vendor-cache" apps\\desktop\\vendor
Run pnpm turbo run build --filter=@diwan/desktop...
Run pnpm --filter @diwan/desktop run test:e2e`;

/** The recipe for `guest`; `system` is the QEMU guest CPU (Linux and Windows). */
export function recipe(guest, system) {
  if (guest === "macos") {
    return {
      guest,
      prefix: "diwan-e2e-macos-",
      ...posixCopy,
      installTools: (tools) => installTools(tools, "darwin-arm64", "shasum -a 256 -c -"),
      warmCaches,
      runTests: runTests({ copy: "cp -Rc", session: "" }),
    };
  }
  if (guest === "linux") {
    const archive = system === "aarch64" ? "linux-arm64" : "linux-x64";
    return {
      guest,
      prefix: `diwan-e2e-linux-${system}-`,
      ...posixCopy,
      installTools: (tools) => installTools(tools, archive, "sha256sum -c -"),
      warmCaches,
      runTests: runTests({ copy: "cp -R", session: GNOME_SESSION }),
    };
  }
  if (guest === "windows") {
    const archive = system === "aarch64" ? "win-arm64" : "win-x64";
    return {
      guest,
      prefix: `diwan-e2e-windows-${system}-`,
      // cmd.exe with Windows' own tar.exe: a PowerShell pipe would turn the binary stream into text.
      raw: true,
      unpack: `cmd /c "rmdir /s /q %USERPROFILE%\\diwan 2>nul & mkdir %USERPROFILE%\\diwan && tar -x -f - -C %USERPROFILE%\\diwan"`,
      packScreenshots: `cmd /c "tar -c -f - -C %USERPROFILE%\\diwan\\apps\\desktop\\e2e screenshots"`,
      installTools: (tools) => windowsInstallTools(tools, archive),
      warmCaches: windowsWarmCaches,
      runTests: windowsRunTests,
    };
  }
  throw new Error(`no recipe for ${guest} guests`);
}
