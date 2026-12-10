import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import {
  posixListenerAction,
  windowsListenerAction,
} from "../../.github/runners/recover-proxmox-runner.mjs";

function probe(workerStatus, listeners = "123", check = false) {
  const fixture = `
pgrep() {
  case "$2" in
    Runner.Worker) return ${workerStatus} ;;
    Runner.Listener) printf '%s\\n' '${listeners}' ;;
  esac
}
kill() { echo "signal $*"; }
`;
  return spawnSync("sh", ["-c", fixture + posixListenerAction(check)], { encoding: "utf8" });
}

test("active workers, failed process lookups and ambiguous listeners block recovery", () => {
  for (const result of [probe(0), probe(2), probe(1, "123\n456")]) {
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
  }
});

test("signals one idle listener and leaves it alone during a check", () => {
  assert.equal(probe(1).stdout.trim(), "signal -TERM 123");
  assert.equal(probe(1, "123", true).stdout.trim(), "idle listener 123");
});

test("Windows checks for active workers before clock sync and before stopping the listener", () => {
  const action = windowsListenerAction(false);
  const guard = "Runner.Worker";
  const sync = action.indexOf("w32tm");
  const stop = action.indexOf("Stop-Process");
  assert.ok(action.indexOf(guard) < sync);
  assert.ok(sync < action.lastIndexOf(guard) && action.lastIndexOf(guard) < stop);
  assert.doesNotMatch(windowsListenerAction(true), /Stop-Process|Start-ScheduledTask|w32tm/);
});
