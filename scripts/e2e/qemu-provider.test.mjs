import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test(
  "runs a QEMU guest from a prepared image and saves it with the same SSH identity",
  {
    skip: process.platform === "win32",
  },
  async (t) => {
    const state = mkdtempSync(join(tmpdir(), "diwan-qemu-"));
    const path = process.env.PATH;
    const e2eHome = process.env.E2E_HOME;
    const bin = join(state, "bin");
    process.env.PATH = bin;
    process.env.E2E_HOME = state;
    t.after(() => {
      if (path === undefined) delete process.env.PATH;
      else process.env.PATH = path;
      if (e2eHome === undefined) delete process.env.E2E_HOME;
      else process.env.E2E_HOME = e2eHome;
      rmSync(state, { recursive: true, force: true });
    });

    const { qemuProvider } = await import("./qemu.mjs");
    const host = { platform: "darwin", arch: "arm64" };
    const firmware = join(state, "share", "qemu");
    mkdirSync(bin);
    mkdirSync(firmware, { recursive: true });
    assert.throws(() => qemuProvider({ host }), /is not installed|no UEFI firmware/);
    writeFileSync(join(bin, "qemu-system-aarch64"), "#!/bin/sh\nexit 1\n", { mode: 0o700 });
    assert.throws(() => qemuProvider({ host }), /no UEFI firmware/);
    writeFileSync(join(firmware, "edk2-aarch64-code.fd"), "code");
    writeFileSync(join(firmware, "edk2-arm-vars.fd"), "firmware defaults");
    writeFileSync(
      join(bin, "qemu-img"),
      '#!/bin/sh\nfor arg do target=$arg; done\nprintf "%s\\n" "$@" > "$target"\n',
      { mode: 0o700 },
    );

    const ssh = [];
    const boots = [];
    let child;
    const run = async (command, args, options) => {
      ssh.push({ command, args, options });
      if (args.at(-1) === "poweroff" || args.at(-1) === "shutdown /s /t 0") {
        child.exitCode = 0;
        child.emit("exit", 0);
      }
      return { code: 0, stdout: "ok" };
    };
    const startVm = (command, args) => {
      boots.push({ command, args });
      child = new EventEmitter();
      child.exitCode = child.signalCode = null;
      child.kill = (signal) => {
        child.signalCode = signal;
        child.emit("exit", null, signal);
      };
      return child;
    };

    const provider = qemuProvider({ host, user: "tester", run, startVm });
    assert.deepEqual(await provider.list(), []);
    const base = join(state, "images", "base");
    mkdirSync(base, { recursive: true });
    for (const [name, contents] of Object.entries({
      "disk.qcow2": "base disk",
      "vars.fd": "saved vars",
      id_ed25519: "test-only identity",
      "id_ed25519.pub": "public key",
      known_hosts: "host key",
    })) {
      writeFileSync(join(base, name), contents);
    }
    assert.deepEqual(await provider.list(), []);
    writeFileSync(join(base, "ready"), "");
    assert.deepEqual(await provider.list(), ["base"]);

    await provider.clone("base", "guest");
    const guest = join(state, "runs", "guest");
    assert.equal(readFileSync(join(guest, "image"), "utf8"), "base");
    assert.equal(readFileSync(join(guest, "vars.fd"), "utf8"), "saved vars");
    assert.match(readFileSync(join(guest, "disk.qcow2"), "utf8"), /create\n-q\n-f\nqcow2\n-b\n/);
    assert.equal((await provider.boot("guest")).isolated, false);
    assert.equal(boots[0].command, realpathSync(join(bin, "qemu-system-aarch64")));
    assert.ok(
      boots[0].args.includes(
        "user,id=net0,hostfwd=tcp:127.0.0.1:" + provider.portOf("guest") + "-:22",
      ),
    );
    assert.ok(existsSync(join(guest, "qemu.log")));
    await provider.waitReady("guest");
    assert.equal(ssh.at(-1).args.at(-1), "exit 0");
    assert.ok(ssh.at(-1).args.includes("StrictHostKeyChecking=yes"));
    assert.ok(ssh.at(-1).args.includes(join(base, "id_ed25519")));
    assert.equal((await provider.exec("guest", "echo 'hello'")).stdout, "ok");
    assert.equal(ssh.at(-1).args.at(-1), "bash -lc 'echo '\\''hello'\\'''");
    await provider.stop("guest");
    assert.deepEqual(ssh.at(-1).args.slice(-2), ["sudo", "poweroff"]);
    assert.equal(await provider.waitExit("guest", 100), 0);

    await provider.save("guest", "saved", { resetFirmware: true });
    const saved = join(state, "images", "saved");
    assert.deepEqual((await provider.list()).sort(), ["base", "saved"]);
    assert.equal(readFileSync(join(saved, "vars.fd"), "utf8"), "firmware defaults");
    assert.equal(readFileSync(join(saved, "known_hosts"), "utf8"), "host key");
    assert.match(readFileSync(join(saved, "disk.qcow2"), "utf8"), /^convert\n-O\nqcow2\n/);
    assert.equal((await provider.delete("guest")).code, 0);
    assert.equal(existsSync(guest), false);
    assert.ok(existsSync(base));

    const windows = qemuProvider({ host, user: "WindowsTester", windows: true, run, startVm });
    await windows.clone("saved", "win-guest");
    await windows.boot("win-guest");
    await windows.exec("win-guest", "Get-Date");
    const encoded = ssh.at(-1).args.at(-1).split(" ").at(-1);
    assert.match(Buffer.from(encoded, "base64").toString("utf16le"), /Get-Date$/);
    await windows.exec("win-guest", "cmd /c ver", { raw: true });
    assert.equal(ssh.at(-1).args.at(-1), "cmd /c ver");
    await assert.rejects(windows.waitExit("win-guest", 1), /did not power off/);
    assert.equal(child.signalCode, "SIGKILL");
    await windows.delete("win-guest");
  },
);
