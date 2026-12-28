import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, expect, it, vi } from "vitest";

import { windowsServiceCommand } from "./windows-service.js";

afterEach(() => vi.unstubAllEnvs());

it.each(["Program Files", "Program Files (x86)"])(
  "passes the packaged binary under %s and the service options intact to system PowerShell",
  (folder) => {
    const binary = join("C:/", folder, "Diwan", "resources", "diwan.exe");
    vi.stubEnv("SystemRoot", "system-directory");
    const args = ["configure-desktop", "--rp-id", "localhost", "--origin", "http://localhost:4310"];
    const command = windowsServiceCommand(args, binary);
    expect(command.binary).toBe(
      join("system-directory", "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
    );
    expect(command.env).toEqual({
      DIWAN_NODE_DESKTOP_ARGUMENTS: JSON.stringify(args),
      DIWAN_NODE_DESKTOP_BINARY: binary,
    });
    expect(command.args.slice(0, 3)).toEqual(["-NoProfile", "-NonInteractive", "-EncodedCommand"]);
  },
);

it("refuses an empty origin or a missing system directory before launching the helper", () => {
  vi.stubEnv("SystemRoot", undefined);
  expect(() => windowsServiceCommand(["install", "--origin", ""], "unused")).toThrow(
    "invalid desktop service argument",
  );
  expect(() => windowsServiceCommand(["install"], "unused")).toThrow(
    "Windows system directory is unavailable",
  );
});

it.runIf(process.platform === "win32")(
  "rejects a helper outside both machine installation folders before elevation",
  () => {
    const command = windowsServiceCommand(
      ["start"],
      join(tmpdir(), "Diwan", "resources", "diwan.exe"),
    );
    const result = spawnSync(command.binary, command.args, {
      encoding: "utf8",
      env: { ...process.env, ...command.env },
    });
    expect(result.status).toBe(1);
    // Windows PowerShell encodes errors as CLIXML when invoked with -EncodedCommand.
    expect(result.stderr).toContain("The machine-wide desktop installation is required.");
  },
);
