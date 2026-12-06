// QEMU provider for `pnpm e2e`: Linux and Windows guests, accelerated by the host (HVF on macOS,
// KVM on Linux, WHPX on Windows); never a silent software emulation. Disks are qcow2: a run is an
// overlay on its image, so it starts clean and leaves nothing behind. Commands and files go over
// SSH to 127.0.0.1 (a forwarded port), with a key and host key made for each image.
// Plan: DIW-891 in docs/superpowers/plans/2026-11-14-desktop-platforms-and-e2e-vms.md.
import { spawn, spawnSync } from "node:child_process";
import { findHostExecutable, hostExecutable } from "../governance/host-executable.mjs";
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

import { poll } from "./poll.mjs";
import { runCommand } from "./tart.mjs";

/** Where images, runs and their keys live, outside any checkout. */
export const STATE = process.env.E2E_HOME ?? join(homedir(), ".desktop-e2e");

/** The accelerator for this host, or an error saying what is missing. */
export function accelerator({ platform, arch }) {
  if (platform === "darwin" && arch === "arm64") return { accel: "hvf", system: "aarch64" };
  if (platform === "linux") {
    if (!existsSync("/dev/kvm"))
      return { error: "no /dev/kvm: enable KVM (and add yourself to the kvm group)" };
    return { accel: "kvm", system: arch === "arm64" ? "aarch64" : "x86_64" };
  }
  if (platform === "win32")
    return { accel: "whpx", system: arch === "arm64" ? "aarch64" : "x86_64" };
  return { error: `QEMU acceleration is not supported on ${platform}-${arch}` };
}

/** POSIX single-quoting for one word of a remote shell command. */
export function shQuote(text) {
  const escaped = text.replaceAll("'", String.raw`'\''`);
  return `'${escaped}'`;
}

/** A PowerShell script as `-EncodedCommand` wants it: base64 of its UTF-16LE text. */
export function powershellEncoded(script) {
  // Progress records would reach the caller as CLIXML on stderr; errors stop the script.
  const prelude = "$ErrorActionPreference = 'Stop'\n$ProgressPreference = 'SilentlyContinue'\n";
  return Buffer.from(`${prelude}${script}`, "utf16le").toString("base64");
}

/** A free TCP port on 127.0.0.1. */
export function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() =>
        resolve(typeof address === "object" && address !== null ? address.port : 0),
      );
    });
  });
}

/** The firmware for UEFI guests, next to the QEMU binary (Homebrew, distributions, the installer). */
export function firmware(system, qemuBinary) {
  const share = join(dirname(dirname(qemuBinary)), "share", "qemu");
  const names =
    system === "aarch64"
      ? { code: "edk2-aarch64-code.fd", vars: "edk2-arm-vars.fd" }
      : { code: "edk2-x86_64-code.fd", vars: "edk2-i386-vars.fd" };
  const code = join(share, names.code);
  const vars = join(share, names.vars);
  if (!existsSync(code) || !existsSync(vars)) throw new Error(`no UEFI firmware in ${share}`);
  return { code, vars };
}

/** The QEMU command line for one machine. Pure, so it is tested without QEMU. */
export function qemuArgs({
  accel,
  system,
  firmware: fw,
  vars,
  disk,
  port,
  cpus,
  memoryMb,
  windows = false,
  extra = [],
}) {
  const machine = system === "aarch64" ? ["-machine", "virt"] : ["-machine", "q35"];
  // Windows has no inbox virtio storage or display driver: NVMe and a plain framebuffer work
  // from setup on; the network driver comes from virtio-win (windows.mjs).
  const disk_ = windows
    ? [
        "-drive",
        `if=none,id=disk0,format=qcow2,file=${disk}`,
        "-device",
        "nvme,drive=disk0,serial=disk0",
      ]
    : ["-drive", `if=virtio,format=qcow2,file=${disk}`];
  const display = windows ? ["-device", "ramfb"] : ["-device", "virtio-gpu-pci"];
  return [
    ...machine,
    "-accel",
    accel,
    "-cpu",
    "host",
    "-smp",
    String(cpus),
    "-m",
    String(memoryMb),
    "-drive",
    `if=pflash,format=raw,readonly=on,file=${fw}`,
    "-drive",
    `if=pflash,format=raw,file=${vars}`,
    ...disk_,
    // User networking: the guest reaches the internet through the host; only SSH comes in, on
    // 127.0.0.1, so nothing else on the network can reach the VM.
    "-netdev",
    `user,id=net0,hostfwd=tcp:127.0.0.1:${String(port)}-:22`,
    "-device",
    "virtio-net-pci,netdev=net0",
    ...display,
    "-device",
    "qemu-xhci",
    "-device",
    "usb-kbd",
    "-device",
    "usb-tablet",
    "-display",
    "none",
    ...extra,
  ];
}

/**
 * The provider. `host` is `{ platform, arch }`; `user` is the guest account `pnpm e2e` uses;
 * `windows` switches the machine's devices and runs scripts in PowerShell instead of Bash.
 * Machines are folders under STATE: `images/<name>/` (built once) and `runs/<name>/` (overlays).
 */
export function qemuProvider({
  host,
  user,
  run = runCommand,
  startVm = spawn,
  cpus = 6,
  memoryMb = 12288,
  windows = false,
}) {
  const acceleration = accelerator(host);
  if ("error" in acceleration) throw new Error(acceleration.error);
  const qemu = findHostExecutable(`qemu-system-${acceleration.system}`);
  if (qemu === null)
    throw new Error(`qemu-system-${acceleration.system} is not installed (brew install qemu)`);
  const fw = firmware(acceleration.system, qemu);
  const ports = new Map();
  const machines = new Map();
  /** Resolves when the machine's QEMU process has exited (or at once if none is running). */
  const exited = (name) =>
    new Promise((resolve) => {
      const child = machines.get(name);
      // A child killed by a signal has a signalCode and no exitCode.
      if (child === undefined || child.exitCode !== null || child.signalCode !== null) resolve();
      else child.once("exit", () => resolve());
    });

  const folder = (name) =>
    existsSync(join(STATE, "images", name))
      ? join(STATE, "images", name)
      : join(STATE, "runs", name);
  /** The image whose keys a machine uses: its own if it is an image, else the one it came from. */
  const keysImage = (name) => {
    const meta = join(folder(name), "image");
    return existsSync(meta) ? readFileSync(meta, "utf8").trim() : name;
  };
  const keysOf = (name) => join(STATE, "images", keysImage(name));
  const ssh = (name, extra) => {
    const keys = keysOf(name);
    return [
      "-i",
      join(keys, "id_ed25519"),
      "-o",
      `UserKnownHostsFile=${join(keys, "known_hosts")}`,
      // One host key per image, recorded when it was built, whatever port this run got.
      "-o",
      "HostKeyAlias=e2e-guest",
      "-o",
      "StrictHostKeyChecking=yes",
      "-o",
      "BatchMode=yes",
      "-o",
      "ConnectTimeout=5",
      "-p",
      String(ports.get(name)),
      `${user}@127.0.0.1`,
      ...extra,
    ];
  };

  return {
    acceleration,
    async list() {
      const dir = join(STATE, "images");
      // Only finished images: a builder or save() writes `ready` last.
      return existsSync(dir)
        ? readdirSync(dir).filter((name) => existsSync(join(dir, name, "ready")))
        : [];
    },
    /** A run: an overlay disk on the image, its own UEFI variables, the image's keys. */
    async clone(from, to) {
      const source = join(STATE, "images", from);
      const target = join(STATE, "runs", to);
      mkdirSync(target, { recursive: true });
      const created = spawnSync(hostExecutable("qemu-img"), [
        "create",
        "-q",
        "-f",
        "qcow2",
        "-b",
        join(source, "disk.qcow2"),
        "-F",
        "qcow2",
        join(target, "disk.qcow2"),
      ]);
      if (created.status !== 0)
        throw new Error(`qemu-img create failed: ${String(created.stderr)}`);
      copyFileSync(join(source, "vars.fd"), join(target, "vars.fd"));
      writeFileSync(join(target, "image"), keysImage(from));
    },
    /**
     * Saves a run as a new image: its overlay flattened into a standalone disk, with the keys of
     * the image it came from. The run must be stopped.
     */
    async save(from, to, { resetFirmware = false } = {}) {
      const source = join(STATE, "runs", from);
      const target = join(STATE, "images", `${to}.saving`);
      rmSync(target, { recursive: true, force: true });
      mkdirSync(target, { recursive: true });
      const converted = spawnSync(hostExecutable("qemu-img"), [
        "convert",
        "-O",
        "qcow2",
        join(source, "disk.qcow2"),
        join(target, "disk.qcow2"),
      ]);
      if (converted.status !== 0)
        throw new Error(`qemu-img convert failed: ${String(converted.stderr)}`);
      copyFileSync(resetFirmware ? fw.vars : join(source, "vars.fd"), join(target, "vars.fd"));
      const keys = keysOf(from);
      for (const file of ["id_ed25519", "id_ed25519.pub", "known_hosts"]) {
        copyFileSync(join(keys, file), join(target, file));
      }
      writeFileSync(join(target, "ready"), "");
      renameSync(target, join(STATE, "images", to));
    },
    async delete(name) {
      rmSync(folder(name), { recursive: true, force: true });
      return { code: 0 };
    },
    /** Powers the guest off and waits for QEMU to exit (up to a minute, then kills it). */
    async stop(name) {
      const off = windows ? ["shutdown /s /t 0"] : ["sudo", "poweroff"];
      await run("ssh", ssh(name, off), { timeoutMs: 20_000, quiet: true });
      const timer = setTimeout(() => machines.get(name)?.kill("SIGKILL"), 60_000);
      await exited(name);
      clearTimeout(timer);
      return { code: 0 };
    },
    /**
     * Waits for the machine to power itself off (image builders). After `timeoutMs` it is killed
     * and this throws: a half-built disk must not be used.
     */
    async waitExit(name, timeoutMs) {
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        machines.get(name)?.kill("SIGKILL");
      }, timeoutMs);
      await exited(name);
      clearTimeout(timer);
      if (timedOut) {
        throw new Error(
          `${name} did not power off in ${String(Math.round(timeoutMs / 60_000))} min`,
        );
      }
      return machines.get(name)?.exitCode ?? null;
    },
    /** Boots the machine headless; `extra` adds QEMU arguments (the image builders use it). */
    boot(name, extra = []) {
      const dir = folder(name);
      return freePort().then((port) => {
        ports.set(name, port);
        const args = qemuArgs({
          ...acceleration,
          firmware: fw.code,
          vars: join(dir, "vars.fd"),
          disk: join(dir, "disk.qcow2"),
          port,
          cpus,
          memoryMb,
          windows,
          extra,
        });
        // QEMU's messages go to the machine's folder, not the caller's terminal: a running VM
        // must not hold the caller's output open.
        const log = openSync(join(dir, "qemu.log"), "a");
        const child = startVm(qemu, args, { stdio: ["ignore", "ignore", log] });
        closeSync(log);
        machines.set(name, child);
        // User networking reaches the host and its network through NAT: not isolated like Softnet.
        return { child, isolated: false };
      });
    },
    async waitReady(name, timeoutMs, signal) {
      const budget = timeoutMs ?? 300_000;
      const ready = await poll(
        async () => {
          // "exit 0" works in both Bash and the default Windows OpenSSH shell.
          const { code } = await run("ssh", ssh(name, ["exit 0"]), {
            timeoutMs: 10_000,
            quiet: true,
            signal,
          });
          return code === 0;
        },
        { deadline: Date.now() + budget, intervalMs: 3_000, signal },
      );
      if (ready) return;
      throw new Error(`${name} did not answer on SSH in ${String(budget / 1000)} s`);
    },
    /**
     * Runs a script in the guest: Bash (login shell) on Linux, PowerShell on Windows (encoded, so
     * no quoting reaches cmd.exe; execution policy bypassed for this process only, so npm's and
     * pnpm's .ps1 shims run, without changing the machine's policy); `options.raw` sends the command line as it is (Windows: for
     * cmd.exe programs that read binary stdin, such as tar). stdin from `options.input`.
     */
    exec: (name, script, options = {}) => {
      let command;
      if (options.raw === true) command = script;
      else if (windows)
        command = `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand ${powershellEncoded(script)}`;
      else command = `bash -lc ${shQuote(script)}`;
      return run("ssh", ssh(name, [command]), options);
    },
    /** The SSH port forwarded for a running machine (builders record its host key). */
    portOf: (name) => ports.get(name),
    /** The firmware, for builders that make a new image's UEFI variables. */
    firmware: fw,
    qemu,
  };
}
