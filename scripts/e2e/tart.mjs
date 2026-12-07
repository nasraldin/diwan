// Tart provider for `pnpm e2e`: macOS guests on an Apple silicon Mac. Every call is an argument
// array (no shell on the host), with a timeout where the call can hang.
import { spawn } from "node:child_process";
import { statSync } from "node:fs";

import { poll } from "./poll.mjs";

/** The root-owned setuid Softnet the CI runner uses (.github/runners/macos/README.md). */
export const SOFTNET = "/usr/local/bin/softnet";

/** Whether Softnet can isolate the VM: root-owned and setuid, so Tart needs no password. */
export function softnetUsable(stat = statSync) {
  try {
    const info = stat(SOFTNET);
    return info.uid === 0 && (info.mode & 0o4000) !== 0;
  } catch {
    return false;
  }
}

/**
 * Runs `command args`, resolves `{ code, stdout }`. `input` is piped to stdin; `output` receives
 * stdout as it arrives (otherwise it is collected, up to 1 MiB); stderr goes to this terminal
 * unless `quiet`.
 */
export function runCommand(
  command,
  args,
  { input, output, timeoutMs, quiet = false, signal } = {},
) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: [input === undefined ? "ignore" : "pipe", "pipe", quiet ? "ignore" : "inherit"],
      signal,
      env: { ...process.env, PATH: `/usr/local/bin:${process.env.PATH ?? ""}` },
    });
    let stdout = "";
    child.stdout.on("data", (chunk) => {
      if (output !== undefined) output(chunk);
      else if (stdout.length < 1024 * 1024) stdout += chunk.toString();
    });
    if (input !== undefined) {
      input.on("error", reject);
      input.pipe(child.stdin);
    }
    const timer =
      timeoutMs === undefined
        ? undefined
        : setTimeout(() => {
            child.kill("SIGTERM");
          }, timeoutMs);
    child.on("error", reject);
    child.on("close", (code) => {
      if (timer !== undefined) clearTimeout(timer);
      resolve({ code: code ?? 1, stdout });
    });
  });
}

/** The Tart operations `pnpm e2e` needs; `run` is injectable for tests. */
export function tartProvider({ run = runCommand, startVm = spawn, softnet = softnetUsable } = {}) {
  const tart = (args, options) => run("tart", args, options);
  const must = async (args, options) => {
    const result = await tart(args, options);
    if (result.code !== 0) throw new Error(`tart ${args[0]} failed (exit ${String(result.code)})`);
    return result;
  };
  return {
    async list() {
      const { stdout } = await must(["list", "--quiet"]);
      return stdout.split("\n").filter(Boolean);
    },
    clone: (from, to) => must(["clone", from, to]),
    /** Saves a stopped machine as a new image (for Tart, a clone). */
    save: (from, to) => must(["clone", from, to]),
    delete: (name) => tart(["delete", name]),
    stop: (name) => tart(["stop", name, "--timeout", "30"], { timeoutMs: 60_000 }),
    /** Starts the VM headless; on Softnet when it is usable (no access to this Mac or its LAN). */
    boot(name) {
      const isolated = softnet();
      const args = ["run", "--no-graphics", ...(isolated ? ["--net-softnet"] : []), name];
      const child = startVm("tart", args, {
        stdio: "ignore",
        env: { ...process.env, PATH: `/usr/local/bin:${process.env.PATH ?? ""}` },
      });
      return { child, isolated };
    },
    /** Waits until the guest agent answers, up to `timeoutMs`. */
    async waitReady(name, timeoutMs = 180_000) {
      const ready = await poll(
        async () => {
          // Quiet: "not running yet" is the expected answer while it boots.
          const { code } = await tart(["exec", name, "true"], { timeoutMs: 10_000, quiet: true });
          return code === 0;
        },
        { deadline: Date.now() + timeoutMs, intervalMs: 3_000 },
      );
      if (ready) return;
      throw new Error(`${name} did not boot in ${String(timeoutMs / 1000)} s`);
    },
    /** Runs a Bash script in the guest (login shell), stdin from `input` when given. */
    exec: (name, script, options = {}) =>
      tart(
        ["exec", ...(options.input === undefined ? [] : ["-i"]), name, "bash", "-lc", script],
        options,
      ),
  };
}
