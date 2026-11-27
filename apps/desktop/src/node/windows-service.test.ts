import { join } from "node:path";

import { afterEach, expect, it, vi } from "vitest";

import { windowsServiceCommand } from "./windows-service.js";

afterEach(() => vi.unstubAllEnvs());

it("passes the service options intact to the system PowerShell", () => {
  vi.stubEnv("SystemRoot", "system-directory");
  const args = ["configure-desktop", "--rp-id", "localhost", "--origin", "http://localhost:4310"];
  const command = windowsServiceCommand(args);
  expect(command.binary).toBe(
    join("system-directory", "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
  );
  expect(command.env).toEqual({ APPNODE_DESKTOP_ARGUMENTS: JSON.stringify(args) });
  expect(command.args.slice(0, 3)).toEqual(["-NoProfile", "-NonInteractive", "-EncodedCommand"]);
});

it("refuses an empty origin or a missing system directory before launching the helper", () => {
  vi.stubEnv("SystemRoot", undefined);
  expect(() => windowsServiceCommand(["install", "--origin", ""])).toThrow(
    "invalid desktop service argument",
  );
  expect(() => windowsServiceCommand(["install"])).toThrow(
    "Windows system directory is unavailable",
  );
});
