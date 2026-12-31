import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test(
  "publishes a Windows image after Setup, SSH and PowerShell pass",
  {
    skip: process.platform === "win32",
  },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), "diwan-windows-"));
    t.mock.method(console, "log", () => undefined);
    const was = {
      PATH: process.env.PATH,
      E2E_HOME: process.env.E2E_HOME,
      E2E_KEEP_FAILED: process.env.E2E_KEEP_FAILED,
    };
    process.env.PATH = join(root, "bin");
    process.env.E2E_HOME = root;
    process.env.E2E_KEEP_FAILED = "0";
    t.after(() => {
      for (const [key, value] of Object.entries(was)) {
        if (value === undefined) Reflect.deleteProperty(process.env, key);
        else process.env[key] = value;
      }
      rmSync(root, { recursive: true, force: true });
    });

    const { ensureWindows, prepareWindowsImage, windowsImage } = await import("./windows.mjs");
    const name = windowsImage("x86_64");
    const folder = join(root, "images", name);
    const files = Object.fromEntries(
      ["drivers", "openSsh", "runtime", "installMedia", "vars"].map((key) => [
        key,
        join(root, key),
      ]),
    );
    for (const path of Object.values(files)) writeFileSync(path, "fixture");
    mkdirSync(join(root, "bin"));
    const program = (name, body) =>
      writeFileSync(join(root, "bin", name), "#!/bin/sh\n" + body, { mode: 0o700 });
    program(
      "qemu-img",
      'while [ "$#" -gt 2 ]; do shift; done\nif [ "$2" = "128G" ]; then : > "$1"; else : > "$2"; fi\n',
    );
    program(
      "ssh-keygen",
      'for arg do file=$arg; done\n: > "$file"\nprintf "%s\\n" "ssh-ed25519 XXX guest" > "$file.pub"\n',
    );
    program(
      "ssh-keyscan",
      'printf "%s\\n" "# server banner" "[127.0.0.1]:2222 ssh-ed25519 AAAA"\n',
    );

    const checks = [];
    const provider = {
      acceleration: { system: "x86_64" },
      firmware: { vars: files.vars },
      list: () => (existsSync(join(folder, "ready")) ? [name] : []),
      boot(guest, extra) {
        assert.equal(guest, name);
        assert.equal(existsSync(join(folder, "ready")), false);
        checks.push(extra ? "setup" : "restart");
        if (extra) {
          assert.ok(extra.includes("usb-storage,drive=drivers,removable=on"));
          assert.ok(extra.includes("nvme,drive=install,serial=install"));
          assert.ok(existsSync(join(folder, "unattend", "autounattend.xml")));
        }
      },
      waitExit() {
        checks.push("setup finished");
      },
      portOf: () => 2222,
      waitReady() {
        checks.push("SSH ready");
        assert.equal(
          readFileSync(join(folder, "known_hosts"), "utf8"),
          "e2e-guest ssh-ed25519 AAAA\n",
        );
      },
      exec(_, script) {
        checks.push("PowerShell ready");
        assert.match(script, /whoami/);
        return { code: 0 };
      },
      async stop() {
        checks.push("stopped");
      },
    };
    await assert.rejects(ensureWindows(provider, join(root, "missing-iso")), /E2E_WINDOWS_ISO/);
    await assert.rejects(ensureWindows(provider, files.installMedia), /SHA-256 differs/);
    await prepareWindowsImage(provider, name, files);
    assert.deepEqual(checks, [
      "setup",
      "setup finished",
      "restart",
      "SSH ready",
      "PowerShell ready",
      "stopped",
    ]);
    assert.equal(await ensureWindows(provider), name);
    assert.equal(existsSync(join(folder, "unattend")), false);
    assert.equal(existsSync(join(folder, "media.qcow2")), false);

    const failed = { ...provider, exec: () => ({ code: 1 }) };
    await assert.rejects(prepareWindowsImage(failed, name, files), /PowerShell over SSH/);
    assert.equal(existsSync(folder), false);
  },
);
