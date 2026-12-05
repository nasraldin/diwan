import { ChildProcess, execFile } from "node:child_process";
import { PassThrough } from "node:stream";

import { afterEach, expect, it, vi } from "vitest";

import { attachRunner } from "./enroll-runner.js";

vi.mock("node:child_process", async () => {
  const actual = await vi.importActual<{ ChildProcess: typeof ChildProcess }>("node:child_process");
  return { ChildProcess: actual.ChildProcess, execFile: vi.fn() };
});

afterEach(() => vi.unstubAllEnvs());

it.each([undefined, "/isolated"])(
  "sends enrollment only through stdin with root %s",
  async (root) => {
    vi.stubEnv("APPNODE_ROOT", "/inherited");
    const stdin = new PassThrough();
    const child = Object.assign(new ChildProcess(), { stdin });
    const exec = vi.mocked(execFile);
    exec.mockReturnValue(child);
    const enrollment = attachRunner("appnode", root, "http://localhost", "/runner", "fixture");
    const call = exec.mock.lastCall;
    expect(call?.[0]).toBe("appnode");
    expect(call?.[1]).toEqual([
      "runner",
      "attach",
      "--home",
      "/runner",
      "--server",
      "http://localhost",
    ]);
    expect(call?.[2]).toMatchObject({ windowsHide: true });
    const options = call?.[2];
    expect(typeof options === "object" ? options?.env?.["APPNODE_ROOT"] : null).toBe(root);
    expect(stdin.read()).toEqual(Buffer.from("fixture"));
    const callback = call?.[3];
    if (typeof callback !== "function") throw new Error("missing registration callback");
    callback(null, "", "");
    await enrollment;
  },
);

it("returns a generic failure when the registration process fails", async () => {
  const child = Object.assign(new ChildProcess(), { stdin: new PassThrough() });
  const exec = vi.mocked(execFile);
  exec.mockReturnValue(child);
  const enrollment = attachRunner("appnode", undefined, "http://localhost", "/runner", "fixture");
  const callback = exec.mock.lastCall?.[3];
  if (typeof callback !== "function") throw new Error("missing registration callback");
  callback(Object.assign(new Error("private process diagnostic"), { cmd: "appnode" }), "", "");
  await expect(enrollment).rejects.toThrow(/^local runner registration failed$/);
});
