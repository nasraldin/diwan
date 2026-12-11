import { execFileSync } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { scanTools } from "./scan.js";

const folders: string[] = [];
afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })),
  );
});

async function folder(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "diwan-scan-"));
  folders.push(path);
  return path;
}

it.runIf(process.platform === "win32")(
  "scans Windows command shims even when another installed tool cannot start",
  async () => {
    const home = await folder();
    const bin = join(home, "Local tools & 100% helpers");
    await mkdir(bin);
    await writeFile(join(bin, "pnpm.cmd"), "@echo off\r\necho 12.28.0\r\n");
    await writeFile(
      join(bin, "codex.bat"),
      '@echo off\r\nif "%1"=="--version" (echo codex-cli 0.48.0) else (echo Logged in)\r\n',
    );
    await writeFile(join(bin, "node.exe"), "A damaged executable");

    const tools = await scanTools({ env: { Path: bin, Pathext: ".EXE;.CMD;.BAT" }, home });
    expect(tools.find(({ name }) => name === "pnpm")).toMatchObject({
      version: "12.28.0",
      status: "ready",
    });
    expect(tools.find(({ name }) => name === "codex")).toMatchObject({
      version: "0.48.0",
      signedIn: true,
      status: "signed_in",
    });
    expect(tools.find(({ name }) => name === "node")).toMatchObject({ status: "missing" });
  },
);

/** A stand-in CLI: a shell script that answers like the real one for the given arguments. */
async function tool(
  bin: string,
  name: string,
  cases: Record<string, { out: string; code?: number }>,
) {
  const branches = Object.entries(cases)
    .map(
      ([args, { out, code }]) =>
        `  "${args}") printf '%s\\n' '${out.replaceAll("'", "'\\''")}'; exit ${String(code ?? 0)} ;;`,
    )
    .join("\n");
  const script = `#!/bin/sh\ncase "$*" in\n${branches}\n  *) exit 2 ;;\nesac\n`;
  const path = join(bin, name);
  await writeFile(path, script);
  await chmod(path, 0o755);
}

describe.skipIf(process.platform === "win32")("scanTools", () => {
  it("reports exactly the installed tools, their versions and sign-in state (S14 C1 table)", async () => {
    const bin = await folder();
    const home = await folder();
    await tool(bin, "claude", {
      "--version": { out: "2.1.4 (Claude Code)" },
      "auth status --json": { out: '{"loggedIn": true, "email": "layla@example.com"}' },
    });
    await tool(bin, "codex", {
      "--version": { out: "codex-cli 0.48.0" },
      "login status": { out: "Not logged in", code: 1 },
    });
    await tool(bin, "opencode", {
      "--version": { out: "opencode v2.2.6" },
      "auth list": { out: "Anthropic         API key        stored" },
    });
    // Gemini CLI installed, signed in through the credentials file Google sign-in leaves.
    await tool(bin, "gemini", { "--version": { out: "0.12.0" } });
    await mkdir(join(home, ".gemini"));
    await writeFile(join(home, ".gemini", "oauth_creds.json"), "{}");
    await tool(bin, "git", { "--version": { out: "git version 2.47.1" } });
    await tool(bin, "gh", { "--version": { out: "gh version 2.103.3 (2026-10-26)" } });
    await tool(bin, "python3", { "--version": { out: "Python 3.15.2" } });
    await tool(bin, "swift", {
      "--version": { out: "swift-driver version: 1.168.6 Apple Swift version 6.4.2 (swiftlang)" },
    });

    const tools = await scanTools({ env: { PATH: bin }, home, platform: "linux" });
    expect(tools).toEqual([
      { name: "claude-code", kind: "agent", version: "2.1.4", signedIn: true, status: "signed_in" },
      { name: "codex", kind: "agent", version: "0.48.0", signedIn: false, status: "signed_out" },
      { name: "opencode", kind: "agent", version: "2.2.6", signedIn: true, status: "signed_in" },
      { name: "gemini-cli", kind: "agent", version: "0.12.0", signedIn: true, status: "signed_in" },
      { name: "git", kind: "git", version: "2.47.1", signedIn: false, status: "ready" },
      { name: "gh", kind: "helper", version: "2.103.3", signedIn: false, status: "ready" },
      { name: "glab", kind: "helper", version: null, signedIn: false, status: "missing" },
      { name: "node", kind: "runtime", version: null, signedIn: false, status: "missing" },
      { name: "pnpm", kind: "runtime", version: null, signedIn: false, status: "missing" },
      { name: "python", kind: "runtime", version: "3.15.2", signedIn: false, status: "ready" },
      { name: "dotnet", kind: "runtime", version: null, signedIn: false, status: "missing" },
      { name: "swift", kind: "runtime", version: "6.4.2", signedIn: false, status: "ready" },
    ]);
  });

  it.each([
    ["2.40.9", "outdated"],
    ["2.41.0", "ready"],
  ])("reports Git %s as %s at the checkout attribute-source boundary", async (version, status) => {
    const bin = await folder();
    await tool(bin, "git", { "--version": { out: `git version ${version}` } });
    const tools = await scanTools({ env: { PATH: bin }, home: bin, platform: "linux" });
    expect(tools.find((entry) => entry.name === "git")).toMatchObject({ version, status });
  });

  it("reports the usable versions and refuses a sign-in result from a failed probe", async () => {
    const bin = await folder();
    const home = await folder();
    await tool(bin, "git", { "--version": { out: "git version 2.39.5" } });
    // Installed, but `--version` fails: not usable, so missing.
    await tool(bin, "codex", { "--version": { out: "boom", code: 1 } });
    await tool(bin, "claude", {
      "--version": { out: "2.1.4" },
      "auth status --json": { out: '{"loggedIn": true}', code: 1 },
    });
    const tools = await scanTools({
      env: { PATH: bin },
      home,
      platform: "linux",
    });
    const byName = Object.fromEntries(tools.map((entry) => [entry.name, entry]));
    expect(byName["git"]).toMatchObject({ version: "2.39.5", status: "outdated" });
    expect(byName["codex"]).toMatchObject({ version: null, status: "missing" });
    expect(byName["claude-code"]).toMatchObject({ version: "2.1.4", status: "signed_out" });
    expect(byName["gemini-cli"]).toMatchObject({ status: "missing" });
  });

  it("does not wait for a probe that ignores SIGTERM", async () => {
    const bin = await folder();
    const receipt = join(bin, "probe.pid");
    await writeFile(
      join(bin, "git"),
      '#!/bin/sh\ntrap \'\' TERM\nprintf "%s\\n" "$$" > "$PROBE_PID_FILE"\nexec /bin/sleep 30\n',
    );
    await chmod(join(bin, "git"), 0o755);
    const started = Date.now();
    const tools = await scanTools({
      env: { PATH: bin, PROBE_PID_FILE: receipt },
      home: bin,
      platform: "linux",
    });
    expect(Date.now() - started).toBeLessThan(18_000);
    const pid = Number((await readFile(receipt, "utf8")).trim());
    expect(pid).toBeGreaterThan(0);
    expect(() => process.kill(pid, 0)).toThrow(expect.objectContaining({ code: "ESRCH" }));
    expect(tools.find((entry) => entry.name === "git")?.status).toBe("missing");
  }, 20_000);

  it("matches the tools really installed on this machine (git and node)", async () => {
    const tools = await scanTools();
    const byName = Object.fromEntries(tools.map((entry) => [entry.name, entry]));
    const gitVersion = /(\d+\.\d+(?:\.\d+)?)/.exec(
      execFileSync("git", ["--version"], { encoding: "utf8" }),
    )?.[1];
    expect(byName["git"]?.version).toBe(gitVersion);
    expect(byName["git"]?.status).toBe("ready");
    expect(`v${byName["node"]?.version ?? ""}`).toBe(
      execFileSync("node", ["--version"], { encoding: "utf8" }).trim(),
    );
    expect(tools).toHaveLength(12);
  });
});
