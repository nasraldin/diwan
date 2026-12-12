// Builds the Ubuntu desktop image `pnpm e2e --os linux` starts from: Ubuntu 26.04 LTS's cloud
// image (pinned by SHA-256), configured at first boot by cloud-init from a one-off HTTP server on
// 127.0.0.1 (no ISO tools needed on any host), with GNOME on Wayland and automatic login for the
// `tester` user, so the desktop app gets a real session. Only the recipe is in the repository;
// the image lives under ~/.desktop-e2e. DIW-891.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { hostExecutable } from "./host-executable.mjs";
import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

import { STATE } from "./qemu.mjs";

const RELEASE = "release-20261108";
/** SHA-256 from that release's SHA256SUMS, per CPU. */
export const UBUNTU = {
  aarch64: {
    file: "ubuntu-26.04-server-cloudimg-arm64.img",
    sha256: "cf3b8472b84e7de37cdc2d2e9a9bf82b3edf0ab97113a1422eff048f26688e2f",
  },
  x86_64: {
    file: "ubuntu-26.04-server-cloudimg-amd64.img",
    sha256: "7b90593f5532b49b7e3fe3d2743f0d1f0d822e5b07cebcd8e00c0df8069ecab9",
  },
};
/** Bump when the recipe changes, so an image built by the old one is rebuilt. */
const RECIPE = "5";
export const USER = "tester";

/** The image's name: it changes with the release, the CPU and the recipe. */
export function ubuntuImage(system) {
  return `ubuntu-26.04-${system}-${RELEASE.slice("release-".length)}-r${RECIPE}`;
}

/** cloud-init user-data: the user, the keys, the desktop, automatic login, then power off. */
export function userData({ userKey, hostPrivate, hostPublic }) {
  const indent = (text) =>
    text
      .trim()
      .split("\n")
      .map((line) => `      ${line}`)
      .join("\n");
  return `#cloud-config
hostname: e2e-guest
users:
  - name: ${USER}
    groups: [sudo]
    sudo: "ALL=(ALL) NOPASSWD:ALL"
    shell: /bin/bash
    lock_passwd: true
    ssh_authorized_keys:
      - ${userKey.trim()}
ssh_pwauth: false
ssh_keys:
  ed25519_private: |
${indent(hostPrivate)}
  ed25519_public: ${hostPublic.trim()}
package_update: true
packages:
  - ubuntu-desktop-minimal
  - gnome-keyring
  - libsecret-1-0
  - libsecret-tools
  - xz-utils
  # Node.js on arm64 links libatomic.
  - libatomic1
  - git
  # Packaging the .deb needs ar; AppImages need FUSE 2.
  - binutils
  - libfuse2t64
  - qemu-guest-agent
write_files:
  - path: /etc/gdm3/custom.conf
    content: |
      [daemon]
      AutomaticLoginEnable=true
      AutomaticLogin=${USER}
  # The desktop session must not blank or lock while tests run.
  - path: /etc/dconf/profile/user
    content: |
      user-db:user
      system-db:local
  - path: /etc/dconf/db/local.d/00-e2e
    content: |
      [org/gnome/desktop/session]
      idle-delay=uint32 0
      [org/gnome/desktop/screensaver]
      lock-enabled=false
  # Nothing may open over the app at login, and apt must not be busy in the background.
  # A default keyring that is open without a password: auto-login cannot unlock a protected one,
  # and libsecret (Electron's safeStorage) would ask on screen to create one, which a test cannot
  # answer. Only in this test image; a real desktop asks its user.
  - path: /home/${USER}/.local/share/keyrings/default
    owner: ${USER}:${USER}
    permissions: "0600"
    defer: true
    content: |
      Default_keyring
  - path: /home/${USER}/.local/share/keyrings/Default_keyring.keyring
    owner: ${USER}:${USER}
    permissions: "0600"
    defer: true
    content: |
      [keyring]
      display-name=Default keyring
      ctime=0
      mtime=0
      lock-on-idle=false
      lock-after=false
  - path: /etc/update-manager/release-upgrades
    content: |
      [DEFAULT]
      Prompt=never
  - path: /etc/apt/apt.conf.d/20auto-upgrades
    content: |
      APT::Periodic::Update-Package-Lists "0";
      APT::Periodic::Unattended-Upgrade "0";
runcmd:
  - systemctl set-default graphical.target
  - apt-get remove -y gnome-initial-setup update-notifier
  # write_files made the keyring's parent folders as root: give them back to the user.
  - chown -R ${USER}:${USER} /home/${USER}/.local
  - dconf update
power_state:
  mode: poweroff
  condition: true
`;
}

async function sha256Of(file) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

/** The cloud image, downloaded once into ~/.desktop-e2e/downloads and checked every time. */
async function cloudImage(system) {
  const { file, sha256 } = UBUNTU[system];
  const dir = join(STATE, "downloads");
  mkdirSync(dir, { recursive: true });
  const path = join(dir, file);
  if (!existsSync(path)) {
    console.log(`e2e: downloading ${file} (Ubuntu ${RELEASE})`);
    const partial = `${path}.partial`;
    const got = spawnSync(
      hostExecutable("curl"),
      [
        "-fsSL",
        "--retry",
        "3",
        "-o",
        partial,
        `https://cloud-images.ubuntu.com/releases/26.04/${RELEASE}/${file}`,
      ],
      { stdio: "inherit" },
    );
    if (got.status !== 0) throw new Error(`downloading ${file} failed`);
    renameSync(partial, path);
  }
  if ((await sha256Of(path)) !== sha256) {
    throw new Error(`${path} does not match its pinned SHA-256: delete it to download it again`);
  }
  return path;
}

function keygen(path, comment) {
  const made = spawnSync(hostExecutable("ssh-keygen"), [
    "-q",
    "-t",
    "ed25519",
    "-N",
    "",
    "-C",
    comment,
    "-f",
    path,
  ]);
  if (made.status !== 0) throw new Error(`ssh-keygen failed: ${String(made.stderr)}`);
}

/** Serves the NoCloud seed on 127.0.0.1 (the guest reaches it as 10.0.2.2) until closed. */
function seedServer(files) {
  return new Promise((resolve) => {
    const server = createServer((request, response) => {
      const body = files[(request.url ?? "/").replace(/^\//, "")];
      if (body === undefined) {
        response.statusCode = 404;
        response.end();
      } else response.end(body);
    });
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, port: typeof address === "object" && address !== null ? address.port : 0 });
    });
  });
}

/** Builds the image with `provider` (a QEMU provider) unless it exists; returns its name. */
export async function ensureUbuntu(provider) {
  const { system } = provider.acceleration;
  const name = ubuntuImage(system);
  if (!(await provider.list()).includes(name)) {
    await prepareUbuntuImage(provider, name, await cloudImage(system));
  }
  return name;
}

/** Builds and verifies the desktop from a cloud image whose archive has already been checked. */
export async function prepareUbuntuImage(provider, name, image) {
  const dir = join(STATE, "images", name);
  const building = `${dir}.building`;
  rmSync(building, { recursive: true, force: true });
  mkdirSync(building, { recursive: true });
  console.log(`e2e: building ${name} (GNOME desktop; about 10 minutes, once)`);

  const disk = join(building, "disk.qcow2");
  for (const args of [
    ["convert", "-O", "qcow2", image, disk],
    ["resize", "-q", disk, "64G"],
  ]) {
    const done = spawnSync(hostExecutable("qemu-img"), args);
    if (done.status !== 0) throw new Error(`qemu-img ${args[0]} failed: ${String(done.stderr)}`);
  }
  copyFileSync(provider.firmware.vars, join(building, "vars.fd"));
  keygen(join(building, "id_ed25519"), "e2e-guest");
  keygen(join(building, "host_ed25519"), "e2e-guest-host");
  const hostPublic = readFileSync(join(building, "host_ed25519.pub"), "utf8");
  writeFileSync(
    join(building, "known_hosts"),
    `e2e-guest ${hostPublic.split(" ").slice(0, 2).join(" ")}\n`,
  );

  const { server, port } = await seedServer({
    "meta-data": `instance-id: ${name}\nlocal-hostname: e2e-guest\n`,
    "user-data": userData({
      userKey: readFileSync(join(building, "id_ed25519.pub"), "utf8"),
      hostPrivate: readFileSync(join(building, "host_ed25519"), "utf8"),
      hostPublic,
    }),
    "vendor-data": "",
  });
  // The image folder must exist under its final name for the provider to boot it. An
  // interrupted earlier build may have left one there, without its `ready` file.
  rmSync(dir, { recursive: true, force: true });
  renameSync(building, dir);
  try {
    await provider.boot(name, [
      "-smbios",
      `type=1,serial=ds=nocloud;s=http://10.0.2.2:${String(port)}/`,
    ]);
    // cloud-init installs the desktop, then powers the machine off (power_state).
    await provider.waitExit(name, 45 * 60_000);
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  } finally {
    server.close();
  }
  rmSync(join(dir, "host_ed25519"), { force: true });
  rmSync(join(dir, "host_ed25519.pub"), { force: true });
  // Proven before it counts: boots, answers on SSH with its key, cloud-init finished cleanly and
  // the desktop session is up for the user.
  try {
    await provider.boot(name);
    await provider.waitReady(name);
    const check = await provider.exec(
      name,
      String.raw`# The first boot's result (later boots have no seed, so cloud-init is disabled then).
if [ -f /var/lib/cloud/instance/boot-finished ] && grep -q '"errors": \[\]' /var/lib/cloud/data/result.json; then
  for i in $(seq 1 60); do pgrep -u ${USER} gnome-shell >/dev/null && exit 0; sleep 2; done
fi
echo "--- why the image is not ready:"
cloud-init status --long || true
systemctl is-active gdm || true
systemctl get-default || true
loginctl list-sessions --no-legend || true
cat /var/lib/cloud/data/result.json || true
pgrep -a -u ${USER} gnome-shell || true
sudo tail -n 30 /var/log/cloud-init-output.log || true
exit 1`,
      { output: (chunk) => process.stdout.write(chunk) },
    );
    if (check.code !== 0) {
      throw new Error(
        `${name}: cloud-init did not finish or GNOME did not start for ${USER} (see above)`,
      );
    }
    await provider.stop(name);
  } catch (error) {
    await provider.stop(name).catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
  writeFileSync(join(dir, "ready"), "");
}
