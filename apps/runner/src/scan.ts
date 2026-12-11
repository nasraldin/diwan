import { access } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, join, win32 } from "node:path";

import type { RunnerTool, RunnerToolKind, RunnerToolName } from "@diwan/contracts";

import { type ProgramResult, runProgram } from "./program.js";

/** Git 2.41 adds --attr-source, required for the runner's hardened checkout (docs/17 §5 C1). */
export const MIN_GIT_VERSION = [2, 41] as const;

export interface ScanOptions {
  /** The environment the probes run in; PATH decides what is installed. Defaults to this process's. */
  env?: NodeJS.ProcessEnv;
  /** `process.platform` by default. */
  platform?: NodeJS.Platform;
  /** Per probe; 10 s by default. */
  timeoutMs?: number;
  /** The user's home, for credential files (Gemini CLI). */
  home?: string;
}

interface Probe {
  name: RunnerToolName;
  kind: RunnerToolKind;
  /** Executables to try, in order (`python3`, then `python`). */
  commands: readonly string[];
  versionArgs: readonly string[];
  /** Picks the version out of the output; the first x.y(.z) by default. */
  version?: RegExp;
  /** Agent CLIs: whether they are signed in. Never returns or logs who is signed in. */
  signedIn?: (command: string, context: ProbeContext) => Promise<boolean>;
}

interface ProbeContext {
  run: (command: string, args: readonly string[]) => Promise<ProgramResult>;
  env: NodeJS.ProcessEnv;
  home: string;
}

const SEMVER = /(\d{1,9}\.\d{1,9}(?:\.\d{1,9})?)/;

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/**
 * What the scan looks for, in the order of the S14 C1 table: agent CLIs, Git, code host helpers,
 * runtimes (docs/17 §5 C1). Sign-in probes read only a yes or no; account names and emails the
 * CLIs print are dropped.
 */
const PROBES: readonly Probe[] = [
  {
    name: "claude-code",
    kind: "agent",
    commands: ["claude"],
    versionArgs: ["--version"],
    // `claude auth status` prints JSON with `loggedIn` (Claude Code 2.x).
    signedIn: async (command, { run }) => {
      const result = await run(command, ["auth", "status", "--json"]);
      if (result.code !== 0) return false;
      try {
        return (JSON.parse(result.stdout) as { loggedIn?: unknown }).loggedIn === true;
      } catch {
        return false;
      }
    },
  },
  {
    name: "codex",
    kind: "agent",
    commands: ["codex"],
    versionArgs: ["--version"],
    // `codex login status` exits 0 and prints “Logged in …” when signed in.
    signedIn: async (command, { run }) => {
      const result = await run(command, ["login", "status"]);
      return (
        result.code === 0 &&
        /logged in/i.test(`${result.stdout}${result.stderr}`) &&
        !/not logged in/i.test(`${result.stdout}${result.stderr}`)
      );
    },
  },
  {
    name: "opencode",
    kind: "agent",
    commands: ["opencode"],
    versionArgs: ["--version"],
    // `opencode auth list` lists credentials; a stored one means it can call a model.
    signedIn: async (command, { run }) => {
      const result = await run(command, ["auth", "list"]);
      return result.code === 0 && /\bstored\s*$/im.test(result.stdout);
    },
  },
  {
    name: "gemini-cli",
    kind: "agent",
    commands: ["gemini"],
    versionArgs: ["--version"],
    // Gemini CLI has no status command: Google sign-in leaves ~/.gemini/oauth_creds.json, and an
    // API key comes from GEMINI_API_KEY.
    signedIn: (_command, { env, home }) =>
      Promise.resolve(
        (env["GEMINI_API_KEY"] ?? "") !== "" || exists(join(home, ".gemini", "oauth_creds.json")),
      ),
  },
  { name: "git", kind: "git", commands: ["git"], versionArgs: ["--version"] },
  { name: "gh", kind: "helper", commands: ["gh"], versionArgs: ["--version"] },
  { name: "glab", kind: "helper", commands: ["glab"], versionArgs: ["--version"] },
  { name: "node", kind: "runtime", commands: ["node"], versionArgs: ["--version"] },
  { name: "pnpm", kind: "runtime", commands: ["pnpm"], versionArgs: ["--version"] },
  { name: "python", kind: "runtime", commands: ["python3", "python"], versionArgs: ["--version"] },
  { name: "dotnet", kind: "runtime", commands: ["dotnet"], versionArgs: ["--version"] },
  {
    name: "swift",
    kind: "runtime",
    commands: ["swift"],
    versionArgs: ["--version"],
    // “swift-driver version: 1.168.6 Apple Swift version 6.4.2 …”: the second one is Swift's.
    version: /Swift version (\d+\.\d+(?:\.\d+)?)/,
  },
];

function environmentValue(
  env: NodeJS.ProcessEnv,
  name: string,
  platform: NodeJS.Platform,
): string | undefined {
  const key =
    platform === "win32" ? Object.keys(env).find((entry) => entry.toUpperCase() === name) : name;
  return key === undefined ? undefined : env[key];
}

/** Finds an executable on PATH, like `which`. */
export async function which(
  command: string,
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
): Promise<string | null> {
  const extensions =
    platform === "win32"
      ? (environmentValue(env, "PATHEXT", platform) ?? ".EXE;.CMD;.BAT").split(";")
      : [""];
  for (const folder of (environmentValue(env, "PATH", platform) ?? "").split(delimiter)) {
    if (folder === "") continue;
    for (const extension of extensions) {
      const candidate = join(folder, command + extension);
      if (await exists(candidate)) {
        try {
          await access(candidate, 1); // X_OK
          return candidate;
        } catch {
          // Not executable; keep looking.
        }
      }
    }
  }
  return null;
}

/**
 * On macOS, /usr/bin/git, swift and python3 are stubs that open the “install developer tools”
 * dialog when no developer directory is set. Asking `xcode-select -p` first never opens it.
 */
export const XCODE_STUBS: ReadonlySet<string> = new Set([
  "/usr/bin/git",
  "/usr/bin/swift",
  "/usr/bin/python3",
]);

/** Whether a dotted version (`2.40.9`) is at least `minimum` (`[2, 41]`). */
export function atLeast(version: string, minimum: readonly number[]): boolean {
  const parts = version.split(".").map(Number);
  for (let index = 0; index < minimum.length; index += 1) {
    const have = parts[index] ?? 0;
    const need = minimum[index] ?? 0;
    if (have !== need) return have > need;
  }
  return true;
}

function runWindowsBatchProbe(
  path: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  timeoutMs: number,
): Promise<ProgramResult> {
  // Pass the path in the child's environment so cmd.exe expands it once inside quotes.
  // Disable AutoRun and delayed expansion, and allow only the scanner's literal argument tokens.
  const root = process.env["SystemRoot"];
  if (
    root === undefined ||
    !win32.isAbsolute(root) ||
    !win32.isAbsolute(path) ||
    /["\r\n]/u.test(path) ||
    args.some((arg) => arg === "" || /[^a-z0-9-]/iu.test(arg))
  ) {
    return Promise.resolve({ code: null, stdout: "", stderr: "", missing: true, timedOut: false });
  }
  const command = `""%DIWAN_SCAN_TOOL%" ${args.join(" ")}"`;
  return runProgram(
    win32.join(root, "System32", "cmd.exe"),
    ["/d", "/v:off", "/s", "/c", command],
    {
      env: { ...env, DIWAN_SCAN_TOOL: path },
      timeoutMs,
      windowsVerbatimArguments: true,
    },
  );
}

/**
 * The machine scan (FR-53, docs/17 §5 C1): every tool in {@link PROBES}, installed or not, with
 * its version and, for agent CLIs, whether it is signed in. Probes run in parallel, without
 * stdin, each with a timeout; a probe that hangs or fails counts as missing or signed out,
 * never as an error of the scan.
 */
export async function scanTools(options: ScanOptions = {}): Promise<RunnerTool[]> {
  const env = { ...(options.env ?? process.env), NO_COLOR: "1", CI: "1" };
  const platform = options.platform ?? process.platform;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const home = options.home ?? homedir();
  const run = (command: string, args: readonly string[]) =>
    platform === "win32" && /\.(?:cmd|bat)$/iu.test(command)
      ? runWindowsBatchProbe(command, args, env, timeoutMs)
      : runProgram(command, args, { env, timeoutMs });
  let developerDir: Promise<boolean> | undefined;
  const hasDeveloperDir = () =>
    (developerDir ??= run("xcode-select", ["-p"]).then((result) => result.code === 0));

  const toolAtPath = async (
    probe: (typeof PROBES)[number],
    path: string,
  ): Promise<RunnerTool | null> => {
    if (platform === "darwin" && XCODE_STUBS.has(path) && !(await hasDeveloperDir())) return null;
    const result = await run(path, probe.versionArgs);
    if (result.missing || result.code !== 0) return null;
    const version = (probe.version ?? SEMVER).exec(`${result.stdout}\n${result.stderr}`)?.[1];
    if (version === undefined) return null;
    if (probe.signedIn !== undefined) {
      const signedIn = await probe.signedIn(path, { run, env, home }).catch(() => false);
      return {
        name: probe.name,
        kind: probe.kind,
        version,
        signedIn,
        status: signedIn ? "signed_in" : "signed_out",
      };
    }
    const outdated = probe.name === "git" && !atLeast(version, MIN_GIT_VERSION);
    return {
      name: probe.name,
      kind: probe.kind,
      version,
      signedIn: false,
      status: outdated ? "outdated" : "ready",
    };
  };

  const scanProbe = async (probe: (typeof PROBES)[number]): Promise<RunnerTool> => {
    for (const command of probe.commands) {
      const path = await which(command, env, platform);
      if (path === null) continue;
      const found = await toolAtPath(probe, path);
      if (found !== null) return found;
    }
    return {
      name: probe.name,
      kind: probe.kind,
      version: null,
      signedIn: false,
      status: "missing",
    };
  };

  return Promise.all(PROBES.map(scanProbe));
}
