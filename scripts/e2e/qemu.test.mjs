import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { accelerator, qemuArgs, shQuote } from "./qemu.mjs";
import { UBUNTU, USER, ubuntuImage, userData } from "./ubuntu.mjs";

describe("accelerator", () => {
  it("uses the host's own hypervisor, for the host's own CPU", () => {
    assert.deepEqual(accelerator({ platform: "darwin", arch: "arm64" }), {
      accel: "hvf",
      system: "aarch64",
    });
    assert.deepEqual(accelerator({ platform: "win32", arch: "x64" }), {
      accel: "whpx",
      system: "x86_64",
    });
  });

  it("refuses a host it cannot accelerate, instead of emulating", () => {
    assert.match(accelerator({ platform: "darwin", arch: "x64" }).error, /not supported/);
    assert.match(accelerator({ platform: "freebsd", arch: "x64" }).error, /not supported/);
  });
});

describe("qemuArgs", () => {
  const base = {
    accel: "hvf",
    system: "aarch64",
    firmware: "/fw/code.fd",
    vars: "/vm/vars.fd",
    disk: "/vm/disk.qcow2",
    port: 2222,
    cpus: 6,
    memoryMb: 12288,
  };

  it("boots UEFI with the disk, accelerated, headless, SSH forwarded on 127.0.0.1 only", () => {
    const args = qemuArgs(base);
    const after = (flag) => args[args.indexOf(flag) + 1];
    assert.equal(after("-machine"), "virt");
    assert.equal(after("-accel"), "hvf");
    assert.equal(after("-display"), "none");
    assert.ok(args.includes("if=pflash,format=raw,readonly=on,file=/fw/code.fd"));
    assert.ok(args.includes("if=pflash,format=raw,file=/vm/vars.fd"));
    assert.ok(args.includes("if=virtio,format=qcow2,file=/vm/disk.qcow2"));
    assert.ok(args.includes("user,id=net0,hostfwd=tcp:127.0.0.1:2222-:22"));
  });

  it("uses q35 for x86 guests and appends the builder's extra arguments", () => {
    const args = qemuArgs({ ...base, system: "x86_64", accel: "kvm", extra: ["-smbios", "x"] });
    assert.equal(args[args.indexOf("-machine") + 1], "q35");
    assert.deepEqual(args.slice(-2), ["-smbios", "x"]);
  });
});

describe("shQuote", () => {
  it("quotes one word for a POSIX shell, single quotes included", () => {
    assert.equal(shQuote("a b"), "'a b'");
    assert.equal(shQuote("it's"), `'it'\\''s'`);
  });
});

describe("Ubuntu image", () => {
  it("pins the cloud image for both CPUs by SHA-256", () => {
    for (const { file, sha256 } of Object.values(UBUNTU)) {
      assert.match(file, /^ubuntu-24\.04-server-cloudimg-(arm64|amd64)\.img$/);
      assert.match(sha256, /^[0-9a-f]{64}$/);
    }
    assert.match(ubuntuImage("aarch64"), /^ubuntu-24\.04-aarch64-\d{8}-r\d+$/);
  });

  it("makes a key-only sudo user, the recorded host key, an unlocked GNOME session, then powers off", () => {
    const data = userData({
      userKey: "ssh-ed25519 AAAAuser e2e-guest\n",
      hostPrivate: "-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----\n",
      hostPublic: "ssh-ed25519 AAAAhost e2e-guest-host\n",
    });
    assert.match(data, /^#cloud-config\n/);
    assert.match(data, new RegExp(`- name: ${USER}\\n`));
    assert.match(data, /lock_passwd: true/);
    assert.match(data, /ssh_pwauth: false/);
    assert.match(data, /- ssh-ed25519 AAAAuser e2e-guest\n/);
    assert.match(data, / {6}-----BEGIN OPENSSH PRIVATE KEY-----\n {6}abc\n/);
    assert.match(data, /ed25519_public: ssh-ed25519 AAAAhost e2e-guest-host\n/);
    assert.match(data, /AutomaticLogin=tester/);
    // Nothing opens over the app at login, and apt is never busy in the background.
    assert.match(data, /apt-get remove -y gnome-initial-setup update-notifier/);
    assert.match(data, /Prompt=never/);
    assert.match(data, /APT::Periodic::Unattended-Upgrade "0";/);
    // Packaging the .deb needs ar (binutils); AppImages need FUSE 2.
    assert.match(data, /- binutils\n/);
    assert.match(data, /- libfuse2t64\n/);
    // An open default keyring, so safeStorage never waits for a password dialog.
    assert.match(data, /keyrings\/Default_keyring\.keyring/);
    assert.match(data, /lock-after=false/);
    assert.match(data, /lock-enabled=false/);
    assert.match(data, /power_state:\n {2}mode: poweroff/);
  });
});
