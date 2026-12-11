import { copyFile, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { RunnerTool } from "@diwan/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";

import { main } from "./cli.js";

async function run(argv: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  const output = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const error = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  try {
    const code = await main(argv);
    return {
      code,
      stdout: output.mock.calls.map(([chunk]) => String(chunk)).join(""),
      stderr: error.mock.calls.map(([chunk]) => String(chunk)).join(""),
    };
  } finally {
    output.mockRestore();
    error.mockRestore();
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

it("prints usage to stdout and succeeds for global and command help", async () => {
  const global = await run(["--help"]);
  expect(global.code).toBe(0);
  expect(global.stderr).toBe("");
  expect(global.stdout).toContain("diwan-runner scan [--json]");
  expect(await run(["enroll", "--help"])).toEqual(global);
});

it("shows usage and exits unsuccessfully for absent and unknown commands", async () => {
  const absent = await run([]);
  expect(absent.code).toBe(1);
  expect(absent.stdout).toContain("diwan-runner start");
  const unknown = await run(["status"]);
  expect(unknown).toEqual({ code: 1, stdout: "", stderr: absent.stdout });
});

it("rejects unsupported machine key stores and invalid capacity before touching the runner home", async () => {
  const parent = await mkdtemp(join(tmpdir(), "diwan-runner-cli-"));
  const home = join(parent, "machine");
  try {
    const missing = await run(["enroll", "--home", home]);
    expect(missing.code).toBe(1);
    expect(missing.stderr).toContain("diwan-runner enroll");
    expect(
      await run([
        "enroll",
        "--server",
        "http://127.0.0.1:1",
        "--token",
        "unused",
        "--home",
        home,
        "--key-store",
        "unsupported",
      ]),
    ).toEqual({ code: 1, stdout: "", stderr: "--key-store must be keychain or file\n" });
    for (const max of ["0", "1.5"]) {
      const result = await run(["start", "--home", home, "--max-concurrency", max]);
      expect(result).toEqual({
        code: 1,
        stdout: "",
        stderr: "--max-concurrency must be a whole number of at least 1\n",
      });
    }
    // mkdir without recursive fails if any command made the home directory.
    await mkdir(home);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});

it("scans a real executable for JSON and terminal output", async () => {
  const bin = await mkdtemp(join(tmpdir(), "diwan-runner-cli-scan-"));
  try {
    if (process.platform === "win32") await copyFile(process.execPath, join(bin, "node.exe"));
    else await symlink(process.execPath, join(bin, "node"));
    vi.stubEnv("PATH", bin);
    const json = await run(["scan", "--json"]);
    expect(json.code).toBe(0);
    expect(json.stderr).toBe("");
    const tools = z.array(RunnerTool).parse(JSON.parse(json.stdout));
    expect(tools.find(({ name }) => name === "node")).toMatchObject({
      version: process.versions.node,
      status: "ready",
    });
    expect(tools.find(({ name }) => name === "git")).toMatchObject({
      status: "missing",
      version: null,
    });

    const text = await run(["scan"]);
    expect(text.code).toBe(0);
    expect(text.stderr).toBe("");
    expect(text.stdout).toMatch(/^node\s+\S+\s+ready$/m);
    expect(text.stdout).toMatch(/^git\s+—\s+missing$/m);
  } finally {
    await rm(bin, { recursive: true, force: true });
  }
});
