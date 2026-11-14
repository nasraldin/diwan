import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { SOFTNET, softnetUsable, tartProvider } from "./tart.mjs";

/** A provider whose `tart` calls are recorded and answered from `answers` (default exit 0). */
function recorded(answers = () => ({ code: 0, stdout: "" }), softnet = () => true) {
  const calls = [];
  const started = [];
  const provider = tartProvider({
    run: (command, args, options) => {
      calls.push({ command, args, options });
      return Promise.resolve(answers(args));
    },
    startVm: (command, args) => {
      started.push({ command, args });
      return { kill: () => undefined };
    },
    softnet,
  });
  return { provider, calls, started };
}

describe("softnetUsable", () => {
  it("accepts only a root-owned setuid Softnet", () => {
    const at = (uid, mode) => (path) => {
      assert.equal(path, SOFTNET);
      return { uid, mode };
    };
    assert.equal(softnetUsable(at(0, 0o104755)), true);
    assert.equal(softnetUsable(at(501, 0o104755)), false);
    assert.equal(softnetUsable(at(0, 0o100755)), false);
    assert.equal(
      softnetUsable(() => {
        throw new Error("ENOENT");
      }),
      false,
    );
  });
});

describe("tartProvider", () => {
  it("boots headless on Softnet when it is usable, on NAT otherwise", () => {
    const isolated = recorded();
    assert.equal(isolated.provider.boot("vm").isolated, true);
    assert.deepEqual(isolated.started[0], {
      command: "tart",
      args: ["run", "--no-graphics", "--net-softnet", "vm"],
    });

    const shared = recorded(undefined, () => false);
    assert.equal(shared.provider.boot("vm").isolated, false);
    assert.deepEqual(shared.started[0].args, ["run", "--no-graphics", "vm"]);
  });

  it("runs guest scripts in a login Bash, with -i only when stdin is given", async () => {
    const { provider, calls } = recorded();
    await provider.exec("vm", "echo hi");
    await provider.exec("vm", "tar -x -f -", { input: "stream" });
    assert.deepEqual(calls[0].args, ["exec", "vm", "bash", "-lc", "echo hi"]);
    assert.deepEqual(calls[1].args, ["exec", "-i", "vm", "bash", "-lc", "tar -x -f -"]);
  });

  it("lists VMs by name and fails loudly when tart does", async () => {
    const ok = recorded(() => ({ code: 0, stdout: "a\nb\n" }));
    assert.deepEqual(await ok.provider.list(), ["a", "b"]);
    const broken = recorded(() => ({ code: 1, stdout: "" }));
    await assert.rejects(broken.provider.list(), /tart list failed/);
    await assert.rejects(broken.provider.clone("a", "b"), /tart clone failed/);
  });

  it("stops with a bounded wait and deletes by name", async () => {
    const { provider, calls } = recorded();
    await provider.stop("vm");
    await provider.delete("vm");
    assert.deepEqual(calls[0].args, ["stop", "vm", "--timeout", "30"]);
    assert.equal(calls[0].options.timeoutMs, 60_000);
    assert.deepEqual(calls[1].args, ["delete", "vm"]);
  });

  it("waits for the guest agent and gives up at the deadline", async () => {
    let tries = 0;
    const ready = recorded(() => ({ code: (tries += 1) < 2 ? 1 : 0, stdout: "" }));
    await ready.provider.waitReady("vm", 10_000);
    assert.equal(tries, 2);
    // The probe's "not running yet" stays off the terminal.
    assert.ok(ready.calls.every((call) => call.options.quiet === true));

    const never = recorded(() => ({ code: 1, stdout: "" }));
    await assert.rejects(never.provider.waitReady("vm", 1), /vm did not boot in 0.001 s/);
  });
});
