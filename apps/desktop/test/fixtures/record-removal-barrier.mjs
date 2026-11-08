// Test preload for the guard: if it ever removes $DIWAN_TEST_RECORD, it first writes
// $DIWAN_TEST_PAUSED and waits (up to 10 s) for $DIWAN_TEST_RESUME. That pins the old guard at the
// moment it would delete a record, while the test publishes a replacement at the same path.
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";

const original = fs.rmSync;
fs.rmSync = function (file, ...rest) {
  if (
    process.env.DIWAN_TEST_RECORD !== undefined &&
    String(file) === process.env.DIWAN_TEST_RECORD
  ) {
    fs.writeFileSync(process.env.DIWAN_TEST_PAUSED, "paused");
    const until = Date.now() + 10_000;
    while (!fs.existsSync(process.env.DIWAN_TEST_RESUME) && Date.now() < until) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
  return original.call(this, file, ...rest);
};
syncBuiltinESMExports();
