import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test(
  "prepares, verifies, and publishes only a complete Ubuntu image",
  {
    skip: process.platform === "win32",
  },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "diwan-ubuntu-"));
    const oldHome = process.env.E2E_HOME;
    const oldPath = process.env.PATH;
    process.env.E2E_HOME = dir;
    process.env.PATH = join(dir, "bin");
    t.after(() => {
      if (oldHome === undefined) delete process.env.E2E_HOME;
      else process.env.E2E_HOME = oldHome;
      if (oldPath === undefined) delete process.env.PATH;
      else process.env.PATH = oldPath;
      rmSync(dir, { recursive: true, force: true });
    });

    const { ensureUbuntu, prepareUbuntuImage, ubuntuImage } = await import("./ubuntu.mjs");
    const name = ubuntuImage("aarch64");
    const image = join(dir, "pinned.img");
    const firmware = join(dir, "vars.fd");
    const installed = join(dir, "images", name);
    mkdirSync(join(dir, "bin"));
    writeFileSync(image, "cloud image fixture");
    writeFileSync(firmware, "UEFI variables");
    writeFileSync(
      join(dir, "bin", "qemu-img"),
      '#!/bin/sh\nif [ "$1" = convert ]; then printf disk > "$5"; fi\n',
      { mode: 0o700 },
    );
    writeFileSync(
      join(dir, "bin", "ssh-keygen"),
      '#!/bin/sh\nfor arg do path=$arg; done\nprintf fixture > "$path"\nprintf "ssh-ed25519 fixture comment\\n" > "$path.pub"\n',
      { mode: 0o700 },
    );

    const order = [];
    let seed;
    const provider = {
      acceleration: { system: "aarch64" },
      firmware: { vars: firmware },
      list: () => (existsSync(join(installed, "ready")) ? [name] : []),
      async boot(booted, args) {
        assert.equal(booted, name);
        assert.equal(existsSync(join(installed, "ready")), false);
        order.push(args === undefined ? "verify boot" : "cloud-init boot");
        if (args === undefined) return;
        seed = args[1].match(/:([0-9]+)\/$/)?.[1];
        assert.ok(seed);
        const response = await fetch("http://127.0.0.1:" + seed + "/meta-data");
        assert.equal(response.status, 200);
        assert.match(await response.text(), /local-hostname: e2e-guest/);
        const unknown = await fetch("http://127.0.0.1:" + seed + "/unknown");
        assert.equal(unknown.status, 404);
      },
      waitExit() {
        order.push("first shutdown");
      },
      waitReady() {
        order.push("SSH ready");
      },
      exec(_, script) {
        order.push("cloud-init checked");
        assert.match(script, /boot-finished/);
        return { code: 0 };
      },
      async stop() {
        order.push("stopped");
      },
    };
    await prepareUbuntuImage(provider, name, image);
    assert.deepEqual(order, [
      "cloud-init boot",
      "first shutdown",
      "verify boot",
      "SSH ready",
      "cloud-init checked",
      "stopped",
    ]);
    assert.equal(await ensureUbuntu(provider), name);
    assert.equal(readFileSync(join(installed, "vars.fd"), "utf8"), "UEFI variables");
    assert.equal(
      readFileSync(join(installed, "known_hosts"), "utf8"),
      "e2e-guest ssh-ed25519 fixture\n",
    );
    assert.equal(existsSync(join(installed, "host_ed25519")), false);
    await assert.rejects(fetch("http://127.0.0.1:" + seed + "/vendor-data"));

    const failing = { ...provider, exec: () => ({ code: 1 }) };
    await assert.rejects(prepareUbuntuImage(failing, name, image), /cloud-init did not finish/);
    assert.equal(existsSync(installed), false);
  },
);
