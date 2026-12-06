// Builds the Windows 11 image `pnpm e2e --os windows` starts from: an unattended install from the
// owner's own Windows ISO (never in the repository: Microsoft's licence, ~8 GB), checked against
// the SHA-256 recorded here, with the virtio-win network driver and OpenSSH Server. The image
// lives under ~/.desktop-e2e. DIW-891.
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { hostExecutable } from "../governance/host-executable.mjs";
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
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

import { WINDOWS_USER, autounattend } from "./autounattend.mjs";
import { poll } from "./poll.mjs";
import { STATE } from "./qemu.mjs";
import { windowsMedia } from "./windows-media.mjs";

/**
 * The Windows ISOs the image is built from, by guest CPU: the file name Microsoft gives it and
 * its SHA-256 (recorded from the owner's download, 14 November 2026). Point E2E_WINDOWS_ISO at
 * the file; a different file is refused.
 */
export const WINDOWS_ISO = {
  aarch64: {
    name: "Windows11_Client_arm64_en-us_26300_9457.iso",
    version: "Windows 11 26H2 (build 26300), Arm64, English",
    sha256: "8992f2d2cfd2fa647e579e9eb31fc21f34da8333c29b6170fde17d2ed6623e9c",
  },
  x86_64: {
    name: "en-us_windows_11_business_editions_version_25h2_updated_nov_2025_x64_dvd_645b09df.iso",
    version: "Windows 11 25H2 business editions (November 2025), x64, English",
    sha256: "c7c337fb4f64c02289b385c7974e463a58ad8d62bb1ce1b8a597730af46ba3e8",
  },
};

/**
 * virtio-win (Fedora): the network driver Windows lacks for QEMU's virtio NIC. Upstream publishes
 * no SHA-256 for the ISO, so this is the hash of the file as downloaded over HTTPS from Fedora on
 * 14 November 2026; every later build is checked against it.
 */
export const VIRTIO_WIN = {
  url: "https://fedorapeople.org/groups/virt/virtio-win/direct-downloads/archive-virtio/virtio-win-0.1.302-1/virtio-win-0.1.302.iso",
  file: "virtio-win-0.1.302.iso",
  sha256: "303f7ae40dad495d6ae474fdc571df58958a4dbc5c37a522d80f9a203867949d",
};

/** Bump when the recipe changes, so an image built by the old one is rebuilt. */
const RECIPE = "3";

export function windowsImage(system) {
  return `windows-11-${system}-${WINDOWS_ISO[system].sha256.slice(0, 8)}-r${RECIPE}`;
}

async function sha256Of(file) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

/**
 * Win32-OpenSSH (Microsoft), installed from its MSI at first logon: faster than the Windows
 * capability, which downloads from Windows Update. SHA-256 from the GitHub release's digests.
 */
export const OPENSSH = {
  aarch64: {
    url: "https://github.com/PowerShell/Win32-OpenSSH/releases/download/10.4.0.0p1-Preview/OpenSSH-ARM64-v10.4.0.0.msi",
    file: "OpenSSH-ARM64-v10.4.0.0.msi",
    sha256: "75fa139d8975eedb706d9180f454e2148af09d417692825f383fe00610b00e21",
  },
  x86_64: {
    url: "https://github.com/PowerShell/Win32-OpenSSH/releases/download/10.4.0.0p1-Preview/OpenSSH-Win64-v10.4.0.0.msi",
    file: "OpenSSH-Win64-v10.4.0.0.msi",
    sha256: "788d8643464a01eb63640a2fd746f9ed23d106b5a901a35f88dc8cd40e446ac9",
  },
};

/**
 * The Microsoft Visual C++ runtime (VCRUNTIME140.dll), which Turborepo's Windows binary needs and
 * a fresh Windows lacks. Versioned download URLs: Microsoft puts the file's SHA-256 in the path.
 */
export const VC_REDIST = {
  aarch64: {
    url: "https://download.visualstudio.microsoft.com/download/pr/d7450eb5-03e1-436d-9e7e-deb5fe4759b3/5139E1440C3A20B92153A4DB561C069A0175AAF76C276C3E5B6F56099EDCF4B0/VC_redist.arm64.exe",
    file: "VC_redist.arm64.exe",
    sha256: "5139e1440c3a20b92153a4db561c069a0175aaf76c276c3e5b6f56099edcf4b0",
  },
  x86_64: {
    url: "https://download.visualstudio.microsoft.com/download/pr/e9604e21-4b79-4096-a4b3-1b63d4b55b4d/CC0FF0EB1DC3F5188AE6300FAEF32BF5BEEBA4BDD6E8E445A9184072096B713B/VC_redist.x64.exe",
    file: "VC_redist.x64.exe",
    sha256: "cc0ff0eb1dc3f5188ae6300faef32bf5beeba4bdd6e8e445a9184072096b713b",
  },
};

/** `file` from `url` into ~/.desktop-e2e/downloads, once, checked against `sha256` every time. */
async function download({ url, file, sha256 }) {
  const dir = join(STATE, "downloads");
  mkdirSync(dir, { recursive: true });
  const path = join(dir, file);
  if (!existsSync(path)) {
    console.log(`e2e: downloading ${file}`);
    const got = spawnSync(
      hostExecutable("curl"),
      ["-fsSL", "--retry", "3", "-o", `${path}.partial`, url],
      {
        stdio: "inherit",
      },
    );
    if (got.status !== 0) throw new Error(`downloading ${file} failed`);
    renameSync(`${path}.partial`, path);
  }
  if ((await sha256Of(path)) !== sha256) {
    throw new Error(`${path} does not match its pinned SHA-256: delete it to download it again`);
  }
  return path;
}

const openSsh = (system) => download(OPENSSH[system]);

const virtioWin = () => download(VIRTIO_WIN);

function scanHostKey(port) {
  const keyscan = hostExecutable("ssh-keyscan");
  return poll(
    () => {
      const { stdout } = spawnSync(keyscan, ["-t", "ed25519", "-p", String(port), "127.0.0.1"], {
        encoding: "utf8",
      });
      // ssh-keyscan prints a banner comment before the key line.
      return stdout
        ?.split("\n")
        .find((line) => line.trim() !== "" && !line.startsWith("#"))
        ?.trim();
    },
    { attempts: 100, intervalMs: 3_000 },
  );
}

/**
 * Builds the image with `provider` (a Windows QEMU provider) from `iso`, unless it exists;
 * returns its name. Takes 30–90 minutes; the machine powers itself off when Setup is done.
 */
export async function ensureWindows(provider, iso = process.env.E2E_WINDOWS_ISO) {
  const { system } = provider.acceleration;
  const name = windowsImage(system);
  if (!(await provider.list()).includes(name)) {
    const expected = WINDOWS_ISO[system];
    if (iso === undefined || !existsSync(iso)) {
      throw new Error(
        `the Windows image needs ${expected.version}: download ${expected.name} from Microsoft and set E2E_WINDOWS_ISO to its path`,
      );
    }
    console.log(`e2e: checking ${iso}`);
    if ((await sha256Of(iso)) !== expected.sha256) {
      throw new Error(`${iso} is not ${expected.name} (SHA-256 differs)`);
    }
    const assets = {
      drivers: await virtioWin(),
      openSsh: await openSsh(system),
      runtime: await download(VC_REDIST[system]),
      installMedia: windowsMedia(iso, expected.sha256),
    };
    await prepareWindowsImage(provider, name, assets);
  }
  return name;
}

/** Builds an image from installation media and drivers that already passed their hash checks. */
export async function prepareWindowsImage(provider, name, assets) {
  const { system } = provider.acceleration;

  const dir = join(STATE, "images", name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const disk = join(dir, "disk.qcow2");
  const created = spawnSync(hostExecutable("qemu-img"), [
    "create",
    "-q",
    "-f",
    "qcow2",
    disk,
    "128G",
  ]);
  if (created.status !== 0) throw new Error(`qemu-img create failed: ${String(created.stderr)}`);
  copyFileSync(provider.firmware.vars, join(dir, "vars.fd"));
  const keygen = spawnSync(hostExecutable("ssh-keygen"), [
    "-q",
    "-t",
    "ed25519",
    "-N",
    "",
    "-C",
    "e2e-guest",
    "-f",
    join(dir, "id_ed25519"),
  ]);
  if (keygen.status !== 0) throw new Error(`ssh-keygen failed: ${String(keygen.stderr)}`);
  // The local account's password: random, kept only with the image (auto-logon needs one).
  const password = randomBytes(18).toString("base64url");
  writeFileSync(join(dir, "password"), password, { mode: 0o600 });

  // The answer file on a small FAT drive Setup finds by itself.
  const answers = join(dir, "unattend");
  mkdirSync(answers);
  // OpenSSH Server, installed at first logon from this drive (no Windows Update download).
  copyFileSync(assets.openSsh, join(answers, "OpenSSH.msi"));
  copyFileSync(assets.runtime, join(answers, "vc_redist.exe"));
  writeFileSync(
    join(answers, "autounattend.xml"),
    autounattend({
      publicKey: readFileSync(join(dir, "id_ed25519.pub"), "utf8"),
      password,
      arch: system === "aarch64" ? "arm64" : "amd64",
      ...(process.env.E2E_WINDOWS_PRODUCT_KEY
        ? { productKey: process.env.E2E_WINDOWS_PRODUCT_KEY }
        : {}),
    }),
  );
  const qmp = join(dir, "qmp.sock");
  // Windows writes to every disk it sees (a disk signature, mount data): the cached media stays
  // unchanged under a throwaway overlay, or Setup finds it read-only and does not use it.
  const media = join(dir, "media.qcow2");
  const overlay = spawnSync(hostExecutable("qemu-img"), [
    "create",
    "-q",
    "-f",
    "qcow2",
    "-b",
    assets.installMedia,
    "-F",
    "raw",
    media,
  ]);
  if (overlay.status !== 0) throw new Error(`qemu-img create failed: ${String(overlay.stderr)}`);
  console.log(`e2e: installing ${WINDOWS_ISO[system].version} into ${name} (once)`);
  // Interrupted mid-build (Ctrl-C, SIGTERM): the answer file goes before the process does.
  const forgetAnswers = () => {
    rmSync(answers, { recursive: true, force: true });
    process.exit(130);
  };
  process.once("SIGINT", forgetAnswers);
  process.once("SIGTERM", forgetAnswers);
  try {
    await provider.boot(name, [
      // The install media on NVMe: the firmware boots it, Setup reads it (windows-media.mjs).
      "-drive",
      `if=none,id=install,format=qcow2,file=${media}`,
      "-device",
      "nvme,drive=install,serial=install",
      "-drive",
      `if=none,id=drivers,media=cdrom,readonly=on,file=${assets.drivers}`,
      "-device",
      "usb-storage,drive=drivers,removable=on",
      "-drive",
      `if=none,id=answers,format=raw,readonly=on,file=fat:ro:${answers}`,
      "-device",
      "usb-storage,drive=answers,removable=on",
      "-qmp",
      `unix:${qmp},server=on,wait=off`,
    ]);
    const started = Date.now();
    const elapsed = () => `${String(Math.round((Date.now() - started) / 1000))} s`;
    // Setup, the first logon commands, then `shutdown /s`.
    await provider.waitExit(name, 120 * 60_000);
    console.log(`e2e: Windows Setup finished in ${elapsed()}; checking the image`);

    // Proven before it counts: it boots from its disk, OpenSSH answers with the image's key, and
    // PowerShell runs as the local account. Its host key is recorded on this first connection.
    await provider.boot(name);
    const port = provider.portOf(name);
    const scanned = await scanHostKey(port);
    if (!scanned) throw new Error(`${name}: OpenSSH did not answer after Setup`);
    writeFileSync(join(dir, "known_hosts"), `e2e-guest ${scanned.split(" ").slice(1).join(" ")}\n`);
    try {
      await provider.waitReady(name, 120_000);
    } catch (error) {
      // Why the image's key was refused: the end of a verbose attempt.
      const keys = join(dir, "id_ed25519");
      const verbose = spawnSync(
        hostExecutable("ssh"),
        [
          "-v",
          "-i",
          keys,
          "-o",
          `UserKnownHostsFile=${join(dir, "known_hosts")}`,
          "-o",
          "HostKeyAlias=e2e-guest",
          "-o",
          "BatchMode=yes",
          "-p",
          String(port),
          `${WINDOWS_USER}@127.0.0.1`,
          "whoami",
        ],
        { encoding: "utf8" },
      );
      console.error(verbose.stderr.split("\n").slice(-25).join("\n"));
      throw error;
    }
    const check = await provider.exec(
      name,
      `if ((whoami) -notmatch '${WINDOWS_USER}$') { exit 1 }`,
    );
    if (check.code !== 0)
      throw new Error(`${name}: PowerShell over SSH did not run as ${WINDOWS_USER}`);
    await provider.stop(name);
    console.log(`e2e: ${name} is ready (${elapsed()} in all)`);
  } catch (error) {
    await provider.stop(name).catch(() => undefined);
    // The answer file can hold the owner's product key: it never outlives the build.
    rmSync(answers, { recursive: true, force: true });
    // E2E_KEEP_FAILED=1 keeps it for a look (boot it with the provider, or qemu-img info).
    if (process.env.E2E_KEEP_FAILED === "1") console.error(`e2e: kept the failed image in ${dir}`);
    else rmSync(dir, { recursive: true, force: true });
    throw error;
  } finally {
    process.off("SIGINT", forgetAnswers);
    process.off("SIGTERM", forgetAnswers);
  }
  rmSync(answers, { recursive: true, force: true });
  rmSync(media, { force: true });
  rmSync(qmp, { force: true });
  writeFileSync(join(dir, "ready"), "");
}
