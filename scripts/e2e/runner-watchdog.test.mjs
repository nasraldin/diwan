import assert from "node:assert/strict";
import test from "node:test";
import { createWatchdog } from "./runner-watchdog.mjs";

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
  return { watchdog, restarted, log };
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
