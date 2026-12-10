import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createWatchdog, runWatchdog } from "./runner-watchdog.mjs";

const offline = { name: "arm", status: "offline", busy: false };
const online = { ...offline, status: "online" };
const options = { offlineMs: 120, cooldownMs: 600 };

function fixture() {
  const restarted = [];
  const log = [];
  const watchdog = createWatchdog({
    ...options,
    runners: { arm: ["recover"], remote: null },
    restart: (name) => restarted.push(name),
    log: (message) => log.push(message),
  });
  return { watchdog: (now, list) => watchdog(() => now, list), restarted, log };
}

test("recovers a continuously offline idle runner and throttles retries", async () => {
  const { watchdog, restarted } = fixture();
  await watchdog(0, async () => [offline]);
  await watchdog(90, async () => [offline]);
  assert.deepEqual(restarted, []);
  await watchdog(120, async () => [offline]);
  await watchdog(700, async () => [offline]);
  assert.deepEqual(restarted, ["arm"]);
  await watchdog(720, async () => [offline]);
  assert.deepEqual(restarted, ["arm", "arm"]);
});

test("a busy runner, a missing observation, and an API failure reset the outage", async () => {
  const { watchdog, restarted } = fixture();
  await watchdog(0, async () => [offline]);
  await watchdog(120, async () => [{ ...offline, busy: true }]);
  await watchdog(240, async () => [offline]);
  await watchdog(360, async () => []);
  await watchdog(480, async () => [offline]);
  await watchdog(600, async () => {
    throw new Error("API unavailable");
  });
  await watchdog(720, async () => [offline]);
  assert.deepEqual(restarted, []);
});

test("rechecks GitHub just before recovering and leaves remote runners alone", async () => {
  const { watchdog, restarted, log } = fixture();
  const remote = { ...offline, name: "remote" };
  await watchdog(0, async () => [offline, remote]);
  let calls = 0;
  await watchdog(120, async () => [calls++ === 0 ? offline : online, remote]);
  assert.deepEqual(restarted, []);
  assert.ok(log.some((line) => line.includes("remote") && line.includes("offline")));
});

test("observes unconfigured job runners without attempting recovery", async () => {
  const { watchdog, restarted, log } = fixture();
  const jobRunner = { ...offline, name: "job-runner" };
  await watchdog(0, async () => [jobRunner]);
  await watchdog(120, async () => [jobRunner]);
  await watchdog(240, async () => []);
  assert.deepEqual(restarted, []);
  assert.deepEqual(
    log.filter((line) => line.startsWith("job-runner")),
    ["job-runner: offline"],
  );
});

test("the one-shot command observes paginated registrations and ignores malformed records", async (t) => {
  const config = await configFile(t);
  const calls = [];
  const log = [];
  const status = await runWatchdog([config, "--once"], {
    runCommand: (args) => {
      calls.push(args);
      return JSON.stringify([
        { runners: [online] },
        {
          runners: [
            { ...offline, name: "remote" },
            { ...online, name: "bad\nname" },
          ],
        },
      ]);
    },
    log: (message) => log.push(message),
  });
  assert.equal(status, 0);
  assert.deepEqual(calls, [
    ["gh", "api", "repos/owner/repo/actions/runners?per_page=100", "--paginate", "--slurp"],
  ]);
  assert.deepEqual(log, ["arm: online", "remote: offline"]);
});

test("a failed lookup returns a failing exit status without restarting anything", async (t) => {
  const config = await configFile(t);
  const log = [];
  const calls = [];
  const status = await runWatchdog([config, "--once"], {
    runCommand: (args) => {
      calls.push(args);
      throw new Error("API unavailable");
    },
    log: (message) => log.push(message),
  });
  assert.equal(status, 1);
  assert.equal(calls.length, 1);
  assert.deepEqual(log, ["GitHub runner status unavailable"]);
});

test("rejects invalid invocation and refuses a recovery executable on PATH", async (t) => {
  const config = await configFile(t, { arm: ["recover"] });
  await assert.rejects(runWatchdog([config, "--unknown"]), /Usage:/);
  await assert.rejects(runWatchdog([config, "--once"]), /Invalid watchdog configuration/);
});

test("a failed recovery is logged and subject to the cooldown", async () => {
  const log = [];
  let attempts = 0;
  const watchdog = createWatchdog({
    ...options,
    runners: { arm: ["/recover"] },
    restart: () => {
      attempts += 1;
      throw new Error("local worker present");
    },
    log: (message) => log.push(message),
  });
  await watchdog(
    () => 0,
    async () => [offline],
  );
  await watchdog(
    () => 120,
    async () => [offline],
  );
  await watchdog(
    () => 121,
    async () => [offline],
  );
  assert.equal(attempts, 1);
  assert.ok(log.includes("arm: recovery command failed or the runner became busy"));
});

async function configFile(t, runners = { arm: ["/recover"], remote: null }) {
  const directory = await mkdtemp(join(tmpdir(), "runner-watchdog-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "watchdog.json");
  await writeFile(file, JSON.stringify({ repo: "owner/repo", runners }));
  return file;
}

test("a failed final lookup aborts recovery and requires another full offline interval", async () => {
  const { watchdog, restarted } = fixture();
  await watchdog(0, async () => [offline]);
  let calls = 0;
  const available = await watchdog(120, async () => {
    if (calls++ === 0) return [offline];
    throw new Error("API unavailable");
  });
  assert.equal(available, false);
  await watchdog(240, async () => [offline]);
  assert.deepEqual(restarted, []);
  await watchdog(360, async () => [offline]);
  assert.deepEqual(restarted, ["arm"]);
});

test("cooldown starts when the recovery command runs after a slow GitHub recheck", async () => {
  let now = 0;
  let attempts = 0;
  const watchdog = createWatchdog({
    ...options,
    runners: { arm: ["/recover"] },
    restart: () => {
      attempts += 1;
    },
    log: () => {},
  });
  await watchdog(
    () => now,
    async () => [offline],
  );
  now = 120;
  let calls = 0;
  await watchdog(
    () => now,
    async () => {
      if (calls++ === 1) now = 500;
      return [offline];
    },
  );
  now = 720;
  await watchdog(
    () => now,
    async () => [offline],
  );
  assert.equal(attempts, 1);
  now = 1100;
  await watchdog(
    () => now,
    async () => [offline],
  );
  assert.equal(attempts, 2);
});

test("the daemon schedules its next poll only after the current one finishes", async (t) => {
  const config = await configFile(t);
  const scheduled = [];
  let requests = 0;
  const status = await runWatchdog([config], {
    runCommand: () => {
      requests += 1;
      if (requests === 2) throw new Error("API unavailable");
      return JSON.stringify([{ runners: [online] }]);
    },
    log: () => {},
    scheduleNext: (callback, delay) => scheduled.push({ callback, delay }),
  });
  assert.equal(status, 0);
  assert.equal(requests, 1);
  assert.deepEqual(
    scheduled.map(({ delay }) => delay),
    [60_000],
  );
  await scheduled.shift().callback();
  assert.equal(requests, 2);
  assert.deepEqual(
    scheduled.map(({ delay }) => delay),
    [60_000],
  );
});
