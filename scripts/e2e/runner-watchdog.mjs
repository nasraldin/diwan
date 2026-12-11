import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { setTimeout } from "node:timers";

export function createWatchdog({
  runners,
  recoverOfflineBusy = [],
  restart,
  log,
  offlineMs,
  cooldownMs,
}) {
  const offlineSince = new Map();
  const lastAttempt = new Map();
  const lastStatus = new Map();
  const checkWorkerLocally = new Set(recoverOfflineBusy);

  function canRecover(name, runner) {
    return runner?.status === "offline" && (runner.busy === false || checkWorkerLocally.has(name));
  }

  async function observe(list) {
    try {
      return new Map((await list()).map((runner) => [runner.name, runner]));
    } catch {
      offlineSince.clear();
      log("GitHub runner status unavailable");
      return null;
    }
  }

  function noteStatus(name, runner) {
    const status =
      runner?.status === "offline" && runner.busy
        ? "offline (busy)"
        : (runner?.status ?? "missing");
    if (lastStatus.get(name) !== status) {
      lastStatus.set(name, status);
      log(`${name}: ${status}`);
    }
    if (!canRecover(name, runner)) offlineSince.delete(name);
  }

  async function recoverIfStillOffline(name, command, now, list) {
    const observedAt = now();
    const since = offlineSince.get(name) ?? observedAt;
    offlineSince.set(name, since);
    if (
      observedAt - since < offlineMs ||
      observedAt - (lastAttempt.get(name) ?? -Infinity) < cooldownMs
    ) {
      return true;
    }

    const fresh = await observe(list);
    if (fresh === null) return false;
    if (!canRecover(name, fresh.get(name))) {
      offlineSince.delete(name);
      return true;
    }

    lastAttempt.set(name, now());
    try {
      await restart(name, command);
      log(`${name}: recovery command completed`);
    } catch {
      log(`${name}: recovery command failed or the runner became busy`);
    }
    return true;
  }

  return async (now, list) => {
    const current = await observe(list);
    if (current === null) return false;
    for (const name of lastStatus.keys()) {
      if (!Object.hasOwn(runners, name) && !current.has(name)) lastStatus.delete(name);
    }

    for (const [name, runner] of current) noteStatus(name, runner);
    for (const [name, command] of Object.entries(runners)) {
      const runner = current.get(name);
      if (runner === undefined) noteStatus(name, runner);
      if (command === null || !canRecover(name, runner)) continue;
      // Recheck and recover one runner at a time so concurrent restarts cannot drain the fleet.
      if (!(await recoverIfStillOffline(name, command, now, list))) return false;
    }
    return true;
  };
}

function run([program, ...args]) {
  return execFileSync(program, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30_000,
  });
}

function readConfig(file) {
  const config = JSON.parse(readFileSync(file, "utf8"));
  if (
    !/^[\w.-]+\/[\w.-]+$/.test(config.repo ?? "") ||
    !config.runners ||
    typeof config.runners !== "object" ||
    Array.isArray(config.runners) ||
    Object.entries(config.runners).some(
      ([name, command]) =>
        !/^[\w.-]+$/.test(name) ||
        (command !== null &&
          (!Array.isArray(command) ||
            typeof command[0] !== "string" ||
            !command[0].startsWith("/") ||
            !command.every((part) => typeof part === "string"))),
    )
  ) {
    throw new Error("Invalid watchdog configuration");
  }
  const recoverOfflineBusy = config.recoverOfflineBusy ?? [];
  if (
    !Array.isArray(recoverOfflineBusy) ||
    !recoverOfflineBusy.every(
      (name) =>
        typeof name === "string" &&
        Object.hasOwn(config.runners, name) &&
        config.runners[name] !== null,
    )
  ) {
    throw new Error("Offline busy recovery needs a configured recovery command for each runner");
  }
  return config;
}

export async function runWatchdog(
  [file, mode],
  {
    runCommand = run,
    scheduleNext = setTimeout,
    log = (message) => console.log(`${new Date().toISOString()} ${message}`),
  } = {},
) {
  if (!file || (mode !== undefined && mode !== "--once")) {
    throw new Error("Usage: node runner-watchdog.mjs CONFIG.json [--once]");
  }
  const { repo, runners, recoverOfflineBusy } = readConfig(file);
  const watchdog = createWatchdog({
    runners,
    recoverOfflineBusy,
    restart: (_name, command) => runCommand(command),
    log,
    offlineMs: 180_000,
    cooldownMs: 900_000,
  });
  const list = () =>
    JSON.parse(
      runCommand([
        "gh",
        "api",
        `repos/${repo}/actions/runners?per_page=100`,
        "--paginate",
        "--slurp",
      ]),
    )
      .flatMap((page) => page.runners)
      .filter(
        (runner) =>
          /^[\w.-]+$/.test(runner.name) &&
          ["online", "offline"].includes(runner.status) &&
          typeof runner.busy === "boolean",
      );
  const poll = () => watchdog(() => performance.now(), list);
  const available = await poll();
  if (mode === "--once") return available ? 0 : 1;

  function schedule() {
    scheduleNext(
      () =>
        poll().then(schedule, () => {
          log("Unexpected watchdog error");
          process.exitCode = 1;
        }),
      60_000,
    );
  }
  schedule();
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runWatchdog(process.argv.slice(2));
}
