// What differs between the guest OSes `pnpm e2e` runs in: where its base image comes from, how
// Node.js and pnpm are installed, and the environment the desktop app needs there. The flow that
// uses these is run.mjs. DIW-887 (macOS), DIW-891 (Linux; Windows follows).
const GUEST_REPO = "~/diwan";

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

/** The recipe for `guest` on a machine whose QEMU guest CPU is `system` (Linux only). */
export function recipe(guest, system) {
  if (guest === "macos") {
    return {
      guest,
      prefix: "diwan-e2e-macos-",
      repo: GUEST_REPO,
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
      repo: GUEST_REPO,
      installTools: (tools) => installTools(tools, archive, "sha256sum -c -"),
      warmCaches,
      runTests: runTests({ copy: "cp -R", session: GNOME_SESSION }),
    };
  }
  throw new Error(`no recipe for ${guest} guests yet`);
}
